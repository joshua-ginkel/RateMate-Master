from pydantic import BaseModel


class CloneRepositoryRequest(BaseModel):
    url: str


class CloneRepositoryResponse(BaseModel):
    workspace_id: str
    repo_path: str


class RepositoryFilesRequest(BaseModel):
    workspace_id: str


class RepositoryFilesResponse(BaseModel):
    repository_files: list[str]
    uploaded_files: list[str]