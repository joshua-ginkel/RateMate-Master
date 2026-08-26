import datetime
import os
from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from crew import ArchitectureDriverSchema, QualityReportSchema
from services.dic.dic_service import DICService
import json

router = APIRouter(
    prefix="/api/dic",
    tags=["DIC"]
)

# Instanziierung des neuen DIC-Services
dic_service = DICService()


class ArchitectureDriversUpdateRequest(BaseModel):
    workspace_id: str
    drivers: list[ArchitectureDriverSchema] = Field(
        default_factory=list,
        description="Die vollständige, vom Nutzer bearbeitete Liste der Architekturtreiber."
    )

class BusinessGoalsTransformRequest(BaseModel):
    workspace_id: str
    drivers: list[dict] = Field(
        default_factory=list,
        description="Die Business Goals, die transformiert werden sollen."
    )


class QualityCheckRequest(BaseModel):
    workspace_id: str
    quality_attributes: list = Field(default_factory=list)
    driver_templates: list = Field(default_factory=list)


@router.post("/transform-business-goals")
async def transform_business_goals(request: BusinessGoalsTransformRequest):
    try:
        result = await dic_service.transform_business_goals(
            workspace_id=request.workspace_id,
            drivers=request.drivers
        )
        return {
            "workspace_id": request.workspace_id,
            "transformed_drivers": result
        }
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@router.put("/drivers")
async def update_drivers(request: ArchitectureDriversUpdateRequest):
    """
    Speichert die vom Nutzer bearbeiteten Architekturtreiber.
    """
    try:
        saved_drivers = dic_service.driver_service.persist_transformed_drivers(
            workspace_id=request.workspace_id,
            drivers=request.drivers
        )
        return {
            "workspace_id": request.workspace_id,
            "drivers": saved_drivers
        }
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))


class MatrixSortRequest(BaseModel):
    workspace_id: str
    drivers: list = Field(
        default_factory=list,
        description="Die zu sortierenden Architekturtreiber."
    )


@router.post("/quality-check", response_model=QualityReportSchema)
async def quality_check(request: dict):
    """
    Führt die Quality Check Crew aus, um die Qualitätsanforderungen zu prüfen.
    Gibt die Ergebnisse strukturiert für das Frontend zurück.
    """
    try:
        # Executing the quality check service
        workspace_id = request.get("workspace_id", "")
        result = await dic_service.run_quality_check(
            workspace_id=workspace_id,
            quality_attributes=request.get("quality_attributes", []),
            driver_templates=request.get("driver_templates", [])
        )

        return result

    except FileNotFoundError as ex:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail=str(ex)
        )
    except Exception as ex:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
            detail=f"Fehler bei der Durchführung des Quality-Checks: {str(ex)}"
        )


@router.post("/export/quality-check")
async def export_quality_check(request: QualityCheckRequest):
    """
    Exportiert die gespeicherten Quality Check Ergebnisse als JSON.
    Führt den Quality Check NICHT neu aus.
    """
    try:
        # Lade die gespeicherten Driver
        drivers = dic_service.driver_service.get_transformed_drivers(
            workspace_id=request.workspace_id
        )
        
        # Lade die gespeicherten Quality Check Ergebnisse
        quality_check_path = os.path.join("workspaces", request.workspace_id, "quality_check_results.json")
        if os.path.exists(quality_check_path):
            with open(quality_check_path, "r", encoding="utf-8") as f:
                quality_check_data = json.load(f)
        else:
            # Fallback: leeres Ergebnis
            quality_check_data = {
                "driverIntegrity": [],
                "averageSeverity": 0.0,
                "averageBalance": 0.0,
                "integrityRating": "N/A"
            }
        
        return JSONResponse(
            content={
                "workspace_id": request.workspace_id,
                "export_type": "quality-check",
                "timestamp": datetime.datetime.now().isoformat(),
                "data": quality_check_data
            },
            headers={
                "Content-Disposition": f'attachment; filename="quality-check-export-{request.workspace_id}.json"'
            }
        )
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@router.post("/matrix-sort")
async def matrix_sort(request: MatrixSortRequest):
    """
    Führt die Matrix Sort Crew aus, um die Architekturtreiber in die passenden Spalten einzuteilen.
    """
    try:
        result = await dic_service.matrix_sort(
            workspace_id=request.workspace_id,
            drivers=request.drivers
        )
        return {
            "workspace_id": request.workspace_id,
            "sorted_drivers": result
        }
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))


@router.post("/export/matrix-sort")
async def export_matrix_sort(request: MatrixSortRequest):
    """
    Exportiert die gespeicherten sortierten Treiber als JSON mit ID, Spalte und Description.
    Führt den Matrix Sort NICHT neu aus.
    """
    try:
        # Lade die bereits gespeicherten transformierten Driver mit vollständigen Daten
        result = dic_service.driver_service.get_transformed_drivers_with_full_data(
            workspace_id=request.workspace_id
        )
        
        # Extrahiere ID, Spalte und Description
        export_data = [
            {
                "driverId": driver.get("driverId", ""),
                "column": driver.get("column", ""),
                "description": driver.get("description", "")
            }
            for driver in result
        ]
        
        return JSONResponse(
            content={
                "workspace_id": request.workspace_id,
                "export_type": "matrix-sort",
                "timestamp": datetime.datetime.now().isoformat(),
                "data": export_data
            },
            headers={
                "Content-Disposition": f'attachment; filename="matrix-sort-export-{request.workspace_id}.json"'
            }
        )
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))