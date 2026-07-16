import os
import asyncio
from typing import Type

from crewai.tools import BaseTool
from pydantic import BaseModel, Field

from services.progress_service import progress_service


def publish_progress(message: str):
    try:
        loop = asyncio.get_running_loop()

        loop.create_task(
            progress_service.publish(message)
        )

    except RuntimeError:
        pass


# ==========================================
# 1. TOOL: Dateien auflisten
# ==========================================
class ListFilesInput(BaseModel):
    directory: str = Field(
        ...,
        description=(
            "Der absolute Pfad zum Repository-Ordner, "
            "der durchsucht werden soll."
        )
    )


class LocalListFilesTool(BaseTool):

    name: str = "local_list_files"

    description: str = (
        "Listet alle relevanten Quellcodedateien in einem "
        "lokalen Verzeichnis rekursiv auf. "
        "Nutze dieses Tool zuerst, um die Ordnerstruktur "
        "zu verstehen, bevor du Dateien liest."
    )

    args_schema: Type[BaseModel] = ListFilesInput

    max_files_to_return: int = 250

    def _run(
        self,
        directory: str
    ) -> str:
        
        publish_progress(
            "local_list_files started"
        )

        try:

            if not os.path.exists(directory):

                publish_progress(
                    "local_list_files failed: Directory not found"
                )

                return (
                    f"Fehler: Das Verzeichnis "
                    f"'{directory}' existiert nicht."
                )

            file_list = []

            ignore_dirs = {
                ".git",
                "node_modules",
                "__pycache__",
                "venv",
                ".venv",
                "dist",
                "build"
            }

            for root, dirs, files in os.walk(directory):

                dirs[:] = [
                    d for d in dirs
                    if d not in ignore_dirs
                ]

                for file in files:

                    full_path = os.path.join(
                        root,
                        file
                    )

                    rel_path = os.path.relpath(
                        full_path,
                        directory
                    )

                    file_list.append(rel_path)

                    if len(file_list) >= self.max_files_to_return:
                        break

                if len(file_list) >= self.max_files_to_return:
                    break
            
            publish_progress(
                f"local_list_files completed ({len(file_list)} files found)"
            )

            if not file_list:
                return (
                    f"Das Verzeichnis '{directory}' "
                    f"ist leer oder enthält keine "
                    f"lesbaren Dateien."
                )

            if len(file_list) >= self.max_files_to_return:
                return (
                    f"{chr(10).join(file_list)}\n"
                    f"... Ausgabe gekürzt nach {self.max_files_to_return} Dateien. "
                    f"Nutze gezielte Unterordner oder weitere Aufrufe für Details."
                )

            return "\n".join(file_list)

        except Exception as ex:

            publish_progress(
                f"local_list_files failed: {str(ex)}"
            )

            raise


# ==========================================
# 2. TOOL: Dateiinhalt lesen
# ==========================================
class ReadFileInput(BaseModel):
    file_path: str = Field(
        ...,
        description=(
            "Der exakte, absolute Pfad zur Datei, "
            "die gelesen werden soll."
        )
    )


class LocalReadFileTool(BaseTool):

    name: str = "local_read_file"

    description: str = (
        "Liest den vollständigen Textinhalt einer "
        "spezifischen lokalen Datei aus. "
        "Stelle sicher, dass der Pfad absolut ist "
        "und vorher via local_list_files gefunden wurde."
    )

    args_schema: Type[BaseModel] = ReadFileInput

    max_chars_to_return: int = 12000

    def _run(
        self,
        file_path: str
    ) -> str:

        filename = os.path.basename(file_path)

        publish_progress(
            f"local_read_file started: {filename}"
        )

        try:

            if not os.path.exists(file_path):

                publish_progress(
                    f"local_read_file failed: File not found: {filename}"
                )

                return (
                    f"Fehler: Die Datei "
                    f"'{file_path}' wurde nicht gefunden."
                )

            with open(
                file_path,
                "r",
                encoding="utf-8",
                errors="ignore"
            ) as f:

                content = f.read()

            if len(content) > self.max_chars_to_return:
                content = (
                    content[:self.max_chars_to_return]
                    + "\n\n... Ausgabe gekürzt wegen Größenlimit. "
                    + "Bitte gezielt weitere Dateien oder Abschnitte lesen."
                )

            publish_progress(
                f"local_read_file finished: {filename}"
            )

            return (
                f"--- INHALT DER DATEI "
                f"{filename} ---\n"
                f"{content}"
            )

        except Exception as ex:

            publish_progress(
                f"local_read_file failed: {str(ex)}"
            )

            raise