import os
import uuid
import shutil
import asyncio
import subprocess
import time

from services.progress_service import progress_service
from models.repository_model import (
    CloneRepositoryResponse,
    RepositoryFilesResponse
)


class RepositoryService:

    def __init__(self):

        self.workspace_root = "workspaces"

        os.makedirs(
            self.workspace_root,
            exist_ok=True
        )

    async def clone_repository(
        self,
        repository_url: str
    ) -> CloneRepositoryResponse:
        
        async def log(msg: str):
            await progress_service.publish(msg)

        if not repository_url.startswith(
            ("http://", "https://", "git@")
        ):
            raise ValueError(
                "Invalid Git repository URL."
            )

        workspace_id = str(uuid.uuid4())

        workspace_path = os.path.join(
            self.workspace_root,
            workspace_id
        )

        repository_path = os.path.join(
            workspace_path,
            "repository"
        )

        uploads_path = os.path.join(
            workspace_path,
            "uploads"
        )

        if os.path.exists(repository_path):
            shutil.rmtree(repository_path)

        os.makedirs(
            workspace_path,
            exist_ok=True
        )

        os.makedirs(
            uploads_path,
            exist_ok=True
        )

        await log("Starting repository cloning...")
        print("===================================")
        print("GIT CLONE EXECUTION STARTED")
        print(f"repository={repository_url}")
        print("===================================")

        start_time = time.perf_counter()

        process = await asyncio.create_subprocess_exec(
            "git",
            "clone",
            "--depth",
            "1",
            repository_url,
            repository_path,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )

        stdout, stderr = await process.communicate()

        duration = (
            time.perf_counter()
            - start_time
        )

        await log("Repository cloning completed")
        print("===================================")
        print(
            f"GIT CLONE FINISHED "
            f"({duration:.2f}s)"
        )
        print("===================================")

        if stdout:
            print(stdout.decode())

        if stderr:
            print(stderr.decode())

        if process.returncode != 0:

            shutil.rmtree(
                workspace_path,
                ignore_errors=True
            )

            raise Exception(
                stderr.decode()
            )

        repo_size = 0

        for root, _, files in os.walk(
            repository_path
        ):
            for file in files:
                try:
                    repo_size += os.path.getsize(
                        os.path.join(
                            root,
                            file
                        )
                    )
                except OSError:
                    pass
                    
        await log("Calculating repository size...")
        print("===================================")
        print(
            f"Repository Size: "
            f"{repo_size / 1024 / 1024:.2f} MB"
        )
        print("===================================")
        await log(f"Repository size calculated: {repo_size / 1024 / 1024:.2f} MB")
        return CloneRepositoryResponse(
            workspace_id=workspace_id,
            repo_path=repository_path
        )

    def get_workspace_files(
        self,
        workspace_id: str
    ) -> RepositoryFilesResponse:
        
        workspace_path = os.path.join(
            self.workspace_root,
            workspace_id
        )

        repository_path = os.path.join(
            workspace_path,
            "repository"
        )

        uploads_path = os.path.join(
            workspace_path,
            "uploads"
        )

        if not os.path.exists(
            workspace_path
        ):
            raise FileNotFoundError(
                f"Workspace '{workspace_id}' not found."
            )

        repository_files = []

        if os.path.exists(
            repository_path
        ):

            for root, _, files in os.walk(
                repository_path
            ):
                for file in files:

                    absolute_path = os.path.join(
                        root,
                        file
                    )

                    relative_path = os.path.relpath(
                        absolute_path,
                        repository_path
                    )

                    repository_files.append(
                        relative_path
                    )

        uploaded_files = []

        if os.path.exists(
            uploads_path
        ):

            for root, _, files in os.walk(
                uploads_path
            ):
                for file in files:

                    absolute_path = os.path.join(
                        root,
                        file
                    )

                    relative_path = os.path.relpath(
                        absolute_path,
                        uploads_path
                    )

                    uploaded_files.append(
                        relative_path
                    )

        repository_files.sort()
        uploaded_files.sort()

        return RepositoryFilesResponse(
            repository_files=repository_files,
            uploaded_files=uploaded_files
        )