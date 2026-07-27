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
        "Nützlich, um die Codebasis und Dokumentation des Repositories zu durchsuchen. "
        "Nutze dieses Tool immer dann, wenn du spezifische Implementierungsdetails, "
        "Architekturmuster, Konfigurationen, Framework-Nutzungen oder potenzielle Schwachstellen "
        "im echten Code überprüfen musst, um Bedenken zu validieren. "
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
            return f"Keine relevanten Code-Segmente für die Anfrage '{query}' im Repository gefunden."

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

    def _read_complete_file(self, relative_path: str) -> str:
        """Liest die komplette Datei aus dem Repository-Verzeichnis."""
        try:
            # Versuche verschiedene Pfade
            possible_paths = [
                f"./workspaces/{self.workspace_id}/repository/{relative_path}",
                f"./workspaces/{self.workspace_id}/{relative_path}",
                f"/workspace/{self.workspace_id}/repository/{relative_path}",
                f"/workspace/{self.workspace_id}/{relative_path}",
            ]
            
            for path in possible_paths:
                if os.path.exists(path):
                    print(f"[RAG TOOL]   Datei gefunden: {path}")
                    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
                        return f.read()
            
            print(f"[RAG TOOL]   WARNING: Datei nicht gefunden: {relative_path}")
            print(f"[RAG TOOL]   Versuchte Pfade: {possible_paths}")
            return None # type: ignore
        except Exception as e:
            print(f"[RAG TOOL]   ERROR beim Lesen von {relative_path}: {str(e)}")
            return None # type: ignore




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
        
        # Konsistente Collections
        collection_names = [
            f"workspace_{workspace_id}",           # Repository-Code + hochgeladene Texte
            f"workspace_{workspace_id}_doc"       # Dokumentation (PDF & HTML)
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