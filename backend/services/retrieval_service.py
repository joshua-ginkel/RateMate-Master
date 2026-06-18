from langchain_chroma import Chroma

from modelRegistry import get_embeddings


class RetrievalService:

    _embeddings = get_embeddings()

    def search(
        self,
        workspace_id: str,
        query: str,
        k: int = 10
    ):
        
        print("=" * 80)
        print("RAG SEARCH")
        print("workspace_id:", workspace_id)
        print("query:", query)
        print("=" * 80)

        db = Chroma(
            persist_directory=f"workspaces/{workspace_id}/vectorstore",
            embedding_function=self._embeddings
        )

        return db.similarity_search(
            query=query,
            k=k
        )