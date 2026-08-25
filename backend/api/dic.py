from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from crew import ArchitectureDriverSchema, QualityReportSchema
from services.dic.dic_service import DICService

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