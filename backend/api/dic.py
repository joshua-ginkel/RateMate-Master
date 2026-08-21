from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from crew import ArchitectureDriverSchema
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