import json
import sys
import traceback
from pathlib import Path
from typing import List, Tuple

from services.crew_service import CrewService
from services.progress_service import progress_service
from services.dic.architecture_driver_service import ArchitectureDriverService

class DICService:
    def __init__(self):
        self.crew_service = CrewService()
        self.driver_service = ArchitectureDriverService()

    async def _log(self, msg: str):
        """Hilfsmethode für das Logging via Progress-Service."""
        await progress_service.publish(msg)

    async def upload_documentation_files(
        self, 
        workspace_id: str, 
        file,  # UploadFile
        drivers_file  # UploadFile
    ) -> str:
        """
        Uploadet die Dokumentation und optional die Treiberdateien.
        Gibt den Dateinamen der hochgeladenen Dokumentation zurück.
        """
        uploads_dir = Path("workspaces") / workspace_id / "uploads"
        uploads_dir.mkdir(parents=True, exist_ok=True)
        
        filename = None
        
        # Dokumentation hochladen
        if file and file.filename:
            file_path = uploads_dir / file.filename
            content = await file.read()
            with open(file_path, "wb") as f:
                f.write(content)
            filename = file.filename
            await self._log(f"Dokumentation hochgeladen: {file.filename}")
        
        # Treiberdatei hochladen
        if drivers_file and drivers_file.filename:
            drivers_path = uploads_dir / drivers_file.filename
            content = await drivers_file.read()
            with open(drivers_path, "wb") as f:
                f.write(content)

            # Persistiere die hochgeladenen Treiber in einer stabilen Datei.
            try:
                parsed = json.loads(content.decode("utf-8"))
                normalized_drivers = parsed.get("drivers", []) if isinstance(parsed, dict) else parsed
                drivers_json_path = Path("workspaces") / workspace_id / "drivers.json"
                with open(drivers_json_path, "w", encoding="utf-8") as f:
                    json.dump({"drivers": normalized_drivers}, f, ensure_ascii=False, indent=2)
            except Exception as ex:
                raise ValueError(f"Treiberdatei ist kein gueltiges JSON: {ex}")

            await self._log(f"Treiberdatei hochgeladen: {drivers_file.filename}")
        
        return filename or ""

    def get_drivers(self, workspace_id: str) -> List:
        """Liest die hochgeladenen Treiber aus workspaces/<id>/drivers.json."""
        drivers_path = Path("workspaces") / workspace_id / "drivers.json"
        if not drivers_path.exists():
            # Rueckwaertskompatibilitaet fuer bereits hochgeladene Workspaces.
            uploads_dir = Path("workspaces") / workspace_id / "uploads"
            for candidate in uploads_dir.glob("*.json"):
                with open(candidate, "r", encoding="utf-8") as f:
                    legacy_data = json.load(f)
                legacy_drivers = legacy_data.get("drivers", []) if isinstance(legacy_data, dict) else legacy_data
                with open(drivers_path, "w", encoding="utf-8") as f:
                    json.dump({"drivers": legacy_drivers}, f, ensure_ascii=False, indent=2)
                break

        if not drivers_path.exists():
            raise FileNotFoundError(f"Keine Treiberdatei gefunden fuer Workspace {workspace_id}")

        with open(drivers_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        if isinstance(data, dict):
            return data.get("drivers", [])
        if isinstance(data, list):
            return data
        return []

    def get_document_path(self, workspace_id: str, doc_type: str = "pdf") -> Tuple[str, str]:
        """
        Gibt den Pfad zur hochgeladenen Dokumentation zurück.
        Gibt ein Tuple zurück: (Pfad, Media-Type)
        """
        uploads_dir = Path("workspaces") / workspace_id / "uploads"
        
        # Suche nach PDF oder HTML Datei
        for ext in [doc_type, "pdf", "html"]:
            for file_path in uploads_dir.glob(f"*.{ext}"):
                media_type = "application/pdf" if ext == "pdf" else "text/html"
                return str(file_path), media_type
        
        raise FileNotFoundError(f"Keine Dokumentation gefunden für Workspace {workspace_id}")

    async def transform_business_goals(self, workspace_id: str, drivers: list) -> list:
        await self._log("Business Goals Transformation: POST-request received")
        print(f"[DIC] Transform business goals for workspace {workspace_id} | drivers={len(drivers)}")

        try:
            # Führe die transform_business_goals_task aus
            result = await self.crew_service.transform_business_goals(
                workspace_id=workspace_id,
                drivers=drivers
            )
            
            await self._log(f"Business Goals Transformation: {len(result)} transformed drivers")
            print(f"[DIC] Transformed {len(result)} business goals")
            
            # Speichere die transformierten Driver direkt
            self.driver_service.persist_transformed_drivers(
                workspace_id=workspace_id,
                drivers=result
            )
            await self._log("Business Goals Transformation: Transformed drivers persisted successfully")
            
            return result
            
        except Exception as ex:
            await self._log(f"ERROR: Business Goals Transformation failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex

    async def transform_quality_attributes_to_driver_template(self, workspace_id: str, quality_requirements: list) -> list:
        await self._log("Quality Attributes to Driver Template Transformation: POST-request received")
        print(f"[DIC] Transform quality attributes to driver template for workspace {workspace_id} | requirements={len(quality_requirements)}")

        try:
            # Führe die transform_quality_attributes_to_driver_template_task aus
            result = await self.crew_service.transform_quality_attributes_to_driver_template(
                workspace_id=workspace_id,
                quality_requirements=quality_requirements
            )
            
            await self._log(f"Quality Attributes to Driver Template: {len(result)} transformed templates")
            print(f"[DIC] Transformed {len(result)} quality attributes to driver templates")
            
            # Speichere die transformierten Driver direkt
            self.driver_service.persist_transformed_drivers(
                workspace_id=workspace_id,
                drivers=result
            )
            await self._log("Quality Attributes to Driver Template: Transformed drivers persisted successfully")
            
            return result
            
        except Exception as ex:
            await self._log(f"ERROR: Quality Attributes to Driver Template Transformation failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex

    async def run_quality_check(self, workspace_id: str, quality_attributes: list, driver_templates: list | None = None) -> dict:
        await self._log("Quality Check: POST-request received")
        print(f"[DIC] Run quality check for workspace_id={workspace_id}, attributes={len(quality_attributes)}")
        if driver_templates:
            print(f"[DIC] Driver templates: {len(driver_templates)} templates received")

        try:
            # Execute the quality_check_crew
            result = await self.crew_service.run_quality_check(
                workspace_id=workspace_id,
                requirements_list=quality_attributes,
                driver_templates=driver_templates
            )
            
            await self._log(f"Quality Check: Completed")
            print(f"[DIC] Quality check completed")
            
            # Ensure the result has the correct structure
            if not isinstance(result, dict):
                result = {
                    "driverIntegrity": [],
                    "averageSeverity": 0.0,
                    "averageBalance": 0.0,
                    "integrityRating": "N/A"
                }
            
            # Speichere die Quality Check Ergebnisse
            self._persist_quality_check_results(workspace_id, result)
            
            return result
            
        except Exception as ex:
            await self._log(f"ERROR: Quality Check failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex
    
    def _persist_quality_check_results(self, workspace_id: str, results: dict):
        """Speichert die Quality Check Ergebnisse in einer JSON-Datei."""
        import os
        workspace_dir = os.path.join("workspaces", workspace_id)
        os.makedirs(workspace_dir, exist_ok=True)
        
        results_path = os.path.join(workspace_dir, "quality_check_results.json")
        with open(results_path, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)

    async def matrix_sort(self, workspace_id: str, drivers: list) -> list:
        await self._log("Matrix Sort: POST-request received")
        print(f"[DIC] Run matrix sort for workspace {workspace_id} | drivers={len(drivers)}")

        try:
            # Execute the matrix_sort_task
            result = await self.crew_service.matrix_sort(
                workspace_id=workspace_id,
                drivers=drivers
            )
            
            await self._log(f"Matrix Sort: Completed")
            print(f"[DIC] Matrix sort completed")
            
            # Speichere die Matrix Sort Ergebnisse
            self.driver_service.persist_transformed_drivers(
                workspace_id=workspace_id,
                drivers=result
            )
            
            return result
            
        except Exception as ex:
            await self._log(f"ERROR: Matrix Sort failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex


# Instanziierung des DIC-Services
dic_service = DICService()