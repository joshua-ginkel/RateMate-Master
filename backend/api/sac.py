import os
import traceback
from fastapi import APIRouter, Query, UploadFile, File, HTTPException, Body, BackgroundTasks
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import Optional, List, Dict, Any

from services.sac.service import sac_service
from services.rag_service import rag_service
from pathlib import Path

WORKSPACES_DIR = "./workspaces"

router = APIRouter(
    prefix="/api/sac",
    tags=["SAC"]
)

class StakeholderMode(BaseModel):
    id: str
    mode: str


@router.post("/upload/{workspace_id}")
async def upload_sac_files(
    background_tasks: BackgroundTasks,
    workspace_id: str, 
    file: Optional[UploadFile] = File(None),                    
    drivers_file: Optional[UploadFile] = File(None)     
):
    """Schritt 1: Lädt die Doku und optional die iSAQB-Treiber hoch."""
    try:
        filename = await sac_service.upload_sac_files(workspace_id, file, drivers_file)
        
        # RAG Indexierung als Background Task hinzufügen
        if file and file.filename:
            uploads_path = os.path.join(WORKSPACES_DIR, workspace_id, "uploads")
            doc_path = os.path.join(uploads_path, file.filename)
            print(f"[SAC] Adding background task for: {doc_path}")
            background_tasks.add_task(rag_service.prepare_documentation, workspace_id, Path(doc_path))
        
        return {"status": "uploaded", "filename": filename}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"[SAC] Upload failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Upload fehlgeschlagen: {str(e)}")


@router.post("/evaluate/{workspace_id}")
async def evaluate_sac(workspace_id: str, stakeholders: Optional[List[StakeholderMode]] = Body(None)):
    """Schritt 2: Jeden Stakeholder einzeln simulieren (DIC-konform)."""
    try:
        results = await sac_service.evaluate_sac(workspace_id, stakeholders)
        return results
    except FileNotFoundError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"[SAC] Evaluation failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Evaluation fehlgeschlagen: {str(e)}")


class DriverEvaluationRequest(BaseModel):
    stakeholders: Optional[List[StakeholderMode]] = None
    driver_index: int = 0
    feedback: Optional[str] = None


@router.post("/evaluate-driver-solutions/{workspace_id}")
async def evaluate_driver_solutions(
    workspace_id: str, 
    request: DriverEvaluationRequest = Body(...)
):
    """Schritt 3-6: Iterative Evaluation der Architekturtreiber nach Priorität."""
    try:
        results = await sac_service.evaluate_driver_solutions(
            workspace_id, 
            request.stakeholders, 
            request.driver_index,
            request.feedback
        )
        return results
    except Exception as e:
        print("\n" + "="*50 + " CRITICAL BACKEND ERROR " + "="*50)
        traceback.print_exc()
        print("="*124 + "\n")
    #except FileNotFoundError as e:
    #    raise HTTPException(status_code=400, detail=str(e))
    #except ValueError as e:
    #    raise HTTPException(status_code=500, detail=str(e))
    #except Exception as e:
    #    raise HTTPException(status_code=500, detail=f"Fehler während der Treiber-Evaluierung: {str(e)}")


@router.get("/drivers/{workspace_id}")
def get_sac_drivers(workspace_id: str):
    """Liest die iSAQB-Treiber aus und gibt sie im strukturierten Format zurück."""
    try:
        drivers = sac_service.get_sac_drivers(workspace_id)
        return JSONResponse(content=drivers)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fehler beim Laden der Treiber: {str(e)}")
    
@router.post("/identify-architecture-decisions/{workspace_id}")
async def identify_architecture_decisions(workspace_id: str):
    """Schritt 0: Identifiziert Architektur-Entscheidungen im System."""
    try:
        results = await sac_service.identify_architecture_decisions(workspace_id)
        return results
    except Exception as e:
        print("\n" + "="*50 + " CRITICAL BACKEND ERROR " + "="*50)
        traceback.print_exc()
        print("="*124 + "\n")
        raise HTTPException(status_code=500, detail=f"Fehler bei der Identifizierung von Architektur-Entscheidungen: {str(e)}")
    

@router.get("/fetch-multi-page/{workspace_id}")
async def fetch_multi_page_sac(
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


class IdentifyArchitectureDecisionsResponse(BaseModel):
    decisions: List[Dict[str, Any]]
    total_decisions: int


class BusinessGoalsTransformRequest(BaseModel):
    drivers: List[Dict[str, Any]]


@router.post("/transform-business-goals/{workspace_id}")
async def transform_business_goals(workspace_id: str, request: BusinessGoalsTransformRequest = Body(...)):
    """Transformiert Business Goals in Functional/Quality Requirements."""
    try:
        results = await sac_service.transform_business_goals(workspace_id, request.drivers)
        return results
    except Exception as e:
        print("\n" + "="*50 + " CRITICAL BACKEND ERROR " + "="*50)
        traceback.print_exc()
        print("="*124 + "\n")
        raise HTTPException(status_code=500, detail=f"Fehler bei der Business Goals Transformation: {str(e)}")
