from fastapi import APIRouter, HTTPException

from services.report_service import ReportService

router = APIRouter(
    prefix="/api/reports",
    tags=["Reports"]
)

report_service = ReportService()


@router.get("/{workspace_id}")
async def get_report(
    workspace_id: str
):

    try:
        return report_service.load_report(
            workspace_id
        )

    except FileNotFoundError as ex:
        raise HTTPException(
            status_code=404,
            detail=str(ex)
        )

    except Exception as ex:
        raise HTTPException(
            status_code=500,
            detail=str(ex)
        )