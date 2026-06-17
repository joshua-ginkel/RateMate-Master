from langchain_chroma import Chroma
from langchain_ollama import OllamaEmbeddings


class RetrievalService:

    def __init__(self):

        self.embedding_model = OllamaEmbeddings(
            model="nomic-embed-text",
            base_url="http://host.docker.internal:11434"
        )

    def search(
        self,
        workspace_id: str,
        query: str,
        k: int = 10
    ):

        db = Chroma(
            persist_directory=f"workspaces/{workspace_id}/vectorstore",
            embedding_function=self.embedding_model
        )

        return db.similarity_search(
            query=query,
            k=k
        )