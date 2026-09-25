import ast
import os
from pathlib import Path

project = Path(".")

excluded_dirs = {
    "venv",
    ".venv",
    "__pycache__",
    ".git",
}

for root, dirs, files in os.walk(project):
    # Ausgeschlossene Verzeichnisse aus der Traversierung entfernen
    dirs[:] = [d for d in dirs if d not in excluded_dirs]

    for filename in files:
        if not filename.endswith(".py"):
            continue

        file = Path(root) / filename

        print(f"\n=== {file} ===")

        source = file.read_text(encoding="utf-8")
        tree = ast.parse(source)

        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef):
                print("Class:", node.name)

            elif isinstance(node, ast.FunctionDef):
                print("Function:", node.name)

            elif isinstance(node, ast.Import):
                for alias in node.names:
                    print("Import:", alias.name)

            elif isinstance(node, ast.ImportFrom):
                print("Import:", node.module)