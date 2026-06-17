from fastapi import APIRouter, HTTPException
import os

from models.dic_model import (
    DICSimulationRequest,
    DICSimulationResponse,
    DICResult
)

from services.crew_service import CrewService
from services.report_service import ReportService

router = APIRouter(
    prefix="/api/dic",
    tags=["DIC"]
)

crew_service = CrewService()
report_service = ReportService()


@router.post(
    "/simulate",
    response_model=DICSimulationResponse
)
async def simulate_dic(
    request: DICSimulationRequest
):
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
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    results = []

    try:

        for stakeholder in request.stakeholders:

            if stakeholder.mode != "simulated":
                continue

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
            
            print("===================================")
            print("DIC SIMULATION FINISHED")
            print(results)
            print("===================================")

        report_service.save_report(
            request.workspace_id,
            [r.model_dump() for r in results]
        )
        
        print("===================================")
        print("RESULTS SAVED")
        print("===================================")


        return DICSimulationResponse(
            workspace_id=request.workspace_id,
            results=results
        )

    except Exception as ex:
        
        print("===================================")
        print("DIC SIMULATION FAILED")
        print(type(ex).__name__)
        print(str(ex))
        print("===================================")

        raise HTTPException(
            status_code=500,
            detail=str(ex)
        )