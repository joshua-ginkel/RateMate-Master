from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from models.dic_model import DICSimulationRequest, DICSimulationResponse
from models.driver_model import ArchitectureDriverSchema
from services.dic.dic_service import DICService

router = APIRouter(
    prefix="/api/dic",
    tags=["DIC"]
)

# Instanziierung des neuen DIC-Services
dic_service = DICService()

class DriverGenerationRequest(BaseModel):
    workspace_id: str
    manual_concerns: list[dict] = Field(
        default_factory=list, 
        description="Vom Nutzer manuell im Frontend eingegebene Bedenken."
    )
    simulated_concerns: list[dict] = Field(
        default_factory=list, 
        description="Die im vorherigen Schritt simulierten und vom Frontend zurückgelieferten Stakeholder-Bedenken."
    )

class ArchitectureDriversUpdateRequest(BaseModel):
    workspace_id: str
    drivers: list[ArchitectureDriverSchema] = Field(
        default_factory=list,
        description="Die vollständige, vom Nutzer bearbeitete Liste der Architekturtreiber."
    )


@router.post("/simulate", response_model=DICSimulationResponse)
async def simulate_dic(request: DICSimulationRequest):
    try:
        return await dic_service.simulate_dic(request)
    except ValueError as ex:
        raise HTTPException(status_code=422, detail=str(ex))
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))


@router.post("/generate-drivers")
async def generate_drivers(request: DriverGenerationRequest):
    try:
        drivers = await dic_service.generate_drivers(
            workspace_id=request.workspace_id,
            manual_concerns=request.manual_concerns,
            simulated_concerns=request.simulated_concerns
        )
        return {
            "workspace_id": request.workspace_id,
            "drivers": drivers
        }
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))


@router.put("/drivers")
async def update_drivers(request: ArchitectureDriversUpdateRequest):
    try:
        saved_drivers = await dic_service.update_drivers(
            workspace_id=request.workspace_id,
            drivers=request.drivers
        )
        return {
            "workspace_id": request.workspace_id,
            "drivers": saved_drivers
        }
    except FileNotFoundError as ex:
        raise HTTPException(status_code=404, detail=str(ex))
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))