import asyncio
from pathlib import Path

from langchain_text_splitters import RecursiveCharacterTextSplitter
import chromadb

from services.progress_service import progress_service
from modelRegistry import get_embeddings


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
            print(f"[{workspace_id}] {msg}", flush=True)
            await progress_service.publish(workspace_id, msg)

        if not repo_path.exists():
            await log("ERROR: Repository nicht gefunden")
            return

        await log("RAG Vorbereitung gestartet")

        # -----------------------------
        # 1. FILE INVENTORY
        # -----------------------------
        await log("Dateiinventar wird erstellt")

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
                    "path": str(file.relative_to(repo_path))
                })
            except Exception:
                continue

        await log(f"{len(documents)} Dateien gefunden")

        # -----------------------------
        # 2. CHUNKING
        # -----------------------------
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=1500,
            chunk_overlap=200
        )

        chunks = []
        for doc in documents:
            split = splitter.create_documents([doc["text"]])
            for s in split:
                s.metadata["file_path"] = doc["path"]
            chunks.extend(split)

        await log(f"{len(chunks)} Chunks erstellt")

        # -----------------------------
        # 3. EMBEDDINGS (FHGENIE)
        # -----------------------------
        await log("Embeddings starten (FhGenie Batch Mode)")

        embeddings = await self._embed_in_batches(
            chunks,
            workspace_id,
            log
        )

        # -----------------------------
        # 4. CHROMA INSERT
        # -----------------------------
        await log("Speichere in ChromaDB")

        await self._store_in_chroma(
            workspace_id,
            chunks,
            embeddings
        )

        await log("Repository bereit")

    # ======================================================
    # EMBEDDINGS (FHGENIE)
    # ======================================================

    async def _embed_in_batches(self, chunks, workspace_id, log):

        texts = [c.page_content for c in chunks]

        all_embeddings = []

        for i in range(0, len(texts), self.batch_size):

            batch_texts = texts[i:i + self.batch_size]

            await log(f"Embedding Batch {i}-{i+len(batch_texts)}")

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

    async def _store_in_chroma(self, workspace_id, chunks, embeddings):

        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )

        print("Heartbeat ChromaDB")
        print(client.heartbeat())

        collection = client.get_or_create_collection(
            name=f"workspace_{workspace_id}"
        )

        ids = [f"{workspace_id}_{i}" for i in range(len(chunks))]
        texts = [c.page_content for c in chunks]
        metadatas = [c.metadata for c in chunks]

        print("Adding to collection")

        collection.add(
            ids=ids,
            documents=texts,
            metadatas=metadatas,
            embeddings=embeddings
        )

        print("Done with ChromaDB storage")
        
rag_service = RagService()