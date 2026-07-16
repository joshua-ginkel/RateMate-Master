import os
import traceback
from fastapi import APIRouter, Query, UploadFile, File, HTTPException, Body, BackgroundTasks, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel
from typing import Optional, List

from services.sac.service import sac_service
from services.rag_service import rag_service

WORKSPACES_DIR = "./workspaces"

router = APIRouter(
    prefix="/api/workspace",
    tags=["Workspace"]
)

class StakeholderMode(BaseModel):
    id: str
    mode: str


@router.post("/upload/{workspace_id}")
async def upload_workspace_files(
    background_tasks: BackgroundTasks,
    workspace_id: str, 
    file: Optional[UploadFile] = File(None),                    
    drivers_file: Optional[UploadFile] = File(None)     
):
    """Uploadet die Dokumentation und optional die iSAQB-Treiber."""
    try:
        filename = await sac_service.upload_sac_files(workspace_id, file, drivers_file)
        
        # RAG Indexierung als Background Task hinzufügen
        if file and file.filename:
            from pathlib import Path
            uploads_path = os.path.join(WORKSPACES_DIR, workspace_id, "uploads")
            doc_path = os.path.join(uploads_path, file.filename)
            print(f"[Workspace] Adding background task for: {doc_path}")
            background_tasks.add_task(rag_service.prepare_documentation, workspace_id, Path(doc_path))
        
        return {"status": "uploaded", "filename": filename}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"[Workspace] Upload failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Upload fehlgeschlagen: {str(e)}")


@router.post("/evaluate/{workspace_id}")
async def evaluate_workspace(workspace_id: str, stakeholders: Optional[List[StakeholderMode]] = Body(None)):
    """Evaluierung der Dokumentation durch die Agenten (DIC-konform)."""
    try:
        results = await sac_service.evaluate_sac(workspace_id, stakeholders)
        return results
    except FileNotFoundError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"[Workspace] Evaluation failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Evaluation fehlgeschlagen: {str(e)}")


@router.post("/evaluate-driver-solutions/{workspace_id}")
async def evaluate_driver_solutions(
    workspace_id: str, 
    stakeholders: Optional[List[StakeholderMode]] = Body(None), 
    driver_index: int = 0
):
    """Iterative Evaluation der Architekturtreiber nach Priorität."""
    try:
        results = await sac_service.evaluate_driver_solutions(workspace_id, stakeholders, driver_index)
        return results
    except Exception as e:
        print("\n" + "="*50 + " CRITICAL BACKEND ERROR " + "="*50)
        traceback.print_exc()
        print("="*124 + "\n")


@router.get("/document/{workspace_id}")
@router.head("/document/{workspace_id}", include_in_schema=False)
def get_workspace_document(workspace_id: str, request: Request = None, doc_type: str = "pdf"): # type: ignore
    """Liefert die hochgeladene System-Dokumentation (PDF oder HTML) für den Frontend-Viewer."""
    try:
        doc_path, media_type = sac_service.get_sac_document_path(workspace_id, doc_type)
        
        # Bei HEAD-Anfragen nur Header senden, keine Datei
        if request and request.method == "HEAD":
            from fastapi.responses import Response
            return Response(
                content=None,
                headers={
                    "Content-Type": media_type,
                    "Content-Length": str(os.path.getsize(doc_path)),
                    "Content-Disposition": f"inline; filename={os.path.basename(doc_path)}"
                }
            )
        
        return FileResponse(
            doc_path, 
            media_type=media_type, 
            content_disposition_type="inline"
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/drivers/{workspace_id}")
def get_workspace_drivers(workspace_id: str):
    """Liest die iSAQB-Treiber aus und gibt sie im strukturierten Format zurück."""
    try:
        drivers = sac_service.get_sac_drivers(workspace_id)
        return JSONResponse(content=drivers)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fehler beim Laden der Treiber: {str(e)}")
    

@router.get("/fetch-multi-page/{workspace_id}")
async def fetch_multi_page_workspace(
    workspace_id: str, 
    url: str = Query(..., description="Die Start-URL der Multi-Page-Dokumentation")
):
    workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
    if not os.path.exists(workspace_path):
        os.makedirs(workspace_path, exist_ok=True)
        
    try:
        await sac_service.crawl_and_save_documentation(url, workspace_path, workspace_id)
        return {"status": "success", "message": "Gesamte Dokumentation erfolgreich gespiegelt."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ChatRequest(BaseModel):
    question: str


@router.post("/chat/{workspace_id}")
async def chat(workspace_id: str, request: ChatRequest):
    """Chat-Endpunkt mit RAG-Unterstützung für Code- und Dokumentationssuche."""
    try:
        answer = await sac_service.chat(workspace_id, request.question)
        return {"answer": answer}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat-Fehler: {str(e)}")