# api/stakeholders.py

from fastapi import APIRouter
from typing import List

from models.stakeholder_model import (
    StakeholderResponse
)

from services.stakeholder_service import (
    StakeholderService
)

router = APIRouter(
    prefix="/api/stakeholders",
    tags=["Stakeholders"]
)

stakeholder_service = StakeholderService()


@router.get(
    "",
    response_model=List[StakeholderResponse]
)
async def get_stakeholders():
    """
    Returns all available stakeholders.
    """

    return stakeholder_service.get_all()