from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import StreamingResponse
import traceback
import time
import asyncio

from models.repository_model import (
    CloneRepositoryRequest,
    CloneRepositoryResponse,
    RepositoryFilesRequest,
    RepositoryFilesResponse
)

from services.repository_service import RepositoryService
from services.rag_service import rag_service
from services.progress_service import progress_service


router = APIRouter(
    prefix="/api/repository",
    tags=["Repository"]
)

repository_service = RepositoryService()

@router.post("/clone", response_model=CloneRepositoryResponse)
async def clone_repository(request: CloneRepositoryRequest, background_tasks: BackgroundTasks):

    # 1. VALIDIERUNG
    if not request.url:
        raise HTTPException(status_code=400, detail={"error": "EMPTY_URL", "message": "Repository URL is required"})

    # 2. GIT CLONE
    try:
        print("===================================", flush=True)
        print("STEP 1: GIT CLONE STARTED", flush=True)
        print("===================================", flush=True)

        result = await repository_service.clone_repository(request.url)

        print("===================================", flush=True)
        print(f"STEP 1: GIT CLONE SUCCESS -> workspace_id={result.workspace_id}", flush=True)
        print("===================================", flush=True)

    except Exception as ex:
        raise HTTPException(status_code=500, detail={"error": "CLONE_FAILED", "message": str(ex)})

    # 3. RAG PREPARATION (In den Hintergrund verlagern)
    background_tasks.add_task(
        rag_service.prepare_repository, 
        workspace_id=result.workspace_id
    )

    print("===================================", flush=True)
    print("STEP 2: RAG TRAINING DELEGATED TO BACKGROUND", flush=True)
    print("===================================", flush=True)

    # 4. SOFORTIGE ANTWORT AN REACT
    return result


@router.get("/{workspace_id}")
async def get_progress_stream(workspace_id: str):
    """
    Liefert den aktuellen Verarbeitungsstatus live als Server-Sent Events (SSE) an React.
    """
    async def event_generator():
        # Wir abonnieren den Stream des progress_service für diesen spezifischen Workspace
        # Falls dein progress_service eine Queue-Struktur nutzt, lesen wir hier fortlaufend
        last_index = 0
        
        while True:
            # Falls dein progress_service eine Historie speichert (z.B. in einer Liste/Dict)
            # Passen wir das hier an eine standardisierte Abfrage an:
            history = getattr(progress_service, "history", {})
            workspace_logs = history.get(workspace_id, [])

            while last_index < len(workspace_logs):
                msg = workspace_logs[last_index]
                last_index += 1
                yield f"data: {msg}\n\n"
                
                # Wenn das finale Signal kommt, schließen wir den SSE-Kanal
                if "bereit" in msg.lower() or "erfolgreich" in msg.lower() or "fehlgeschlagen" in msg.lower():
                    return

            await asyncio.sleep(0.5)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.post("/files", response_model=RepositoryFilesResponse)
async def get_repository_files(request: RepositoryFilesRequest):
    try:
        return repository_service.get_workspace_files(request.workspace_id)
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail={
                "error": "WORKSPACE_NOT_FOUND",
                "message": "Workspace does not exist"
            }
        )
    except Exception as ex:
        print("===================================")
        print("GET FILES FAILED")
        print(str(ex))
        traceback.print_exc()
        print("===================================")

        raise HTTPException(
            status_code=500,
            detail={
                "error": "FILES_FETCH_FAILED",
                "message": str(ex)
            }
        )