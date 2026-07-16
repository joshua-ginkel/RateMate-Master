from pydantic import BaseModel


class Concern(BaseModel):
    title: str
    description: str
    priority: str = "low"