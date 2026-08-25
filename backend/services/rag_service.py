import json
from pathlib import Path
import traceback
from typing import Optional
from urllib.parse import urldefrag, urljoin

import chromadb
import httpx
import yaml  # Für sauberes JSON-to-YAML Parsing
from bs4 import BeautifulSoup
from markdownify import markdownify as md

# LangChain Text Splitters
from langchain_text_splitters import (
    RecursiveCharacterTextSplitter,
    MarkdownHeaderTextSplitter
)

from tenacity import stop_after_attempt, retry, wait_exponential

from services.progress_service import progress_service
from modelRegistry import get_embeddings

# Fallback-Import für pymupdf4llm
try:
    import pymupdf4llm
except ImportError:
    pymupdf4llm = None


class RagService:

    def __init__(self):
        self.embedding_model = get_embeddings()
        self.batch_size = 32  # stabil für API limits

        # Definiere die Markdown-Header, an denen semantisch getrennt werden soll
        self.headers_to_split_on = [
            ("#", "Header 1"),
            ("##", "Header 2"),
            ("###", "Header 3"),
            ("####", "Header 4"),
        ]

    # ======================================================
    # REPOSITORY PREPARATION (CODE & JSON)
    # ======================================================
    
    async def prepare_repository(self, workspace_id: str):
        repo_path = Path(f"workspaces/{workspace_id}/repository")
        allowed_extensions = {
            ".py", ".java", ".js", ".ts", ".tsx", ".md", ".json",
            ".yaml", ".yml", ".xml", ".sql", ".gradle", ".kt", ".kts"
        }

        async def log(msg: str):
            await progress_service.publish(msg)

        if not repo_path.exists():
            await log("ERROR: Repository not found")
            return

        await log("RAG preparation started")
        documents = []

        for file in repo_path.rglob("*"):
            if not file.is_file() or file.suffix.lower() not in allowed_extensions:
                continue

            try:
                text = file.read_text(encoding="utf-8")
                
                # OPTIMIERUNG: JSON in YAML umwandeln für besseres Embedding
                # (Ideal für Dateien wie HTMLSanityCheckerDrivers.json)
                if file.suffix.lower() == ".json":
                    try:
                        parsed_json = json.loads(text)
                        text = yaml.dump(parsed_json, allow_unicode=True, sort_keys=False)
                    except Exception:
                        pass # Falls JSON invalid, als reinen Text belassen

                documents.append({
                    "text": text,
                    "path": str(file.relative_to(repo_path)),
                })
            except Exception:
                continue

        await log(f"{len(documents)} files found")

        # Für reinen Code behalten wir den Recursive Splitter, für Markdown nutzen wir den semantischen
        char_splitter = RecursiveCharacterTextSplitter(chunk_size=1500, chunk_overlap=200)
        md_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=self.headers_to_split_on)

        chunks = []
        for doc in documents:
            text = doc["text"]
            
            # Wenn es eine Markdown-Datei ist (z.B. README.md), semantisch splitten
            if doc["path"].endswith(".md"):
                md_docs = md_splitter.split_text(text)
                split = char_splitter.split_documents(md_docs) # Fallback für extrem lange Absätze
            else:
                split = char_splitter.create_documents([text])
            
            for index, s in enumerate(split):
                s.metadata["file_path"] = doc["path"]
                s.metadata["chunk_index"] = index
            
            chunks.extend(split)

        await log(f"{len(chunks)} Chunks created")

        embeddings = await self._embed_in_batches(chunks, log)
        await self._store_in_chroma(workspace_id, chunks, embeddings, log)
        await log("Repository ready")

# ======================================================
    # PDF / DOC DOCUMENTATION PREPARATION (pdfplumber)
    # ======================================================

    async def prepare_documentation(self, workspace_id: str, doc_path: Path):
        """Indexiert eine einzelne Dokumentationsdatei (PDF mit pdfplumber oder Text)."""
        import re
        
        async def log(msg: str):
            print(f"[RAG-Doc] {msg}")
            await progress_service.publish(msg)
        
        await log(f"Start Indexierung für: {doc_path.name}")
        text = ""

        try:
            if doc_path.suffix.lower() == ".pdf":
                import pdfplumber
                with pdfplumber.open(doc_path) as pdf:
                    for page in pdf.pages:
                        # layout=True ENTFERNT: Liest zusammenhängenden Textfluss statt Spalten-Layouts
                        extracted = page.extract_text()
                        if extracted:
                            text += extracted + "\n\n"
                
                # BEREINIGUNG: Mehrfache künstliche Zeilenumbrüche & Leerzeichen zusammenfassen
                text = re.sub(r'[ \t]+', ' ', text)          # Mehrere Leerzeichen -> 1 Leerzeichen
                text = re.sub(r'\n{3,}', '\n\n', text)       # Mehrere Leerzeilen -> 1 Leerzeile
                
                await log(f"PDF mit pdfplumber gelesen ({len(text)} Zeichen)")
            else:
                text = doc_path.read_text(encoding="utf-8")
        except Exception as e:
            await log(f"FEHLER bei PDF-Extraktion: {str(e)}")
            traceback.print_exc()
            return

        if not text.strip():
            await log("ERROR: No text extracted from document (Datei ist leer oder unlesbar)")
            return

        # Splitter mit expliziten Trennzeichen & Mindestabsätzen
        char_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=150,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
        
        if doc_path.suffix.lower() == ".pdf":
            final_docs = char_splitter.create_documents([text])
        else:
            md_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=self.headers_to_split_on)
            md_docs = md_splitter.split_text(text)
            final_docs = char_splitter.split_documents(md_docs)

        for index, s in enumerate(final_docs):
            s.metadata["file_path"] = str(doc_path.name)
            s.metadata["chunk_index"] = index
            s.metadata["source"] = "documentation"
            
        await log(f"{len(final_docs)} Chunks aus Dokumentation erstellt")
        
        embeddings = await self._embed_in_batches(final_docs, log)
        await self._store_in_chroma(
            workspace_id, final_docs, embeddings, log, 
            collection_name=f"workspace_{workspace_id}_doc"
        )
        await log("Dokumentation erfolgreich in ChromaDB gespeichert!")
        
    # ======================================================
    # HTML DOCUMENTATION PREPARATION (Markdownify)
    # ======================================================

    async def prepare_html_url_documentation(self, workspace_id: str, start_url: str):
        """Lädt eine HTML-Seite per URL, folgt Links zu Unterseiten, säubert sie und indiziert sie als Markdown-Chunks."""
        async def log(msg: str):
            print(f"[RAG-HTML-URL] {msg}")
            await progress_service.publish(msg)

        await log(f"Starte rekursiven Download der HTML-Dokumentation ab: {start_url}")
        
        # Stelle sicher, dass die Basis-URL mit einem Slash endet, damit urljoin richtig funktioniert
        base_url = start_url if start_url.endswith('/') else start_url + '/'
        
        visited_urls = set()
        queue = [start_url]
        all_final_docs = []

        try:
            async with httpx.AsyncClient(follow_redirects=True, timeout=15.0) as client:
                
                while queue:
                    current_url = queue.pop(0)
                    
                    if current_url in visited_urls:
                        continue
                    visited_urls.add(current_url)

                    await log(f"Lade: {current_url}")
                    
                    try:
                        response = await client.get(current_url)
                        response.raise_for_status()
                        html_content = response.text
                    except Exception as e:
                        await log(f"Überspringe {current_url} wegen Fehler: {str(e)}")
                        continue

                    soup = BeautifulSoup(html_content, "html.parser")

                    # 1. NEU: Links extrahieren, BEVOR wir die Navigation (nav/header) löschen
                    # Um sicherzugehen, suchen wir Links primär im <main> Bereich (falls vorhanden)
                    main_content = soup.find('main') or soup
                    for a_tag in main_content.find_all('a', href=True): # type: ignore
                        next_url = urljoin(current_url, a_tag['href']) # type: ignore
                        next_url, _ = urldefrag(next_url) # Anker (z.B. #content) entfernen, da es dieselbe Seite ist

                        # Nur Links in die Queue packen, die ZUR GLEICHEN DOKUMENTATION gehören
                        if next_url.startswith(base_url) and next_url not in visited_urls:
                            queue.append(next_url)

                    # 2. HTML Säubern (Dein bisheriger Code)
                    for element in soup(["script", "style", "nav", "footer", "header", "aside"]):
                        element.decompose()

                    # 3. HTML in Markdown konvertieren
                    md_text = md(str(soup), heading_style="ATX")
                    if not md_text.strip():
                        continue # Leere Seiten überspringen

                    # 4. Chunking für diese spezifische Seite
                    md_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=self.headers_to_split_on)
                    char_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)

                    md_docs = md_splitter.split_text(md_text)
                    final_docs = char_splitter.split_documents(md_docs)

                    for index, s in enumerate(final_docs):
                        # Wir speichern die exakte URL der Unterseite in den Metadaten!
                        s.metadata["file_path"] = current_url 
                        s.metadata["chunk_index"] = index
                        s.metadata["source"] = "html_url"
                        
                    all_final_docs.extend(final_docs)

        except Exception as e:
            await log(f"ERROR: Fataler Fehler beim Crawlen: {str(e)}")
            return

        if not all_final_docs:
            await log("ERROR: Keine Dokumente extrahiert.")
            return

        await log(f"{len(all_final_docs)} Chunks aus insgesamt {len(visited_urls)} HTML-Seiten erstellt.")

        # 5. Alles zusammen embedden und in ChromaDB speichern
        embeddings = await self._embed_in_batches(all_final_docs, log)
        await self._store_in_chroma(
            workspace_id, all_final_docs, embeddings, log,
            collection_name=f"workspace_{workspace_id}_doc"
        )
        await log("HTML-Dokumentation erfolgreich indiziert!")

    # ======================================================
    # EMBEDDINGS & CHROMA STORE (Unverändert, nur robuster)
    # ======================================================

    @retry(stop=stop_after_attempt(5), wait=wait_exponential(multiplier=1, min=5, max=20))
    async def _embed_in_batches(self, chunks, log):
        texts = [c.page_content for c in chunks]
        all_embeddings = []
        for i in range(0, len(texts), self.batch_size):
            batch_texts = texts[i:i + self.batch_size]
            try:
                batch_embeddings = await self.embedding_model.aembed_documents(batch_texts)
                all_embeddings.extend(batch_embeddings)
            except Exception as e:
                await log(f"Embedding Fehler im Batch: {str(e)}")
                raise
        return all_embeddings


    async def _store_in_chroma(self, workspace_id, chunks, embeddings, log, collection_name: Optional[str] = None):
        if collection_name is None:
            collection_name = f"workspace_{workspace_id}"
        
        client = chromadb.HttpClient(host="chromadb", port=8000)
        collection = client.get_or_create_collection(name=collection_name)

        ids = [f"{workspace_id}_{i}" for i in range(len(chunks))]
        texts = [c.page_content for c in chunks]
        metadatas = [c.metadata for c in chunks]

        collection.add(
            ids=ids,
            documents=texts,
            metadatas=metadatas,
            embeddings=embeddings
        )


rag_service = RagService()