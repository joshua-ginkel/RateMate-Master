import os
import traceback
from fastapi import APIRouter, Query, UploadFile, File, HTTPException, BackgroundTasks, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel
from typing import Optional, List

from services.rag_service import rag_service
from services.dic.dic_service import dic_service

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
    """Uploadet die Dokumentation"""
    try:
        filename = await dic_service.upload_documentation_files(workspace_id, file, drivers_file)
        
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




class DriverEvaluationRequest(BaseModel):
    stakeholders: Optional[List[StakeholderMode]] = None
    driver_index: int = 0
    feedback: Optional[str] = None


""" @router.post("/evaluate-driver-solutions/{workspace_id}")
async def evaluate_driver_solutions(
    workspace_id: str, 
    request: DriverEvaluationRequest = Body(...)
):
    ""Iterative Evaluation der Architekturtreiber nach Priorität.""
    print("\n" + "="*80)
    print(f"[WORKSPACE] evaluate_driver_solutions START")
    print(f"[WORKSPACE] workspace_id: {workspace_id}")
    print(f"[WORKSPACE] driver_index: {request.driver_index}")
    print(f"[WORKSPACE] feedback: {request.feedback}")
    print(f"[WORKSPACE] stakeholders: {request.stakeholders}")
    print("="*80)
    
    try:
        print(f"[WORKSPACE] Calling dic_service.evaluate_driver_solutions...")
        results = await dic_service.evaluate_driver_solutions(workspace_id, request.stakeholders, request.driver_index, request.feedback)
        print(f"[WORKSPACE] Results received: {len(results.get('driver_solutions', []))} solutions")
        print(f"[WORKSPACE] completed: {results.get('completed')}")
        print(f"[WORKSPACE] current_driver_index: {results.get('current_driver_index')}")
        print(f"[WORKSPACE] total_drivers: {results.get('total_drivers')}")
        print("="*80 + "\n")
        return results
    except Exception as e:
        print("\n" + "="*50 + " CRITICAL BACKEND ERROR " + "="*50)
        traceback.print_exc()
        print("="*124 + "\n")
        raise HTTPException(status_code=500, detail=f"Driver evaluation failed: {str(e)}") """


@router.get("/document/{workspace_id}")
@router.head("/document/{workspace_id}", include_in_schema=False)
def get_workspace_document(
    workspace_id: str, 
    request: Request, 
    doc_type: str = Query("pdf", alias="type")
): 
    """Liefert die hochgeladene System-Dokumentation (PDF oder HTML) für den Frontend-Viewer."""
    try:
        doc_path, media_type = dic_service.get_document_path(workspace_id, doc_type)
        file_name = os.path.basename(doc_path)
        
        # HEAD-Request Absicherung
        if request.method == "HEAD":
            return Response(
                content=None,
                headers={
                    "Content-Type": media_type,
                    "Content-Length": str(os.path.getsize(doc_path)),
                    "Content-Disposition": f'inline; filename="{file_name}"'
                }
            )
        
        # Inline-Anzeige für PDFs und HTML erzwingen
        return FileResponse(
            path=doc_path, 
            media_type=media_type, 
            headers={
                "Content-Disposition": f'inline; filename="{file_name}"'
            }
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))    

@router.get("/drivers/{workspace_id}")
def get_drivers(workspace_id: str):
    """Liest die hochgeladenen Treiber aus der uploads/ Datei."""
    try:
        drivers = dic_service.get_drivers(workspace_id)
        return JSONResponse(content=drivers)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fehler beim Laden der Treiber: {str(e)}")


class QualityAttributesToDriverTemplateRequest(BaseModel):
    workspace_id: str
    quality_requirements: list


@router.post("/transform-templates")
async def transform_quality_attributes_to_driver_template(request: QualityAttributesToDriverTemplateRequest):
    """
    Transformiert Quality Attributes ins Driver Template.
    """
    try:
        result = await dic_service.transform_quality_attributes_to_driver_template(
            workspace_id=request.workspace_id,
            quality_requirements=request.quality_requirements
        )
        return {
            "workspace_id": request.workspace_id,
            "transformed_drivers": result
        }
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))
