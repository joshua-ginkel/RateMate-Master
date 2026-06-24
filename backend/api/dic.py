from fastapi import APIRouter, HTTPException
import os

from models.dic_model import (
    DICSimulationRequest,
    DICSimulationResponse,
    DICResult
)

from services.crew_service import CrewService
from services.report_service import ReportService
from services.progress_service import progress_service
from services.architecture_driver_service import ArchitectureDriverService
from pydantic import BaseModel, Field

router = APIRouter(
    prefix="/api/dic",
    tags=["DIC"]
)

crew_service = CrewService()
report_service = ReportService()
driver_service = ArchitectureDriverService()

@router.post("/simulate", response_model=DICSimulationResponse)
async def simulate_dic(request: DICSimulationRequest):
    async def log(msg: str):
        await progress_service.publish(msg)
        
    await log("DIC simulation started")    
    print("===================================")
    print("DIC SIMULATION STARTED")
    print(f"stakeholders={request.stakeholders}")
    print(f"workspace_id={request.workspace_id}")
    print("===================================")

    workspace_path = os.path.join(
        "workspaces",
        request.workspace_id,
        "repository"
    )

    if not os.path.exists(workspace_path):
        await log("ERROR: Workspace not found")
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    results = []

    try:
        for stakeholder in request.stakeholders:
            if stakeholder.mode != "simulated":
                continue

            # Der Service übernimmt den Crew-Aufruf
            concerns = await crew_service.simulate_stakeholder(
                role=stakeholder.role,
                repo_path=workspace_path,
                workspace_id=request.workspace_id,
                manual_concerns=stakeholder.manual_concerns
            )

            results.append(
                DICResult(
                    stakeholder=stakeholder.role,
                    concerns=concerns
                )
            )
            
        # LOGGING AUSSERHALB DER SCHLEIFE
        await log("DIC simulation finished")
        print("===================================")
        print("DIC SIMULATION FINISHED")
        print(results)
        print("===================================")

        report_service.save_report(
            request.workspace_id,
            [r.model_dump() for r in results]
        )
        
        await log("Results of DIC simulation saved")
        print("===================================")
        print("RESULTS SAVED")
        print("===================================")

        return DICSimulationResponse(
            workspace_id=request.workspace_id,
            results=results
        )

    except Exception as ex:
        await log("ERROR: DIC simulation failed")
        print("===================================")
        print("DIC SIMULATION FAILED")
        print(type(ex).__name__)
        print(str(ex))
        print("===================================")

        raise HTTPException(
            status_code=500,
            detail=str(ex)
        )
        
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

@router.post("/generate-drivers")
async def generate_drivers(request: DriverGenerationRequest):
    try:
        # 2. Beide Listen sauber aus dem Request an den Service übergeben
        drivers = await driver_service.generate_drivers_from_concerns(
            manual_concerns=request.manual_concerns,
            simulated_concerns=request.simulated_concerns
        )
        
        return {
            "workspace_id": request.workspace_id,
            "drivers": drivers
        }
        
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))