import chromadb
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
        "Nützlich, um die Codebasis und Dokumentation des Repositories zu durchsuchen. "
        "Nutze dieses Tool immer dann, wenn du spezifische Implementierungsdetails, "
        "Architekturmuster, Konfigurationen, Framework-Nutzungen oder potenzielle Schwachstellen "
        "im echten Code überprüfen musst, um Bedenken zu validieren."
    )
    args_schema: type[RagSearchInput] = RagSearchInput
    
    workspace_id: str = ""

    def _run(self, query: str) -> str:
        print("=" * 80)
        print(f"[RAG TOOL] Aufruf für Workspace: {self.workspace_id}")
        print(f"[RAG TOOL] Query: {query}")
        print("=" * 80)
        
        retrieval = RetrievalService()
        docs = retrieval.search(
            workspace_id=self.workspace_id,
            query=query
        )
        
        if not docs:
            return f"Keine relevanten Code-Segmente für die Anfrage '{query}' im Repository gefunden."

        result = []
        for doc in docs:
            result.append(
                f"FILE:\n{doc.metadata.get('file_path', 'unknown')}\n\n"
                f"CONTENT:\n{doc.page_content}"
            )

        return "\n\n---\n\n".join(result)


class RetrievalService:
    _embeddings = get_embeddings()

    def search(self, workspace_id: str, query: str, k: int = 8):
        print(f"🔍 [RetrievalService] Starte Chroma-Ähnlichkeitssuche via HTTP (k={k})...")
        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )

        all_docs_with_scores = []
        
        # Konsistente Collections
        collection_names = [
            f"workspace_{workspace_id}",           # Repository-Code + hochgeladene Texte
            f"workspace_{workspace_id}_doc"       # Dokumentation (PDF & HTML)
        ]
        
        for collection_name in collection_names:
            try:
                db = Chroma(
                    client=client,
                    collection_name=collection_name,
                    embedding_function=self._embeddings
                )
                
                # similarity_search_with_score liefert Tuple: (Document, distance_score)
                docs_and_scores = db.similarity_search_with_score(query=query, k=k)
                all_docs_with_scores.extend(docs_and_scores)
                print(f"🔍 [RetrievalService] Collection '{collection_name}': {len(docs_and_scores)} Dokumente gefunden")
                
            except Exception as e:
                print(f"🔍 [RetrievalService] Collection '{collection_name}' nicht gefunden oder leer: {str(e)}")
                continue
        
        if not all_docs_with_scores:
            return []

        # Nach Distanz-Score sortieren (kleinerer Score = bessere Übereinstimmung)
        # x[1] greift auf den distance_score im Tuple (doc, score) zu
        all_docs_with_scores.sort(key=lambda x: x[1])
        
        # Die global besten k Dokumente extrahieren
        best_docs = [doc for doc, score in all_docs_with_scores[:k]]
        
        print(f"🔍 [RetrievalService] Gesamt: {len(best_docs)} Dokumente nach Relevanz-Merge ausgewählt")
        return best_docs