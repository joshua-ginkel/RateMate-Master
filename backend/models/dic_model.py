from pydantic import BaseModel, Field

class StakeholderInput(BaseModel):
    role: str
    mode: str
    manual_concerns: list[str] = []


class DICSimulationRequest(BaseModel):
    workspace_id: str
    stakeholders: list[StakeholderInput]

class Concern(BaseModel):
    title: str = Field(
        ..., 
        description="Ein prägnanter Titel für das architektonische oder implementierungsbezogene Bedenken."
    )
    description: str = Field(
        ..., 
        description="Detaillierte Beschreibung des Problems, der potenziellen Risiken oder architektonischen Einschränkungen."
    )
    priority: str = Field(
        "low", 
        description="Priorität des Bedenkens. Erlaubte Werte: 'high', 'medium', 'low'. Verwende KEINE anderen Werte wie 'critical', 'urgent' usw."
    )

class DICResult(BaseModel):
    stakeholder: str
    concerns: list[Concern]


class DICSimulationResponse(BaseModel):
    workspace_id: str
    results: list[DICResult]

class DoubtResultList(BaseModel):
    punkte: list[Concern] = Field(
        default_factory=list,
        description="Die vollständige Liste aller gefundenen architektonischen, implementierungsbezogenen oder projektspezifischen Bedenken."
    )