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

        # Prüfe zuerst das uploads/-Verzeichnis, danach das Hauptverzeichnis des Workspaces
        candidate_dirs = [
            os.path.join(workspace_path, "uploads"),
            workspace_path
        ]

        requested_type = doc_type.lower()
        
        # Erlaubte Dateiendungen definieren (.pkl usw. werden ignoriert!)
        allowed_extensions = {
            "pdf": [".pdf"],
            "html": [".html", ".htm"]
        }

        for target_dir in candidate_dirs:
            if not os.path.exists(target_dir):
                continue

            files = [
                f for f in os.listdir(target_dir)
                if os.path.isfile(os.path.join(target_dir, f))
            ]

            # 1. Versuche die gewünschte Dateiendung zu finden
            exts = allowed_extensions.get(requested_type, [".pdf"])
            matching_files = [f for f in files if any(f.lower().endswith(ext) for ext in exts)]

            if matching_files:
                doc_path = os.path.join(target_dir, matching_files[0])
                media_type = "text/html" if requested_type == "html" else "application/pdf"
                return doc_path, media_type

            # 2. Sicherer Fallback: Wenn 'pdf' gewünscht war, aber nur 'html' existiert (oder umgekehrt)
            fallback_files = [f for f in files if f.lower().endswith((".pdf", ".html", ".htm"))]
            if fallback_files:
                chosen_file = fallback_files[0]
                doc_path = os.path.join(target_dir, chosen_file)
                media_type = "text/html" if chosen_file.lower().endswith((".html", ".htm")) else "application/pdf"
                return doc_path, media_type

        raise FileNotFoundError("Keine gültige PDF- oder HTML-Dokumentation im Workspace gefunden.")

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

    def get_crawl_start_url(self, workspace_id: str) -> Optional[str]:
        """Liest die Start-URL aus dem Crawl-Vorgang."""
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        if not os.path.exists(workspace_path):
            return None
        
        start_url_file = os.path.join(workspace_path, "crawl_start_url.txt")
        if os.path.exists(start_url_file):
            with open(start_url_file, "r", encoding="utf-8") as f:
                return f.read().strip()
        return None