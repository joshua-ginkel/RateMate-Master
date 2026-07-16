import os
import pickle
import chromadb
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from fastapi.responses import StreamingResponse
from typing import Any, List
import traceback
from pathlib import Path

from models.repository_model import (
    CloneRepositoryRequest,
    CloneRepositoryResponse,
    RepositoryFilesRequest,
    RepositoryFilesResponse,
    RepositoryRagOverviewResponse,
    RagCollectionOverview,
    UMAPPoint,
    UMAPResponse,
    IndexingStatusResponse
)

from services.repository_service import RepositoryService
from services.rag_service import rag_service
from services.progress_service import progress_service

WORKSPACES_DIR = "./workspaces"  # Sicherstellen, dass das Verzeichnis definiert ist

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
    return {
        "workspace_id": result.workspace_id,
        "repo_path": result.repo_path
    }

@router.post("/files", response_model=RepositoryFilesResponse)
async def get_repository_files(request: RepositoryFilesRequest):
    try:
        files_response = repository_service.get_workspace_files(request.workspace_id)
        
        # Prüfe den Indexierungsstatus
        import chromadb
        client = chromadb.HttpClient(host="chromadb", port=8000)
        
        repo_collection_name = f"workspace_{request.workspace_id}"
        doc_collection_name = f"workspace_{request.workspace_id}_doc"
        
        repo_count = 0
        doc_count = 0
        
        try:
            repo_collection = client.get_collection(name=repo_collection_name)
            repo_count = repo_collection.count()
        except Exception:
            pass
            
        try:
            doc_collection = client.get_collection(name=doc_collection_name)
            doc_count = doc_collection.count()
        except Exception:
            pass
        
        indexing_status = "ready" if (repo_count > 0 or doc_count > 0) else "indexing"
        
        return RepositoryFilesResponse(
            repository_files=files_response.repository_files,
            uploaded_files=files_response.uploaded_files,
            indexing_status=indexing_status
        )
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


@router.post("/rag-overview", response_model=RepositoryRagOverviewResponse)
async def get_repository_rag_overview(request: RepositoryFilesRequest):
    try:
        files_response = repository_service.get_workspace_files(request.workspace_id)

        collections: list[RagCollectionOverview] = []
        repository_chunk_count = 0
        documentation_chunk_count = 0

        try:

            client = chromadb.HttpClient(host="chromadb", port=8000)
            print(f"[RAG-Overview] Checking collections for workspace {request.workspace_id}")
            print(f"[RAG-Overview] Available collections: {client.list_collections()}")

            for collection_name in (
                f"workspace_{request.workspace_id}",
                f"workspace_{request.workspace_id}_doc"
            ):
                try:
                    collection = client.get_collection(name=collection_name)
                    count = collection.count()
                    print(f"[RAG-Overview] Collection {collection_name} has {count} chunks")
                    collections.append(RagCollectionOverview(name=collection_name, count=count))

                    if collection_name.endswith("_doc"):
                        documentation_chunk_count = count
                    else:
                        repository_chunk_count = count
                except Exception as e:
                    print(f"[RAG-Overview] Error getting collection {collection_name}: {str(e)}")
                    collections.append(RagCollectionOverview(name=collection_name, count=0))
        except Exception as e:
            print(f"[RAG-Overview] Error accessing ChromaDB: {str(e)}")
            collections = [
                RagCollectionOverview(name=f"workspace_{request.workspace_id}", count=0),
                RagCollectionOverview(name=f"workspace_{request.workspace_id}doc", count=0)
            ]

        total_chunk_count = repository_chunk_count + documentation_chunk_count
        
        # Prüfe den Indexierungsstatus
        indexing_status = "ready" if (repository_chunk_count > 0 or documentation_chunk_count > 0) else "indexing"

        return RepositoryRagOverviewResponse(
            workspace_id=request.workspace_id,
            repository_files=files_response.repository_files,
            uploaded_files=files_response.uploaded_files,
            repository_chunk_count=repository_chunk_count,
            documentation_chunk_count=documentation_chunk_count,
            total_chunk_count=total_chunk_count,
            collections=collections,
            indexing_status=indexing_status
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail={
                "error": "WORKSPACE_NOT_FOUND",
                "message": "Workspace does not exist"
            }
        )
    except Exception as ex:
        raise HTTPException(
            status_code=500,
            detail={
                "error": "RAG_OVERVIEW_FAILED",
                "message": str(ex)
            }
        )

@router.get("/debug/chroma/{workspace_id}")
async def debug_chroma_collection(workspace_id: str):
    try:
        # Greift intern auf den Docker-Container zu
        client = chromadb.HttpClient(host="chromadb", port=8000)
        collection_name = f"workspace_{workspace_id}"
        
        collection = client.get_collection(name=collection_name)
        total_chunks = collection.count()
        
        if total_chunks == 0:
            return {"status": "success", "message": "Collection ist leer.", "total_chunks": 0}
            
        # Hole die ersten 10 Einträge
        results = collection.get(limit=10, include=["documents", "metadatas"])
        
        sample_chunks = []
        for i in range(len(results["ids"])):
            sample_chunks.append({
                "chunk_id": results["ids"][i],
                "source": results["metadatas"][i].get("source", "repository"), # type: ignore
                "file_path": results["metadatas"][i].get("file_path", "unknown"), # type: ignore
                "preview": results["documents"][i][:150]  # Erste 150 Zeichen # type: ignore
            })
            
        return {
            "status": "success",
            "total_chunks": total_chunks,
            "samples": sample_chunks
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"ChromaDB-Fehler: {str(e)}")

@router.get("/umap/{workspace_id}", response_model=UMAPResponse)
async def get_umap_visualization(workspace_id: str, n_neighbors: int = 15, n_components: int = 2, max_points: int = 500):
    """Generiert eine interaktive 2D-Karte mit UMAP basierend auf ChromaDB Embeddings.
    Nutzt das 'Profi-Verfahren': Fittet das UMAP-Modell initial auf den Code-Repository-Embeddings 
    und speichert es. Neue Dokumente/Änderungen werden per .transform() stabil in denselben Raum projiziert.
    """
    try:
        import numpy as np
        from umap import UMAP as UMAPModel
        
        client = chromadb.HttpClient(host="chromadb", port=8000)
        
        # 1. Beziehe Daten aus BEIDEN Collections (Code & Doku)
        repo_collection_name = f"workspace_{workspace_id}"
        doc_collection_name = f"workspace_{workspace_id}_doc"
        
        # Hilfsfunktion zum sicheren Laden einer Collection in Batches
        def fetch_collection_data(col_name: str, default_source: str):
            try:
                col = client.get_collection(name=col_name)
                total = col.count()
                if total == 0:
                    return [], [], [], []
                    
                embeddings, ids, metadatas, docs = [], [], [], []
                batch_size = 1000
                
                # Hole ALLE Daten in Batches (kein Limit)
                for offset in range(0, total, batch_size):
                    remaining = min(batch_size, total - offset)
                    results = col.get(
                        limit=remaining,
                        offset=offset,
                        include=["embeddings", "documents", "metadatas"]
                    )
                    embs = results.get("embeddings")
                    if embs is not None and len(embs) > 0:
                        embeddings.extend(embs)
                        ids.extend(results.get("ids") or [])
                        
                        # FIX: Wir konvertieren 'm' explizit in ein Standard-Dict, damit wir es beschreiben dürfen
                        meta_list = results.get("metadatas") or []
                        for m in meta_list:
                            meta_dict = dict(m) if m is not None else {}
                            if "source" not in meta_dict:
                                meta_dict["source"] = default_source
                            metadatas.append(meta_dict)
                            
                        docs.extend(results.get("documents") or [])
                return embeddings, ids, metadatas, docs
            except Exception:
                return [], [], [], []
            
        # Lade Code-Repository Daten
        repo_embs, repo_ids, repo_metas, repo_docs = fetch_collection_data(repo_collection_name, "repository")
        # Lade Dokumentations-Daten (PDF/HTML)
        doc_embs, doc_ids, doc_metas, doc_docs = fetch_collection_data(doc_collection_name, "documentation")
        
        # Zusammenführen aller Vektordaten
        all_embeddings = repo_embs + doc_embs
        all_ids = repo_ids + doc_ids
        all_metadatas = repo_metas + doc_metas
        all_documents = repo_docs + doc_docs
        
        total_points = len(all_embeddings)
        if total_points == 0:
            return UMAPResponse(
                workspace_id=workspace_id,
                points=[],
                total_points=0
            )
            
        if total_points == 1:
            # Ein einzelner Punkt benötigt kein UMAP
            return UMAPResponse(
                workspace_id=workspace_id,
                points=[UMAPPoint(
                    id=all_ids[0],
                    x=0.0,
                    y=0.0,
                    file_path=all_metadatas[0].get("file_path", "unknown"),
                    content_preview=all_documents[0][:200] if all_documents[0] else "",
                    chunk_index=all_metadatas[0].get("chunk_index", 0),
                    source=all_metadatas[0].get("source", "repository")
                )],
                total_points=1
            )
        
        # 2. UMAP-Modell laden oder neu fitten
        model_dir = os.path.join(WORKSPACES_DIR, workspace_id)
        os.makedirs(model_dir, exist_ok=True)
        model_path = os.path.join(model_dir, "umap_model.pkl")
        
        umap_model = None
        if os.path.exists(model_path):
            try:
                with open(model_path, "rb") as f:
                    umap_model = pickle.load(f)
            except Exception as e:
                print(f"[UMAP] Fehler beim Laden des gespeicherten Modells: {e}", flush=True)
        
        if umap_model is None:
            print(f"[UMAP] Generiere neues UMAP-Modell für Workspace {workspace_id}...", flush=True)
            # Zum Fitten nehmen wir primär die Code-Daten als stabiles Koordinatensystem
            fit_embeddings = repo_embs if len(repo_embs) >= 5 else all_embeddings
            
            # n_neighbors anpassen falls wir sehr wenige Punkte haben
            adjusted_neighbors = min(n_neighbors, max(2, len(fit_embeddings) - 1))
            
            umap_model = UMAPModel(
                n_neighbors=adjusted_neighbors,
                n_components=n_components,
                random_state=42
            )
            umap_model.fit(np.array(fit_embeddings))
            
            # Modell für zukünftige Transforms auf der Festplatte persistieren
            try:
                with open(model_path, "wb") as f:
                    pickle.dump(umap_model, f)
            except Exception as e:
                print(f"[UMAP] Konnte UMAP-Modell nicht speichern: {e}", flush=True)
        
        # 3. Alle Punkte stabil in den 2D-Raum transformieren (ohne Re-Fitting!)
        embeddings_array = np.array(all_embeddings)
        embedding_2d = umap_model.transform(embeddings_array)
        
        # FIX: Wir casten 'embedding_2d' auf 'Any', um Pyrights Typenwarnung zu deaktivieren
        embedding_any: Any = embedding_2d
        
        if isinstance(embedding_any, np.ndarray):
            embedding_array = embedding_any
        elif hasattr(embedding_any, 'toarray'):
            embedding_array = np.array(embedding_any.toarray())
        elif hasattr(embedding_any, 'A'):
            embedding_array = np.array(embedding_any.A)
        else:
            embedding_array = np.array(embedding_any)
            
        embedding_list = embedding_array.tolist()
        
        # 4. Punkte für Plotly aufbereiten
        points = []
        for i in range(len(embedding_list)):
            metadata = all_metadatas[i] if i < len(all_metadatas) else {}
            content = all_documents[i] if i < len(all_documents) else ""
            
            points.append(UMAPPoint(
                id=all_ids[i] if i < len(all_ids) else f"chunk_{i}",
                x=float(embedding_list[i][0]),
                y=float(embedding_list[i][1]),
                file_path=metadata.get("file_path", "unknown"),
                content_preview=content[:200] if content else "",
                chunk_index=metadata.get("chunk_index", 0),
                source=metadata.get("source", "repository")
            ))
            
        return UMAPResponse(
            workspace_id=workspace_id,
            points=points,
            total_points=len(points)
        )
        
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"UMAP-Fehler: {str(e)}")


@router.get("/indexing-status/{workspace_id}", response_model=IndexingStatusResponse)
async def get_indexing_status(workspace_id: str):
    """Prüft den Status der Hintergrund-Indexierung."""
    try:
        import chromadb
        
        client = chromadb.HttpClient(host="chromadb", port=8000)
        
        repo_collection_name = f"workspace_{workspace_id}"
        doc_collection_name = f"workspace_{workspace_id}_doc"
        
        repo_count = 0
        doc_count = 0
        
        try:
            repo_collection = client.get_collection(name=repo_collection_name)
            repo_count = repo_collection.count()
        except Exception:
            pass
            
        try:
            doc_collection = client.get_collection(name=doc_collection_name)
            doc_count = doc_collection.count()
        except Exception:
            pass
        
        return IndexingStatusResponse(
            workspace_id=workspace_id,
            repository_chunks=repo_count,
            documentation_chunks=doc_count,
            total_chunks=repo_count + doc_count,
            status="ready" if (repo_count > 0 or doc_count > 0) else "indexing"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Status-Fehler: {str(e)}")