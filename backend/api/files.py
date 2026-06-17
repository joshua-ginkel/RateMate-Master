from fastapi import APIRouter, UploadFile, File, Form, HTTPException
import os
import shutil

router = APIRouter(
    prefix="/api/files",
    tags=["Files"]
)


@router.post("/upload")
async def upload_files(
    workspace_id: str = Form(...),
    files: list[UploadFile] = File(...)
):
    workspace_path = os.path.join("workspaces", workspace_id)
    uploads_path = os.path.join(workspace_path, "uploads")

    if not os.path.exists(workspace_path):
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    os.makedirs(uploads_path, exist_ok=True)

    saved_files = []

    for file in files:
        if not file.filename:
            raise HTTPException(
                status_code=400,
                detail="File has no filename"
            )
        file_path = os.path.join(uploads_path, file.filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        saved_files.append(file.filename)

    return {
        "workspace_id": workspace_id,
        "uploaded_files": saved_files
    }