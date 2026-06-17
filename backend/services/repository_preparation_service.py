""" from pathlib import Path

from services.file_inventory_service import FileInventoryService
from services.chunking_service import ChunkingService
from services.embedding_service import EmbeddingService
from services.progress_service import progress_service


class RepositoryPreparationService:

    def __init__(self):

        self.file_inventory_service = (
            FileInventoryService()
        )

        self.chunking_service = (
            ChunkingService()
        )

        self.embedding_service = (
            EmbeddingService()
        )

    async def prepare(
        self,
        workspace_id: str
    ):

        repo_path = (
            Path("workspaces")
            / workspace_id
            / "repository"
        )

        if not repo_path.exists():
            raise ValueError(
                f"Repository not found: {repo_path}"
            )

        await progress_service.publish(
            workspace_id,
            "RAG Vorbereitung gestartet"
        )

        # ----------------------------------
        # File Inventory
        # ----------------------------------

        await progress_service.publish(
            workspace_id,
            "Dateiinventar wird erstellt"
        )

        inventory = (
            self.file_inventory_service
            .build_file_inventory(
                str(repo_path)
            )
        )

        if inventory is None:
            inventory = []

        await progress_service.publish(
            workspace_id,
            f"{len(inventory)} Dateien gefunden"
        )

        # ----------------------------------
        # Chunking
        # ----------------------------------

        await progress_service.publish(
            workspace_id,
            "Repository wird gechunkt"
        )

        chunks = (
            self.chunking_service
            .chunk_repository(
                str(repo_path)
            )
        )

        if chunks is None:
            chunks = []

        await progress_service.publish(
            workspace_id,
            f"{len(chunks)} Chunks erstellt"
        )

        # ----------------------------------
        # Embeddings
        # ----------------------------------

        await progress_service.publish(
            workspace_id,
            "Embeddings werden erzeugt"
        )

        self.embedding_service.index_chunks(
            workspace_id=workspace_id,
            chunks=chunks
        )

        await progress_service.publish(
            workspace_id,
            "Embeddings erfolgreich gespeichert"
        )

        await progress_service.publish(
            workspace_id,
            "Repository bereit"
        )

        return {
            "workspace_id": workspace_id,
            "files": len(inventory),
            "chunks": len(chunks),
            "status": "ready"
        } """