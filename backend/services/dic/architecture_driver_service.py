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
        Liest die ursprünglichen Driver aus der JSON-Datei.
        Versucht zuerst drivers.json, dann architecture_drivers.json.
        """
        # Versuche zuerst drivers.json
        drivers_path = os.path.join("workspaces", workspace_id, "drivers.json")
        if not os.path.exists(drivers_path):
            # Fallback: architecture_drivers.json
            drivers_path = os.path.join("workspaces", workspace_id, "architecture_drivers.json")
        
        if not os.path.exists(drivers_path):
            raise FileNotFoundError(f"Keine Driver-Datei gefunden für Workspace {workspace_id}")
        
        with open(drivers_path, "r", encoding="utf-8") as file_handle:
            data = json.load(file_handle)
        
        # Wenn data eine Liste ist, return direkt, sonst drivers property
        if isinstance(data, list):
            return data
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
    
    def get_transformed_drivers_with_full_data(self, workspace_id: str) -> list:
        """
        Liest die transformierten Driver und kombiniert sie mit den vollständigen Daten
        aus der ursprünglichen drivers.json/architecture_drivers.json, um alle Felder (wie description) zu erhalten.
        """
        # Lade die transformierten Driver (mit column) - falls vorhanden
        try:
            transformed_drivers = self.get_transformed_drivers(workspace_id)
        except FileNotFoundError:
            # Wenn keine transformierten Driver existieren, verwende die originalen Driver
            return self.get_drivers(workspace_id)
        
        # Lade die ursprünglichen Driver (mit allen Feldern)
        try:
            original_drivers = self.get_drivers(workspace_id)
        except FileNotFoundError:
            # Wenn keine originalen Driver existieren, return nur transformierte
            return transformed_drivers
        
        # Kombiniere die Driver basierend auf ihrer Position (Index)
        # Da die transformed Drivers von den originalen abgeleitet wurden,
        # sollten sie in der gleichen Reihenfolge sein
        combined_drivers = []
        for i, transformed in enumerate(transformed_drivers):
            # Wenn es einen originalen Driver an dieser Position gibt, kombiniere die Daten
            if i < len(original_drivers):
                original = original_drivers[i]
                # Kombiniere Daten: transformierte Daten überschreiben original Daten
                combined = {**original, **transformed}
                combined_drivers.append(combined)
            else:
                # Kein originaler Driver mehr, verwende nur transformierte
                combined_drivers.append(transformed)
        
        # Wenn keine Kombination möglich war, return transformierte Driver
        if not combined_drivers:
            return transformed_drivers
        
        return combined_drivers