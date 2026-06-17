from pydantic import BaseModel


class ReportResult(BaseModel):
    stakeholder: str
    concerns: list[str]


class EvaluationReport(BaseModel):
    workspace_id: str
    generated_at: str
    results: list[ReportResult]