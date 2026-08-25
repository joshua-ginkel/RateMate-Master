import chromadb
import os
from crewai.tools import BaseTool
from pydantic import BaseModel, Field
from langchain_chroma import Chroma
from modelRegistry import get_embeddings


# 1. Das Schema für das LLM: Der Agent sieht NUR NOCH die Query!
class RagSearchInput(BaseModel):
    query: str = Field(
        ..., 
        description="Die Suchphrase oder Frage zum Quellcode (z. B. 'Wie ist das Error Handling implementiert?' oder 'Gibt es Rate Limiting?')."
    )


class RagSearchTool(BaseTool):
    name: str = "rag_search"
    description: str = (
        "Nützlich, um die hochgeladene HTML-Dokumentation zu durchsuchen. "
        "Nutze dieses Tool, um Informationen aus der externen Dokumentation zu finden, "
        "die der Benutzer über die 'Prepare documentation' Funktion hochgeladen hat. "
        "WICHTIG: Diese Suche gibt MAXIMAL 3 sehr relevante Dokumente zurück. Nutze sie sparsam."
    )
    args_schema: type[RagSearchInput] = RagSearchInput
    
    workspace_id: str = ""
    
    def _run(self, query: str) -> str:
        print("\n" + "=" * 80)
        print(f"[RAG TOOL] Aufruf für Workspace: {self.workspace_id}")
        print(f"[RAG TOOL] Query: {query}")
        print("=" * 80)
        
        retrieval = RetrievalService()
        docs = retrieval.search(
            workspace_id=self.workspace_id,
            query=query,
            k=3
        )
        
        if not docs:
            return f"Keine relevanten Dokumente für die Anfrage '{query}' in der hochgeladenen Dokumentation gefunden."

        result = []
        for i, doc in enumerate(docs):
            file_path = doc.metadata.get('file_path', 'unknown')
            
            # WICHTIG: Nutze primär den Chunk-Inhalt statt der ganzen Datei, 
            # um den Request-Payload klein zu halten und 413-Fehler zu vermeiden!
            content_to_use = doc.page_content
            
            result.append(
                f"FILE:\n{file_path}\n\n"
                f"CONTENT:\n{content_to_use}"
            )

        return "\n\n---\n\n".join(result)


# 2. Tool: Liste alle verfügbaren Dokumentationsseiten auf
class ListDocumentationPagesInput(BaseModel):
    pass


class ListDocumentationPagesTool(BaseTool):
    name: str = "list_documentation_pages"
    description: str = (
        "Listet alle verfügbaren Dokumentationsseiten (URLs) mit kurzen Beschreibungen auf. "
        "Nutze dieses Tool, um eine Übersicht über die verfügbare Dokumentation zu erhalten, "
        "bevor du gezielt nach Informationen suchst."
    )
    args_schema: type[ListDocumentationPagesInput] = ListDocumentationPagesInput
    
    workspace_id: str = ""
    
    def _run(self) -> str:
        print("\n" + "=" * 80)
        print(f"[LIST PAGES TOOL] Aufruf für Workspace: {self.workspace_id}")
        print("=" * 80)
        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )
        
        try:
            doc_collection = client.get_collection(name=f"workspace_{self.workspace_id}_doc")
            all_docs = doc_collection.get()
            
            if not all_docs:
                return "Keine Dokumentationsseiten gefunden."
            
            metadatas = all_docs.get("metadatas", [])
            documents = all_docs.get("documents") or []
            
            if not metadatas:
                return "Keine Dokumentationsseiten gefunden."
            
            # Gruppiere nach URL und nimm den ersten Chunk als Beschreibung
            pages = {}
            for i, metadata in enumerate(metadatas):
                url = metadata.get("file_path", "unknown")
                if url not in pages:
                    content = documents[i] if i < len(documents) else ""  # type: ignore
                    pages[url] = content[:200] + "..." if len(content) > 200 else content
            
            result = "Verfügbare Dokumentationsseiten:\n\n"
            for url, description in sorted(pages.items()):
                result += f"- **{url}**\n  {description}\n\n"
            
            result += f"Insgesamt: {len(pages)} Seiten"
            return result
            
        except Exception as e:
            return f"Fehler beim Abrufen der Dokumentationsseiten: {str(e)}"


# 3. Tool: Liest eine komplette Seite
class ReadDocumentationPageInput(BaseModel):
    url: str = Field(
        ...,
        description="Die URL der Seite, die gelesen werden soll."
    )


class ReadDocumentationPageTool(BaseTool):
    name: str = "read_documentation_page"
    description: str = (
        "Liest die komplette Inhaltsangabe einer Dokumentationsseite als Markdown. "
        "Nutze dieses Tool, wenn du den vollständigen Kontext einer Seite benötigst, "
        "nachdem du mit 'list_documentation_pages' oder 'rag_search' die relevante Seite identifiziert hast."
    )
    args_schema: type[ReadDocumentationPageInput] = ReadDocumentationPageInput
    
    workspace_id: str = ""
    
    def _run(self, url: str) -> str:
        print("\n" + "=" * 80)
        print(f"[READ PAGE TOOL] Aufruf für Workspace: {self.workspace_id}")
        print(f"[READ PAGE TOOL] URL: {url}")
        print("=" * 80)
        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )
        
        try:
            doc_collection = client.get_collection(name=f"workspace_{self.workspace_id}_doc")
            
            # Filtere nach URL
            result = doc_collection.get(
                where={"file_path": url}
            )
            
            if not result:
                return f"Keine Inhalte für die Seite '{url}' gefunden."
            
            documents = result.get("documents") or []
            metadatas = result.get("metadatas") or []
            
            if not documents:
                return f"Keine Inhalte für die Seite '{url}' gefunden."
            
            # Sortiere nach chunk_index
            chunks = list(zip(documents, metadatas))  # type: ignore
            chunks.sort(key=lambda x: x[1].get("chunk_index", 0))  # type: ignore
            
            # Füge alle Chunks zusammen
            full_content = "\n\n".join([chunk[0] for chunk in chunks])
            
            return f"INHALT VON: {url}\n\n{full_content}"
            
        except Exception as e:
            return f"Fehler beim Lesen der Seite '{url}': {str(e)}"


class RetrievalService:
    _embeddings = get_embeddings()

    def search(self, workspace_id: str, query: str, k: int = 8):
        print("\n" + "=" * 80)
        print(f"[RetrievalService] START")
        print(f"[RetrievalService] workspace_id: '{workspace_id}'")
        print(f"[RetrievalService] workspace_id type: {type(workspace_id)}")
        print(f"[RetrievalService] query: '{query}'")
        print(f"[RetrievalService] k: {k}")
        print("=" * 80)
        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )

        all_docs_with_scores = []
        
        # NUR die Dokumentation-Collection durchsuchen (kein Zugriff auf lokalen Code!)
        collection_names = [
            f"workspace_{workspace_id}_doc"       # Dokumentation (HTML/PDF)
        ]
        
        print(f"[RetrievalService] Collection names: {collection_names}")
        
        for collection_name in collection_names:
            print(f"[RetrievalService] Suche in Collection: '{collection_name}'")
            try:
                db = Chroma(
                    client=client,
                    collection_name=collection_name,
                    embedding_function=self._embeddings
                )
                
                # similarity_search_with_score liefert Tuple: (Document, distance_score)
                docs_and_scores = db.similarity_search_with_score(query=query, k=k)
                print(f"[RetrievalService] Collection '{collection_name}': {len(docs_and_scores)} Dokumente gefunden")
                all_docs_with_scores.extend(docs_and_scores)
                
                for i, (doc, score) in enumerate(docs_and_scores):
                    print(f"[RetrievalService]   Doc {i+1} in '{collection_name}':")
                    print(f"[RetrievalService]     score: {score}")
                    print(f"[RetrievalService]     file_path: {doc.metadata.get('file_path', 'unknown')}")
                    print(f"[RetrievalService]     content length: {len(doc.page_content)}")
                    
            except Exception as e:
                print(f"[RetrievalService] Collection '{collection_name}' nicht gefunden oder leer: {str(e)}")
                continue
        
        print(f"[RetrievalService] Gesamt-Dokumente vor Sortierung: {len(all_docs_with_scores)}")
        
        if not all_docs_with_scores:
            print("[RetrievalService] Keine Dokumente gefunden, return []")
            return []

        # Nach Distanz-Score sortieren (kleinerer Score = bessere Übereinstimmung)
        # x[1] greift auf den distance_score im Tuple (doc, score) zu
        all_docs_with_scores.sort(key=lambda x: x[1])
        
        # Die global besten k Dokumente extrahieren
        best_docs = [doc for doc, score in all_docs_with_scores[:k]]
        
        print(f"[RetrievalService] Gesamt: {len(best_docs)} Dokumente nach Relevanz-Merge ausgewählt")
        for i, doc in enumerate(best_docs):
            print(f"[RetrievalService] Best Doc {i+1}:")
            print(f"[RetrievalService]   file_path: {doc.metadata.get('file_path', 'unknown')}")
            print(f"[RetrievalService]   content length: {len(doc.page_content)}")
        
        print("[RetrievalService] END")
        print("=" * 80 + "\n")
        return best_docs