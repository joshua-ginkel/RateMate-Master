from pydantic import BaseModel

from models.concern_model import Concern

class StakeholderInput(BaseModel):
    role: str
    mode: str
    manual_concerns: list[str] = []


class DICSimulationRequest(BaseModel):
    workspace_id: str
    stakeholders: list[StakeholderInput]


class DICResult(BaseModel):
    stakeholder: str
    concerns: list[Concern]


class DICSimulationResponse(BaseModel):
    workspace_id: str
    results: list[DICResult]