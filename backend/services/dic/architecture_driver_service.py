import json
import os

# Importiere unseren neuen zentralen Manager
from crew import ArchitectureDriverSchema
from services.progress_service import progress_service


class ArchitectureDriverService:
    
    def persist_transformed_drivers(self, workspace_id, drivers):
        # 1. Extrahiere die eigentliche Liste, falls ein Dict oder Pydantic-Objekt übergeben wurde
        if isinstance(drivers, dict):
            drivers_list = drivers.get("drivers", [])
        elif hasattr(drivers, "drivers"):
            drivers_list = drivers.drivers
        elif isinstance(drivers, list):
            drivers_list = drivers
        else:
            drivers_list = []

        # 2. Validieren und Normalisieren
        normalized_drivers = []
        for driver in drivers_list:
            if isinstance(driver, ArchitectureDriverSchema):
                normalized_drivers.append(driver.model_dump())
            elif isinstance(driver, dict):
                normalized_drivers.append(ArchitectureDriverSchema.model_validate(driver).model_dump())
                
        workspace_dir = os.path.join("workspaces", workspace_id)
        os.makedirs(workspace_dir, exist_ok=True)

        drivers_path = os.path.join(workspace_dir, "transformed_drivers.json")
        with open(drivers_path, "w", encoding="utf-8") as file_handle:
            json.dump({"drivers": normalized_drivers}, file_handle, ensure_ascii=False, indent=2)

        return normalized_drivers

    def get_drivers(self, workspace_id: str) -> list:
        """
        Liest die transformierten Driver aus der JSON-Datei.
        """
        drivers_path = os.path.join("workspaces", workspace_id, "drivers.json")
        if not os.path.exists(drivers_path):
            raise FileNotFoundError(f"Keine transformierten Driver gefunden für Workspace {workspace_id}")
        
        with open(drivers_path, "r", encoding="utf-8") as file_handle:
            data = json.load(file_handle)
        
        return data.get("drivers", [])
    
    
    def get_transformed_drivers(self, workspace_id: str) -> list:
        """
        Liest die transformierten Driver aus der JSON-Datei.
        """
        drivers_path = os.path.join("workspaces", workspace_id, "transformed_drivers.json")
        if not os.path.exists(drivers_path):
            raise FileNotFoundError(f"Keine transformierten Driver gefunden für Workspace {workspace_id}")
        
        with open(drivers_path, "r", encoding="utf-8") as file_handle:
            data = json.load(file_handle)
        
        return data.get("drivers", [])