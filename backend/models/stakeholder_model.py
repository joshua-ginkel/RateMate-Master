# models/stakeholder_models.py

from pydantic import BaseModel


class StakeholderResponse(BaseModel):
    id: str
    name: str


class StakeholderMode(str):
    PRESENT = "present"
    SIMULATED = "simulated"
    IGNORED = "ignored"


class StakeholderSelection(BaseModel):
    role: str
    mode: str
    manual_concerns: list[str] = []


class StakeholderSimulationRequest(BaseModel):
    workspace_id: str
    stakeholders: list[StakeholderSelection]


class StakeholderSimulationResult(BaseModel):
    stakeholder: str
    concerns: list[str]


class StakeholderSimulationResponse(BaseModel):
    results: list[StakeholderSimulationResult]