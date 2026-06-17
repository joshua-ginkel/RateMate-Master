import os
import requests
from crewai.tools import BaseTool
from pydantic import BaseModel, Field


MCP_URL = os.getenv("MCP_GIT_URL", "http://localhost:3001")


class ListFilesInput(BaseModel):
    directory: str = Field(..., description="Repository root path")


class MCPListFilesSchema(BaseModel):
    directory: str = Field(...)


class MCPListFilesTool(BaseTool):
    name: str = "mcp_list_files"
    description: str = "List files via MCP Git Server"

    args_schema: type[MCPListFilesSchema] = MCPListFilesSchema  # ✅ WICHTIG

    def _run(self, directory: str):
        response = requests.post(
            "http://mcp:3000/list",
            json={"directory": directory},
        )
        return response.json()
    
    
class ReadFileInput(BaseModel):
    file_path: str = Field(..., description="Absolute file path")


class MCPReadFileTool(BaseTool):
    name: str = "mcp_read_file"
    description: str = "Reads file content via MCP Git server"
    args_schema = ReadFileInput

    def _run(self, file_path: str):
        response = requests.post(
            f"{MCP_URL}/read-file",
            json={"file_path": file_path}
        )
        response.raise_for_status()
        return response.json()
    
    
class SearchInput(BaseModel):
    query: str = Field(..., description="Search query for repository")


class MCPSearchTool(BaseTool):
    name: str = "mcp_search_repo"
    description: str = "Semantic search over repository via MCP"
    args_schema = SearchInput

    def _run(self, query: str):
        response = requests.post(
            f"{MCP_URL}/search",
            json={"query": query}
        )
        response.raise_for_status()
        return response.json()
    
    
class MCPRepoTreeTool(BaseTool):
    name: str = "mcp_repo_tree"
    description: str = "Returns repository tree structure"

    def _run(self):
        response = requests.post(
            f"{MCP_URL}/tree",
            json={}
        )
        response.raise_for_status()
        return response.json()