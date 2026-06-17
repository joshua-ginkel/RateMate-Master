import os
from typing import Type
from crewai.tools import BaseTool
from pydantic import BaseModel, Field

# ==========================================
# 1. TOOL: Dateien auflisten
# ==========================================
class ListFilesInput(BaseModel):
    directory: str = Field(..., description="Der absolute Pfad zum Repository-Ordner, der durchsucht werden soll.")

class LocalListFilesTool(BaseTool):
    name: str = "local_list_files"
    description: str = (
        "Listet alle relevanten Quellcodedateien in einem lokalen Verzeichnis rekursiv auf. "
        "Nutze dieses Tool zuerst, um die Ordnerstruktur zu verstehen, bevor du Dateien liest."
    )
    args_schema: Type[BaseModel] = ListFilesInput

    def _run(self, directory: str) -> str:
        if not os.path.exists(directory):
            return f"Fehler: Das Verzeichnis '{directory}' existiert nicht."
        
        file_list = []
        # Wichtig: Diese Ordner ignorieren, um das LLM nicht zu überlasten
        ignore_dirs = {'.git', 'node_modules', '__pycache__', 'venv', '.venv', 'dist', 'build'}
        
        for root, dirs, files in os.walk(directory):
            # Ignorierte Ordner direkt überspringen
            dirs[:] = [d for d in dirs if d not in ignore_dirs]
            
            for file in files:
                full_path = os.path.join(root, file)
                # Schön lesbarer, relativer Pfad ab dem Repository-Root
                rel_path = os.path.relpath(full_path, directory)
                file_list.append(rel_path)
        
        if not file_list:
            return f"Das Verzeichnis '{directory}' ist leer oder enthält keine lesbaren Dateien."
            
        return "\n".join(file_list)


# ==========================================
# 2. TOOL: Dateiinhalt lesen
# ==========================================
class ReadFileInput(BaseModel):
    file_path: str = Field(..., description="Der exakte, absolute Pfad zur Datei, die gelesen werden soll.")

class LocalReadFileTool(BaseTool):
    name: str = "local_read_file"
    description: str = (
        "Liest den vollständigen Textinhalt einer spezifischen lokalen Datei aus. "
        "Stelle sicher, dass der Pfad absolut ist und vorher via local_list_files gefunden wurde."
    )
    args_schema: Type[BaseModel] = ReadFileInput

    def _run(self, file_path: str) -> str:
        if not os.path.exists(file_path):
            return f"Fehler: Die Datei '{file_path}' wurde nicht gefunden."
        
        try:
            # errors='ignore' fängt binäre Daten ab, falls sich eine Bilddatei o.ä. einschleicht
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()
            return f"--- INHALT DER DATEI {os.path.basename(file_path)} ---\n{content}"
        except Exception as e:
            return f"Fehler beim Lesen der Datei '{file_path}': {str(e)}"