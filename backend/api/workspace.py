import datetime
import json
import os
import traceback
import chromadb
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
        raw_result = await dic_service.transform_quality_attributes_to_driver_template(
            workspace_id=request.workspace_id,
            quality_requirements=request.quality_requirements
        )

        # 1. Wenn es bereits eine Liste oder ein Dict ist
        if isinstance(raw_result, (list, dict)):
            transformed_drivers = raw_result

        # 2. Wenn es ein String ist (JSON)
        elif isinstance(raw_result, str):
            try:
                transformed_drivers = json.loads(raw_result)
            except json.JSONDecodeError:
                transformed_drivers = raw_result

        # 3. Wenn es ein CrewOutput oder Pydantic-Modell ist (dynamischer Zugriff via getattr)
        else:
            pydantic_obj = getattr(raw_result, "pydantic", raw_result)
            model_dump_fn = getattr(pydantic_obj, "model_dump", None)

            if callable(model_dump_fn):
                dump = model_dump_fn()
                transformed_drivers = dump.get("drivers", dump) if isinstance(dump, dict) else dump
            else:
                transformed_drivers = str(raw_result)

        return {
            "workspace_id": request.workspace_id,
            "transformed_drivers": transformed_drivers
        }

    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(
            status_code=500, 
            detail=f"Fehler bei der Transformation: {str(ex)}"
        )

@router.post("/export/transform-templates")
async def export_transform_templates(request: QualityAttributesToDriverTemplateRequest):
    """
    Exportiert die gespeicherten transformierten Templates als JSON.
    Führt den Transformationsprozess NICHT neu aus.
    """
    try:
        # Lade die bereits gespeicherten transformierten Driver
        result = dic_service.driver_service.get_transformed_drivers(
            workspace_id=request.workspace_id
        )
        
        return JSONResponse(
            content={
                "workspace_id": request.workspace_id,
                "export_type": "transform-templates",
                "timestamp": datetime.datetime.now().isoformat(),
                "data": result
            },
            headers={
                "Content-Disposition": f'attachment; filename="transform-templates-export-{request.workspace_id}.json"'
            }
        )
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

class DocumentationUrlRequest(BaseModel):
    url: str

@router.post("/index-url/{workspace_id}")
async def index_documentation_url(
    workspace_id: str,
    request: DocumentationUrlRequest,
    background_tasks: BackgroundTasks
):
    """Startet die Indizierung einer HTML-Dokumentation via URL im Hintergrund."""
    # Validate URL format
    if not request.url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Ungültige URL. Die URL muss mit 'http://' oder 'https://' beginnen.")
    
    background_tasks.add_task(rag_service.prepare_html_url_documentation, workspace_id, request.url)
    return {"status": "processing", "url": request.url}

@router.get("/rag-counts/{workspace_id}")
async def get_rag_counts(workspace_id: str):
    """Gibt die Gesamtanzahl der Chunks in den RAG-Collections zurück."""
    try:        
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )
        
        repository_count = 0
        try:
            repo_collection = client.get_collection(name=f"workspace_{workspace_id}")
            repository_count = repo_collection.count()
        except Exception:
            pass
        
        documentation_count = 0
        try:
            doc_collection = client.get_collection(name=f"workspace_{workspace_id}_doc")
            documentation_count = doc_collection.count()
        except Exception:
            pass
        
        return {
            "total_chunk_count": repository_count + documentation_count
        }
    except Exception as e:
        print(f"[RAG Counts] Error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Fehler beim Abrufen der RAG-Chunks: {str(e)}")


@router.get("/rag-chunks/{workspace_id}")
async def get_rag_chunks(workspace_id: str, limit: int = 10, offset: int = 0):
    """Gibt die Chunk-Details aus der Dokumentations-Collection zurück."""
    try:
        client = chromadb.HttpClient(
            host="chromadb",
            port=8000
        )
        
        try:
            doc_collection = client.get_collection(name=f"workspace_{workspace_id}_doc")
            
            # Alle Chunks abrufen mit Metadaten
            results = doc_collection.get(
                include=["documents", "metadatas"]
            )
            
            docs = results.get("documents") or []
            metadatas = results.get("metadatas") or []

            chunks = []
            for i, (doc, metadata) in enumerate(zip(docs, metadatas)):
                chunks.append({
                    "index": i,
                    "content": doc,
                    "metadata": metadata
                })  
                # Pagination anwenden
                total = len(chunks)
                paginated_chunks = chunks[offset:offset + limit]
            
            return {
                "workspace_id": workspace_id,
                "total": total,
                "limit": limit,
                "offset": offset,
                "chunks": paginated_chunks
            }
        except Exception as e:
            # Collection existiert nicht
            return {
                "workspace_id": workspace_id,
                "total": 0,
                "limit": limit,
                "offset": offset,
                "chunks": []
            }
    except Exception as e:
        print(f"[RAG Chunks] Error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Fehler beim Abrufen der RAG-Chunks: {str(e)}")
