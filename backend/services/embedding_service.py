""" import requests
import chromadb
import time


class EmbeddingService:

    def __init__(self):

        print("EMBEDDING SERVICE INIT START")
        self.client = chromadb.PersistentClient(
            path="./vectorstore"
        )
        print("EMBEDDING SERVICE INIT END")

    def create_embedding(
        self,
        text: str
    ) -> list[float]:

        start = time.perf_counter()

        response = requests.post(
            "http://host.docker.internal:11434/api/embeddings",
            json={
                "model": "nomic-embed-text",
                "prompt": text
            },
            timeout=120
        )

        duration = (
            time.perf_counter()
            - start
        )

        print(
            f"[OLLAMA] "
            f"{duration:.2f}s "
            f"({len(text)} Zeichen)"
        )

        response.raise_for_status()

        return response.json()["embedding"]

    def index_chunks(
        self,
        workspace_id: str,
        chunks: list[dict]
    ):
        
        print("INDEX_CHUNKS ENTERED")

        print("[CHROMA] before get_or_create_collection")

        collection = self.client.get_or_create_collection(
            name=workspace_id
        )

        print("[CHROMA] collection ready")

        total = len(chunks)

        print(
            f"[EMBEDDING] Starte Verarbeitung von "
            f"{total} Chunks"
        )

        overall_start = time.perf_counter()

        for index, chunk in enumerate(chunks, start=1):

            embedding_start = time.perf_counter()

            embedding = self.create_embedding(
                chunk["content"]
            )

            embedding_duration = (
                time.perf_counter()
                - embedding_start
            )

            upsert_start = time.perf_counter()

            collection.upsert(
                ids=[
                    f"{chunk['path']}:{chunk['chunk_index']}"
                ],
                embeddings=[
                    embedding
                ],
                documents=[
                    chunk["content"]
                ],
                metadatas=[
                    {
                        "path": chunk["path"],
                        "chunk_index": chunk["chunk_index"]
                    }
                ]
            )

            upsert_duration = (
                time.perf_counter()
                - upsert_start
            )

            print(
                f"[{index}/{total}] "
                f"embed={embedding_duration:.2f}s "
                f"upsert={upsert_duration:.2f}s "
                f"path={chunk['path']}"
            )

        overall_duration = (
            time.perf_counter()
            - overall_start
        )

        print(
            f"[EMBEDDING] Fertig in "
            f"{overall_duration:.2f}s"
        )

    def search(
        self,
        workspace_id: str,
        query: str,
        limit: int = 10
    ):

        collection = self.client.get_or_create_collection(
            name=workspace_id
        )

        query_embedding = self.create_embedding(
            query
        )

        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=limit
        )

        return results """