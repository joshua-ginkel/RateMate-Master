import os
import json
from typing import Any, List
from pydantic import BaseModel, Field, field_validator

from crewai import Agent, Crew, Process, Task
from crewai.project import CrewBase, agent, task

from tools.local_repo_tools import LocalListFilesTool, LocalReadFileTool
from tools.rag_search_tool import RagSearchTool
from models.concern_model import Concern
from modelRegistry import get_text_llm


# -------------------------
# LLM
# -------------------------
llm = get_text_llm()


# -------------------------
# Pydantic Schemas
# -------------------------
class DoubtResultList(BaseModel):
    punkte: List[Concern] = Field(
        default_factory=list,
        description="The complete list of architectural, implementation, or project-level doubts and concerns found."
    )

class ArchitectureDriverSchema(BaseModel):
    driverName: str = Field(..., description="Short, concise name of the quality driver.")
    driverId: str = Field(..., description="Unique identifier using 'AD.[NUMBER].[CATEGORY]'.")
    status: str = Field("Draft", description="Current status, e.g., 'Draft' or 'Realized'.")
    supporter: str = Field("", description="Supporting role for the driver; may be filled in later by a human.")
    sponsor: str = Field("", description="Financially responsible role for the driver; may be filled in later by a human.")
    author: str = Field("", description="Person who wrote the driver; may be filled in later by a human.")
    inspector: str = Field("", description="Person who assessed the architecture against this driver; may be filled in later by a human.")
    priority: str = Field("Medium", description="Priority level: 'High', 'Medium', or 'Low'. Verwende KEINE anderen Werte wie 'critical', 'urgent' usw.")
    environment: str = Field(..., description="Detailed text describing the system state during the scenario.")
    environmentQuantification: str = Field("", description="Concrete metrics/conditions for the environment.")
    stimulus: str = Field(..., description="What triggers the quality attribute scenario.")
    stimulusQuantification: str = Field("", description="Metrics for the stimulus if applicable.")
    response: str = Field(..., description="How the system is expected to react.")
    responseQuantification: str = Field(..., description="Measurable target metrics (e.g., 'Initial startup time < 1s').")

class ArchitectureDriverListSchema(BaseModel):
    drivers: List[ArchitectureDriverSchema] = Field(
        default_factory=list,
        description="The complete list of formatted iSAQB architecture drivers."
    )


class DriverSolutionTemplate(BaseModel):
    driverName: str = Field(..., description="Name of the architecture driver")
    driverId: str = Field(..., description="Unique ID of the driver")
    steps: List[str] = Field(default_factory=list, description="Sequence of steps to solve the driver")
    relatedDesignDecisions: List[str] = Field(default_factory=list, description="Related design decisions")
    prosOpportunities: List[str] = Field(default_factory=list, description="Pros and opportunities")
    consRisks: List[str] = Field(default_factory=list, description="Cons and risks")
    assumptionsQuantifications: List[str] = Field(default_factory=list, description="Assumptions and quantifications")
    tradeOffs: List[str] = Field(default_factory=list, description="Trade-offs")
    relevantCodePassages: List[str] = Field(default_factory=list, description="Relevant code passages supporting the solution")
    solutionAdequacy: str = Field(..., description="Rating: 'NO', 'PARTIAL', or 'FULL' Solution Adequacy")
    adequacyNotes: str = Field(..., description="Rationale for the rating")


# -------------------------
# MASTER CREW MANAGER
# -------------------------
class DriverSolutionListSchema(BaseModel):
    driver_solutions: List[DriverSolutionTemplate] = Field(
        default_factory=list,
        description="Die vollständige Liste der Driver Solution Templates mit Solution Adequacy Bewertungen."
    )


class ArchitectureDecision(BaseModel):
    decisionId: str = Field(..., description="Eindeutige ID der Entscheidung (Format: DEC.[NR])")
    title: str = Field(..., description="Kurzer Titel der Entscheidung")
    description: str = Field(..., description="Detaillierte Beschreibung der Entscheidung")
    context: str = Field(..., description="Kontext und Gründe für die Entscheidung")
    consequences: str = Field(..., description="Folgen und Auswirkungen der Entscheidung")
    mermaidDiagram: str = Field(default="", description="Mermaid-Diagramm zur visuellen Darstellung der Entscheidung")
    relevantCodePassages: List[str] = Field(default_factory=list, description="Relevante Codepassagen mit Dateipfad")
    relevantDocumentation: List[str] = Field(default_factory=list, description="Relevante Dokumentationsstellen mit URL/Seitenname")

    @field_validator('title', 'description', 'context', 'consequences', mode='before')
    @classmethod
    def force_string(cls, value: Any) -> str:
        if isinstance(value, list):
            # Verbindet die Elemente der Liste zu einem einzigen String
            return " | ".join(str(x) for x in value)
        if value is None:
            return ""
        return str(value)
    

class ArchitectureDecisionListSchema(BaseModel):
    decisions: List[ArchitectureDecision] = Field(
        default_factory=list,
        description="Die vollständige Liste der identifizierten Architektur-Entscheidungen."
    )


@CrewBase
class AppCrewManager:
    """
    Zentrale Klasse für alle Flows (DIC & SAC). 
    Liest einmalig die YAMLs ein und deckt alle Keys ab -> Keine KeyError-Gefahr!
    """
    
    agents_config = "config/agents.yaml"
    tasks_config = "config/tasks.yaml"

    # ==========================
    # AGENTS (Wiederverwendbar für DIC & SAC)
    # ==========================
    @agent
    def architect(self) -> Agent:
        return Agent(config=self.agents_config["architect"], verbose=True, llm=llm, tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()]) # type: ignore

    @agent
    def developer(self) -> Agent:
        return Agent(config=self.agents_config["developer"], verbose=True, llm=llm, tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()]) # type: ignore

    @agent
    def external_validator(self) -> Agent:
        return Agent(config=self.agents_config["external_validator"], verbose=True, llm=llm, tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()]) # type: ignore

    @agent
    def transformer_agent(self) -> Agent:
        return Agent(config=self.agents_config["transformer_agent"], verbose=True, llm=llm) # type: ignore

    @agent
    def judge_agent(self) -> Agent:
        return Agent(config=self.agents_config["judge_agent"], verbose=True, llm=llm) # type: ignore

    # ==========================
    # TASKS: DIC Phase (Bedenken & Treiber)
    # ==========================
    @task
    def collect_doubts_architecture_task(self) -> Task:
        return Task(config=self.tasks_config["collect_doubts_architecture_task"], output_pydantic=DoubtResultList) # type: ignore

    @task
    def collect_doubts_implementation_task(self) -> Task:
        return Task(config=self.tasks_config["collect_doubts_implementation_task"], output_pydantic=DoubtResultList) # type: ignore

    @task
    def collect_doubts_project_task(self) -> Task:
        return Task(
            config=self.tasks_config["collect_doubts_project_task"], # type: ignore
            context=[self.collect_doubts_architecture_task(),  # type: ignore
                     self.collect_doubts_implementation_task()], # type: ignore
            output_pydantic=DoubtResultList
        )

    @task
    def transform_task(self) -> Task:
        return Task(config=self.tasks_config["transform_task"]) # type: ignore

    @task
    def transform_business_goals_task(self) -> Task:
        return Task(config=self.tasks_config["transform_business_goals_task"]) # type: ignore

    @task
    def judge_task(self) -> Task:
        return Task(config=self.tasks_config["judge_task"], output_pydantic=ArchitectureDriverListSchema) # type: ignore

    # ==========================
    # TASKS: SAC Phase (Solution Adequacy Evaluation)
    # ==========================
    @task
    def evaluate_architecture_adequacy_task(self) -> Task:
        return Task(config=self.tasks_config["evaluate_architecture_adequacy_task"]) # type: ignore

    @task
    def evaluate_implementation_adequacy_task(self) -> Task:
        return Task(config=self.tasks_config["evaluate_implementation_adequacy_task"]) # type: ignore

    @task
    def evaluate_project_adequacy_task(self) -> Task:
        # Erhält den Context von Architect & Developer, damit der External Validator konsolidieren kann
        return Task(
            config=self.tasks_config["evaluate_project_adequacy_task"], # type: ignore
            context=[self.evaluate_architecture_adequacy_task(), # type: ignore
                     self.evaluate_implementation_adequacy_task()], # type: ignore
            output_pydantic=ArchitectureDriverListSchema
        )

    @task
    def evaluate_driver_solutions_task(self) -> Task:
        return Task(config=self.tasks_config["evaluate_driver_solutions_task"], output_pydantic=DriverSolutionListSchema) # type: ignore

    @task
    def identify_architecture_decisions_task(self) -> Task:
        return Task(config=self.tasks_config["identify_architecture_decisions_task"], output_pydantic=ArchitectureDecisionListSchema, agent=self.architect()) # type: ignore

    # ==========================
    # FLOWS (Unsere Crews)
    # ==========================

    def simulation_crew(self) -> Crew:
        """Sammelt initiale Bedenken der Stakeholder auf Code-Ebene (DIC Step 1)."""
        return Crew(  # type: ignore
            agents=[self.architect(), # type: ignore
                    self.developer(), # type: ignore
                    self.external_validator()], # type: ignore
            tasks=[self.collect_doubts_architecture_task(), # type: ignore
                   self.collect_doubts_implementation_task(), # type: ignore
                   self.collect_doubts_project_task()], # type: ignore
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )

    def driver_crew(self) -> Crew:
        """Übersetzt und filtert Bedenken in iSAQB-Architekturtreiber (DIC Step 2)."""
        return Crew(  # type: ignore
            agents=[self.transformer_agent(), # type: ignore
                    self.judge_agent()], # type: ignore
            tasks=[self.transform_task(), # type: ignore
                   self.judge_task()], # type: ignore
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )

    def adequacy_crew(self) -> Crew:
        """Prüft die Eignung der Architektur/Implementierung anhand der Treiber & System-Doku (SAC)."""
        return Crew(  # type: ignore
            agents=[self.architect(), # type: ignore
                    self.developer(), # type: ignore
                    self.external_validator()], # type: ignore
            tasks=[self.evaluate_architecture_adequacy_task(), # type: ignore
                   self.evaluate_implementation_adequacy_task(), # type: ignore
                   self.evaluate_project_adequacy_task()], # type: ignore
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )

    def driver_solutions_crew(self) -> Crew:
        """Iterative Evaluation der Architekturtreiber nach Priorität mit Driver Solution Templates (SAC Steps 3-6)."""
        return Crew(  # type: ignore
            agents=[self.architect(), # type: ignore
                    self.developer(), # type: ignore
                    self.external_validator()], # type: ignore
            tasks=[self.evaluate_driver_solutions_task()], # type: ignore
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )

    def architecture_decisions_crew(self) -> Crew:
        """Identifiziert Architektur-Entscheidungen im System (SAC Step 0 - Vorbereitung)."""
        return Crew(  # type: ignore
            agents=[self.architect()], # type: ignore
            tasks=[self.identify_architecture_decisions_task()], # type: ignore
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )