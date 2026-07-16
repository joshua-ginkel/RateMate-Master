from pathlib import Path
from typing import Optional

from langchain_text_splitters import RecursiveCharacterTextSplitter
import chromadb
from tenacity import stop_after_attempt, retry, wait_exponential

from services.progress_service import progress_service
from modelRegistry import get_embeddings
from bs4 import BeautifulSoup
import PyPDF2



class RagService:

    def __init__(self):
        self.embedding_model = get_embeddings()

        self.batch_size = 32  # stabil für API limits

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

        # -----------------------------
        # 1. FILE INVENTORY
        # -----------------------------
        await log("Scanning repository files")

        documents = []

        for file in repo_path.rglob("*"):
            if not file.is_file():
                continue
            if file.suffix.lower() not in allowed_extensions:
                continue

            try:
                text = file.read_text(encoding="utf-8")
                documents.append({
                    "text": text,
                    "path": str(file.relative_to(repo_path)),
                })
            except Exception:
                continue

        await log(f"{len(documents)} files found")

        # -----------------------------
        # 2. CHUNKING
        # -----------------------------
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=1500,
            chunk_overlap=200
        )

        await log("Start chunking")

        chunks = []
        for doc in documents:
            split = splitter.create_documents([doc["text"]])
            for index, s in enumerate(split):
                s.metadata["file_path"] = doc["path"]
                s.metadata["chunk_index"] = index
            chunks.extend(split)

        await log(f"{len(chunks)} Chunks created")

        # -----------------------------
        # 3. EMBEDDINGS (FHGENIE)
        # -----------------------------
        await log("Start creating embeddings")

        embeddings = await self._embed_in_batches(
            chunks,
            log
        )

        # -----------------------------
        # 4. CHROMA INSERT
        # -----------------------------
        await log("Saving in ChromaDB")

        await self._store_in_chroma(
            workspace_id,
            chunks,
            embeddings,
            log
        )

        await log("Repository ready")

    # ======================================================
    # EMBEDDINGS
    # ======================================================

    @retry(stop=stop_after_attempt(5), wait=wait_exponential(multiplier=1, min=5, max=20))
    async def _embed_in_batches(self, chunks, log):

        texts = [c.page_content for c in chunks]

        all_embeddings = []

        for i in range(0, len(texts), self.batch_size):

            batch_texts = texts[i:i + self.batch_size]

            try:
                batch_embeddings = await self.embedding_model.aembed_documents(
                    batch_texts
                )
                all_embeddings.extend(batch_embeddings)

            except Exception as e:
                await log(f"Embedding Fehler im Batch: {str(e)}")
                raise

        return all_embeddings

    # ======================================================
    # CHROMA STORE
    # ======================================================

    async def _store_in_chroma(self, workspace_id, chunks, embeddings, log, collection_name: Optional[str] = None):

        if collection_name is None:
            collection_name = f"workspace_{workspace_id}"
        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )

        print("[RAG] ChromaDB heartbeat OK")

        collection = client.get_or_create_collection(
            name=collection_name
        )

        ids = [f"{workspace_id}_{i}" for i in range(len(chunks))]
        texts = [c.page_content for c in chunks]
        metadatas = [c.metadata for c in chunks]

        await log(f"Saving {len(chunks)} chunks in ChromaDB")

        collection.add(
            ids=ids,
            documents=texts,
            metadatas=metadatas,
            embeddings=embeddings
        )

        print("[RAG] ChromaDB storage done")
    
    async def prepare_documentation(self, workspace_id: str, doc_path: Path):
        """Indexiert eine einzelne Dokumentationsdatei (PDF/HTML)."""
        print("!!!! START prepare_documentation !!!!")
        async def log(msg: str):
            await progress_service.publish(msg)
        
        await log("Dokumentation wird indexiert...")
        
        # PDF-Text extrahieren
        try:
            text = ""
            with open(doc_path, "rb") as f:
                reader = PyPDF2.PdfReader(f)
                for page in reader.pages:
                    text += page.extract_text() + "\n"
            await log(f"PDF-Extraktion erfolgreich ({len(text)} Zeichen)")
        except Exception as e:
            await log(f"PDF-Extraktion fehlgeschlagen: {str(e)}")
            # Fallback: Versuche Text-Datei
            try:
                text = doc_path.read_text(encoding="utf-8")
                await log(f"Text-Datei erfolgreich gelesen ({len(text)} Zeichen)")
            except Exception as e2:
                await log(f"ERROR: Could not read document: {str(e2)}")
                return
        
        if not text.strip():
            await log("ERROR: No text extracted from document")
            return
        
        await log(f"Dokumentation extrahiert ({len(text)} Zeichen)")
        
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=1500,
            chunk_overlap=200
        )
        
        docs = splitter.create_documents([text])
        
        # NEU: Metadaten befüllen, damit ChromaDB nicht meckert
        for index, s in enumerate(docs):
            s.metadata["file_path"] = str(doc_path.name)  # oder str(doc_path)
            s.metadata["chunk_index"] = index
            s.metadata["source"] = "documentation"
            
        await log(f"{len(docs)} Chunks aus Dokumentation erstellt")
        
        # Embeddings
        embeddings = await self._embed_in_batches(docs, log)
        
        # In ChromaDB speichern (in die separate Dokumentations-Collection)
        await self._store_in_chroma(workspace_id, docs, embeddings, log, collection_name=f"workspace_{workspace_id}_doc")
        
        await log("Dokumentation erfolgreich indexiert!")
        
        await log("Dokumentation Stored")
    
    async def prepare_html_documentation(self, workspace_id: str, workspace_path: Path):
        """Extrahiert Text aus crawled HTML-Dateien und indexiert sie in ChromaDB."""

        async def log(msg: str):
            await progress_service.publish(msg)
        print("!!!! START prepare_html_documentation !!!!")
        try:
            print(f"[RAG] prepare_html_documentation called with workspace_path: {workspace_path}")
            print(f"[RAG] workspace_path exists: {workspace_path.exists()}")
            print(f"[RAG] workspace_path is_dir: {workspace_path.is_dir()}")
            
            # Liste alle Dateien im Verzeichnis auf
            if workspace_path.exists() and workspace_path.is_dir():
                all_files = list(workspace_path.glob("*"))
                print(f"[RAG] Files in workspace_path: {[f.name for f in all_files]}")
            
            await log(f"[RAG] Start text extraction for workspace {workspace_id}")
            
            # FIX: Rekursive Suche nach HTML-Dateien
            html_files = list(workspace_path.rglob("*.html"))
            print(f"[RAG] Found {len(html_files)} HTML files in {workspace_path}")
            if not html_files:
                await log("[RAG] No HTML files found")
                return
            
            await log(f"[RAG] HTML files found: {len(html_files)}")
            
            documents = []
            for html_file in html_files:
                try:
                    html_content = html_file.read_text(encoding="utf-8")
                    soup = BeautifulSoup(html_content, "html.parser")
                    
                    # Scripts und Styles entfernen
                    for script in soup(["script", "style"]):
                        script.decompose()
                    
                    text = soup.get_text(separator="\n", strip=True)
                    if text:
                        documents.append({
                            "text": text,
                            "path": str(html_file.relative_to(workspace_path)),
                            "source": "html"
                        })
                except Exception as e:
                    await log(f"[RAG] Fehler beim Lesen von {html_file}: {str(e)}")
                    continue
            
            if not documents:
                return
            
            # Chunking
            splitter = RecursiveCharacterTextSplitter(chunk_size=1500, chunk_overlap=200)
            chunks = []
            for doc in documents:
                split_docs = splitter.create_documents([doc["text"]])
                for index, s in enumerate(split_docs):
                    s.metadata["file_path"] = doc["path"]
                    s.metadata["source"] = doc["source"]
                    s.metadata["chunk_index"] = index
                chunks.extend(split_docs)
            
            await log(f"[RAG] Chunks created: {len(chunks)}")
            
            # Nutzen der bestehenden RagService-Logik (inkl. Retries & Batches)
            embeddings = await self._embed_in_batches(chunks, log)
            await self._store_in_chroma(workspace_id, chunks, embeddings, log, collection_name=f"workspace_{workspace_id}_doc")
            
            print(f"[RAG] Documentation indexing completed for workspace {workspace_id}, stored in collection workspace_{workspace_id}_doc")
            await log(f"[RAG] Documentation indexing completed for workspace {workspace_id}")
            await log("RAG training completed")
        except Exception as e:
            print(f"[RAG] Error in prepare_html_documentation: {str(e)}")
            import traceback
            traceback_str = traceback.format_exc()
            print(f"[RAG] Traceback: {traceback_str}")
            await log(f"[RAG] Error in prepare_html_documentation: {str(e)}")
            await log(f"[RAG] Traceback: {traceback_str}")


rag_service = RagService()