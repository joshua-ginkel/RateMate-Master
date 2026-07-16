import os
import json
from pathlib import Path
from typing import Optional, Tuple, List
from models.driver_model import ArchitectureDriverSchema
from services.rag_service import rag_service
from services.progress_service import progress_service

WORKSPACES_DIR = "./workspaces"

class SACFileHandler:
    async def upload_sac_files(self, workspace_id: str, file, drivers_file) -> Optional[str]:
        print(f"[SAC] Upload received for workspace {workspace_id}")

        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        if not os.path.exists(workspace_path):
            os.makedirs(workspace_path, exist_ok=True)
            
        if not file and not drivers_file:
            raise ValueError("Weder Dokumentation noch Treiber wurden hochgeladen.")

        # 1. Haupt-Dokumentation schreiben (in uploads/ Verzeichnis)
        doc_save_path = None
        if file and file.filename:
            uploads_path = os.path.join(workspace_path, "uploads")
            os.makedirs(uploads_path, exist_ok=True)
            doc_save_path = os.path.join(uploads_path, file.filename)
            with open(doc_save_path, "wb") as f:
                f.write(await file.read())

        # 2. DIC-JSON schreiben
        if drivers_file and drivers_file.filename:
            drivers_save_path = os.path.join(workspace_path, "architecture_drivers.json")
            with open(drivers_save_path, "wb") as f_drivers:
                f_drivers.write(await drivers_file.read())
            print(f"[SAC] architecture_drivers.json written")
                
        return file.filename if file and file.filename else None

    def get_sac_document_path(self, workspace_id: str, doc_type: str = "pdf") -> Tuple[str, str]:
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        if not os.path.exists(workspace_path):
            raise FileNotFoundError("Workspace nicht gefunden.")

        # Suche in uploads/ Verzeichnis
        uploads_path = os.path.join(workspace_path, "uploads")
        if os.path.exists(uploads_path):
            all_files = os.listdir(uploads_path)
            doc_files = [
                f for f in all_files 
                if os.path.isfile(os.path.join(uploads_path, f))
            ]
            
            # Filtern nach Dateityp
            if doc_type.lower() == "html":
                html_files = [f for f in doc_files if f.lower().endswith(".html")]
                if html_files:
                    doc_path = os.path.join(uploads_path, html_files[0])
                    return doc_path, "text/html"
            else:  # Standard: PDF
                pdf_files = [f for f in doc_files if f.lower().endswith(".pdf")]
                if pdf_files:
                    doc_path = os.path.join(uploads_path, pdf_files[0])
                    return doc_path, "application/pdf"
            
            # Fallback: Erste verfügbare Datei
            if doc_files:
                doc_path = os.path.join(uploads_path, doc_files[0])
                media_type = "application/pdf" if doc_files[0].lower().endswith(".pdf") else "text/html" if doc_files[0].lower().endswith(".html") else "application/octet-stream"
                return doc_path, media_type

        # Fallback: Suche im Workspace-Verzeichnis (für Kompatibilität)
        all_files = os.listdir(workspace_path)
        doc_files = [
            f for f in all_files 
            if os.path.isfile(os.path.join(workspace_path, f)) and f != "architecture_drivers.json"
        ]

        if not doc_files:
            raise FileNotFoundError("Noch keine Dokumentation hinterlegt.")

        doc_path = os.path.join(workspace_path, doc_files[0])
        media_type = "application/pdf" if doc_files[0].lower().endswith(".pdf") else "application/octet-stream"
        return doc_path, media_type

    def get_sac_drivers(self, workspace_id: str) -> List:
        drivers_json_path = os.path.join(WORKSPACES_DIR, workspace_id, "architecture_drivers.json")
        
        if not os.path.exists(drivers_json_path):
            return []

        with open(drivers_json_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        def normalize_driver(driver: dict):
            return ArchitectureDriverSchema.model_validate(driver).model_dump()
        
        if isinstance(data, dict) and "drivers" in data:
            return [normalize_driver(driver) for driver in data["drivers"]]
            
        if isinstance(data, list):
            return [normalize_driver(driver) for driver in data]

        return []