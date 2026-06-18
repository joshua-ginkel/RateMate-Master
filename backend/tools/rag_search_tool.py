from crewai.tools import BaseTool
from pydantic import BaseModel, Field

from services.retrieval_service import RetrievalService


class RagSearchInput(BaseModel):
    workspace_id: str = Field(...)
    query: str = Field(...)


class RagSearchTool(BaseTool):

    name: str = "rag_search"
    description: str = (
        "Searches the repository knowledge base."
    )

    args_schema: type[RagSearchInput] = RagSearchInput

    def _run(
        self,
        workspace_id: str,
        query: str
    ) -> str:

        print("=" * 80)
        print("RAG TOOL CALLED")
        print("workspace_id:", workspace_id)
        print("query:", query)
        print("=" * 80)
        retrieval = RetrievalService()

        docs = retrieval.search(
            workspace_id=workspace_id,
            query=query
        )
        
        if not docs:
            return "No relevant documents found in the repository knowledge base."

        result = []

        for doc in docs:

            result.append(
                f"""
FILE:
{doc.metadata.get('file_path')}

CONTENT:
{doc.page_content}
"""
            )

        return "\n\n---\n\n".join(result)