from pydantic import BaseModel


class CloneRepositoryRequest(BaseModel):
    url: str


class CloneRepositoryResponse(BaseModel):
    workspace_id: str
    repo_path: str
    indexing_status: str = "indexing"  # "indexing" or "ready"


class RepositoryFilesRequest(BaseModel):
    workspace_id: str


class RepositoryFilesResponse(BaseModel):
    repository_files: list[str]
    uploaded_files: list[str]
    indexing_status: str = "indexing"  # "indexing" or "ready"

class RagCollectionOverview(BaseModel):
    name: str
    count: int


class RepositoryRagOverviewResponse(BaseModel):
    workspace_id: str
    repository_files: list[str]
    uploaded_files: list[str]
    repository_chunk_count: int
    documentation_chunk_count: int
    total_chunk_count: int
    collections: list[RagCollectionOverview]
    indexing_status: str  # "ready" or "indexing"


class UMAPPoint(BaseModel):
    id: str
    x: float
    y: float
    file_path: str
    content_preview: str
    chunk_index: int
    source: str  # "repository" or "documentation"


class UMAPResponse(BaseModel):
    workspace_id: str
    points: list[UMAPPoint]
    total_points: int


class IndexingStatusResponse(BaseModel):
    workspace_id: str
    repository_chunks: int
    documentation_chunks: int
    total_chunks: int
    status: str  # "ready" or "indexing"