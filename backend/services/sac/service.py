from typing import Optional, List, Dict, Any, Tuple
from services.sac.file_handler import SACFileHandler
from services.sac.crawler import SACCrawler
from services.sac.evaluator import SACEvaluator

class SACService:
    def __init__(self):
        self._file_handler = SACFileHandler()
        self._crawler = SACCrawler()
        self._evaluator = SACEvaluator()

    async def upload_sac_files(self, workspace_id: str, file: Any, drivers_file: Any) -> Optional[str]:
        return await self._file_handler.upload_sac_files(workspace_id, file, drivers_file)

    async def evaluate_sac(self, workspace_id: str, stakeholders: Optional[List] = None) -> Dict[str, Any]:
        return await self._evaluator.evaluate_sac(workspace_id, stakeholders)

    async def evaluate_driver_solutions(self, workspace_id: str, stakeholders: Optional[List] = None, driver_index: int = 0, feedback: Optional[str] = None) -> Dict[str, Any]:
        return await self._evaluator.evaluate_driver_solutions(workspace_id, stakeholders, driver_index, feedback)

    def get_sac_document_path(self, workspace_id: str, doc_type: str = "pdf") -> Tuple[str, str]:
        return self._file_handler.get_sac_document_path(workspace_id, doc_type)

    def get_sac_drivers(self, workspace_id: str) -> List:
        return self._file_handler.get_sac_drivers(workspace_id)

    def get_crawl_start_url(self, workspace_id: str) -> Optional[str]:
        return self._file_handler.get_crawl_start_url(workspace_id)

    async def crawl_and_save_documentation(self, start_url: str, workspace_path: str, workspace_id: str):
        await self._crawler.crawl_and_save_documentation(start_url, workspace_path, workspace_id)

    async def chat(self, workspace_id: str, question: str) -> str:
        """Chat-Endpunkt mit RAG-Unterstützung"""
        return await self._evaluator.chat(workspace_id, question)

    async def identify_architecture_decisions(self, workspace_id: str) -> Dict[str, Any]:
        return await self._evaluator.identify_architecture_decisions(workspace_id)

    async def transform_business_goals(self, workspace_id: str, drivers: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Transformiert Business Goals in Functional/Quality Requirements."""
        return await self._evaluator.transform_business_goals(workspace_id, drivers)

# Singleton-Instanz für die Applikation bereitstellen
sac_service = SACService()