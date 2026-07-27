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


class DriverEvaluationRequest(BaseModel):
    stakeholders: Optional[List[StakeholderMode]] = None
    driver_index: int = 0
    feedback: Optional[str] = None


@router.post("/evaluate-driver-solutions/{workspace_id}")
async def evaluate_driver_solutions(
    workspace_id: str, 
    request: DriverEvaluationRequest = Body(...)
):
    """Iterative Evaluation der Architekturtreiber nach Priorität."""
    print("\n" + "="*80)
    print(f"[WORKSPACE] evaluate_driver_solutions START")
    print(f"[WORKSPACE] workspace_id: {workspace_id}")
    print(f"[WORKSPACE] driver_index: {request.driver_index}")
    print(f"[WORKSPACE] feedback: {request.feedback}")
    print(f"[WORKSPACE] stakeholders: {request.stakeholders}")
    print("="*80)
    
    try:
        print(f"[WORKSPACE] Calling sac_service.evaluate_driver_solutions...")
        results = await sac_service.evaluate_driver_solutions(workspace_id, request.stakeholders, request.driver_index, request.feedback)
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
        raise HTTPException(status_code=500, detail=f"Driver evaluation failed: {str(e)}")

import os
from fastapi import APIRouter, Request, HTTPException, Query
from fastapi.responses import FileResponse, Response

@router.get("/document/{workspace_id}")
@router.head("/document/{workspace_id}", include_in_schema=False)
def get_workspace_document(
    workspace_id: str, 
    request: Request, 
    doc_type: str = Query("pdf", alias="type")
): 
    """Liefert die hochgeladene System-Dokumentation (PDF oder HTML) für den Frontend-Viewer."""
    try:
        doc_path, media_type = sac_service.get_sac_document_path(workspace_id, doc_type)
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


@router.get("/crawl-url/{workspace_id}")
def get_crawl_url(workspace_id: str):
    """Liefert die Start-URL des Crawl-Vorgangs (falls vorhanden)."""
    try:
        url = sac_service.get_crawl_start_url(workspace_id)
        if url:
            return {"url": url}
        raise HTTPException(status_code=404, detail="Keine Crawl-URL gefunden")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
import httpx

@router.get("/proxy-website/{workspace_id}")
async def proxy_website(workspace_id: str):
    """Proxy-Endpunkt zum Anzeigen der gecrawlten Website im iframe."""
    try:
        url = sac_service.get_crawl_start_url(workspace_id)
        if not url:
            raise HTTPException(status_code=404, detail="Keine Crawl-URL gefunden")
        
        async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            
            # 1. HTML-Inhalt als Text auslesen
            html_content = response.text
            
            # 2. Base-URL Tag erstellen, damit CSS, Bilder und JS korrekt von 
            # der Originalseite geladen werden und nicht von deinem localhost/Backend
            base_tag = f'<base href="{str(response.url)}">'
            
            # 3. Base-Tag in den HTML-Head injizieren
            if "<head>" in html_content.lower():
                # Ersetze das erste (insensitive) <head> durch <head> + <base>
                html_content = html_content.replace("<head>", f"<head>\n{base_tag}", 1)
            elif "<head " in html_content.lower():
                # Fallback, falls das Tag Attribute hat (z.B. <head lang="en">)
                # Wir suchen nach der ersten schließenden Klammer des Head-Tags
                head_end_idx = html_content.lower().find(">", html_content.lower().find("<head ")) + 1
                if head_end_idx > 0:
                    html_content = html_content[:head_end_idx] + f"\n{base_tag}" + html_content[head_end_idx:]
            else:
                # Fallback, falls gar kein <head> existiert
                html_content = base_tag + "\n" + html_content
            
            # 4. Modifiziertes HTML zurückgeben (ohne X-Frame-Options!)
            return Response(
                content=html_content,
                media_type="text/html",
                headers={
                    # CSP überschreiben, damit das Einbetten erlaubt wird
                    "Content-Security-Policy": "frame-ancestors *;"
                }
            )
            
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=f"Fehler beim Abrufen der Website: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Proxy-Fehler: {str(e)}")