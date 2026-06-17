""" from pathlib import Path


class FileInventoryService:

    def build_file_inventory(self, repo_path: str):

        repo = Path(repo_path)

        if not repo.exists():
            raise FileNotFoundError(repo_path)

        files = []

        for f in repo.rglob("*"):
            if f.is_file():
                files.append(str(f))

        return files """