from typing import List
from pydantic import BaseModel, Field, field_validator

from crewai import Agent, Crew, Process, Task
from crewai.project import CrewBase, agent, task

from tools.rag_search_tool import RagSearchTool, ListDocumentationPagesTool, ReadDocumentationPageTool
from modelRegistry import get_text_llm


# -------------------------
# LLM
# -------------------------
llm = get_text_llm()


# -------------------------
# Pydantic Schemas
# -------------------------

class ArchitectureDriverSchema(BaseModel):
    driverName: str = Field(
        "",
        description="Short, concise name of the quality driver."
    )
    driverId: str = Field(
        "",
        description="Unique identifier using 'AD.[NUMBER].[CATEGORY]'."
    )
    status: str = Field(
        "Draft",
        description="Current status of the driver (e.g. 'Draft', 'Realized')."
    )
    priority: str = Field(
        "Medium",
        description="Priority level (e.g. 'High', 'Medium', 'Low')."
    )
    
    # Responsibilities
    supporter: str = Field(
        "",
        description="Person or role supporting the driver."
    )
    sponsor: str = Field(
        "",
        description="Sponsor of the driver."
    )
    author: str = Field(
        "",
        description="Author who created the driver."
    )
    inspector: str = Field(
        "",
        description="Inspector reviewing the driver."
    )

    # Description & Quantification (Environment, Stimulus, Response)
    environmentDescription: str = Field(
        "",
        description="Description of the environment conditions."
    )
    environmentQuantification: str = Field(
        "",
        description="Quantification / metrics for the environment."
    )
    stimulusDescription: str = Field(
        "",
        description="Description of the stimulus causing the response."
    )
    stimulusQuantification: str = Field(
        "",
        description="Quantification / metrics for the stimulus."
    )
    responseDescription: str = Field(
        "",
        description="Description of the expected system response."
    )
    responseQuantification: str = Field(
        "",
        description="Quantification / metrics for the response."
    )

    # Workflow Column
    column: str = Field(
        "list",
        description=(
            "Current workflow column. Allowed values are "
            "'list', 'businessGoals', 'functionalRequirements', "
            "'qualityRequirements', or 'constraints'."
        )
    )

class ArchitectureDriverListSchema(BaseModel):
    drivers: List[ArchitectureDriverSchema] = Field(
        default_factory=list,
        description="The complete list of formatted architecture drivers."
    )
    
class DriverIntegrityFinding(BaseModel):
    driverId: str = Field(..., description="ID des Architektur-Treibers")
    driverName: str = Field(..., description="Name des Architektur-Treibers")
    deviations: List[str] = Field(default_factory=list, description="Liste von Abweichungen für diesen Driver")
    inconsistencies: List[str] = Field(default_factory=list, description="Liste von Inkonsistenzen für diesen Driver")
    ambiguities: List[str] = Field(default_factory=list, description="Liste von Mehrdeutigkeiten für diesen Driver")
    severity: int = Field(default=1, ge=0, le=4, description="Severity Score von 0 (nicht bewertet) bis 4 (kein Problem)")
    balance: int = Field(default=1, ge=0, le=4, description="Balance Score von 0 (nicht bewertet) bis 4 (kein Problem)")
    agentOpinions: List[str] = Field(default_factory=list, description="Meinungen aller Agenten zur Balance-Bewertung")

class QualityReportSchema(BaseModel):
    driverIntegrity: List[DriverIntegrityFinding] = Field(default_factory=list, description="Integritätsbewertung für jeden Driver")
    averageSeverity: float = Field(..., description="Durchschnittlicher Severity Score")
    averageBalance: float = Field(..., description="Durchschnittlicher Balance Score")
    integrityRating: str = Field(..., description="Gesamtbewertung: 'N/A', 'NO', 'PARTIAL', 'LARGE' oder 'FULL'")


# -------------------------
# MASTER CREW MANAGER
# -------------------------

@CrewBase
class AppCrewManager:
    """
    Zentrale Klasse für alle Flows (DIC & SAC). 
    Liest einmalig die YAMLs ein und deckt alle Keys ab -> Keine KeyError-Gefahr!
    """
    
    agents_config = "config/agents.yaml"
    tasks_config = "config/tasks.yaml"

    # ==========================
    # AGENTS
    # ==========================
    @agent
    def architect(self, workspace_id: str = "") -> Agent:
        rag_tool = RagSearchTool()
        rag_tool.workspace_id = workspace_id
        
        list_tool = ListDocumentationPagesTool()
        list_tool.workspace_id = workspace_id
        
        read_tool = ReadDocumentationPageTool()
        read_tool.workspace_id = workspace_id
        
        return Agent(
            config=self.agents_config["architect"],  # type: ignore
            verbose=True, 
            llm=llm, 
            tools=[
                rag_tool,
                list_tool,
                read_tool
            ]
        ) # type: ignore

    @agent
    def developer(self, workspace_id: str = "") -> Agent:
        rag_tool = RagSearchTool()
        rag_tool.workspace_id = workspace_id
        
        list_tool = ListDocumentationPagesTool()
        list_tool.workspace_id = workspace_id
        
        read_tool = ReadDocumentationPageTool()
        read_tool.workspace_id = workspace_id
        
        return Agent(
            config=self.agents_config["developer"],  # type: ignore
            verbose=True, 
            llm=llm, 
            tools=[
                rag_tool,
                list_tool,
                read_tool
            ]
        ) # type: ignore

    @agent
    def customer(self, workspace_id: str = "") -> Agent:
        rag_tool = RagSearchTool()
        rag_tool.workspace_id = workspace_id
        
        list_tool = ListDocumentationPagesTool()
        list_tool.workspace_id = workspace_id
        
        read_tool = ReadDocumentationPageTool()
        read_tool.workspace_id = workspace_id
        
        return Agent(
            config=self.agents_config["customer"],  # type: ignore
            verbose=True, 
            llm=llm, 
            tools=[
                rag_tool,
                list_tool,
                read_tool
            ]
        ) # type: ignore

    @agent
    def transformer_agent(self) -> Agent:
        return Agent(config=self.agents_config["transformer_agent"], verbose=True, llm=llm) # type: ignore

    @agent
    def judge_agent(self) -> Agent:
        return Agent(config=self.agents_config["judge_agent"], verbose=True, llm=llm) # type: ignore

    # ==========================
    # TASKS: DIC
    # ==========================
    """ 
    @task
    def transform_task(self) -> Task:
        return Task(config=self.tasks_config["transform_task"]) # type: ignore """

    @task
    def transform_business_goals_task(self) -> Task:
        return Task(config=self.tasks_config["transform_business_goals_task"]) # type: ignore

    @task
    def transform_quality_attributes_to_driver_template_task(self) -> Task:
        return Task(
            config=self.tasks_config["transform_quality_attributes_to_driver_template_task"], # type: ignore
            output_pydantic=ArchitectureDriverListSchema
            )

    @task
    def matrix_sort_task(self) -> Task:
        return Task(config=self.tasks_config["matrix_sort_task"]) # type: ignore

    @task
    def check_quality_requirements_task(self) -> Task:
        return Task(
                    config=self.tasks_config["check_quality_requirements_task"], # type: ignore
                    output_pydantic=QualityReportSchema
                    )

    @task
    def judge_task(self) -> Task:
        return Task(config=self.tasks_config["judge_task"], output_pydantic=QualityReportSchema) # type: ignore


    # ==========================
    # FLOWS (Unsere Crews)
    # ==========================

    def quality_check_crew(self, workspace_id: str = "") -> Crew:
        """Checks quality requirements involving Architect, Dev, Customer & Judge."""
        return Crew(  # type: ignore
            agents=[
                self.architect(workspace_id),  # type: ignore
                self.developer(workspace_id),  # type: ignore
                self.customer(workspace_id),   # type: ignore
                self.judge_agent()             # type: ignore
            ],
            tasks=[
                self.check_quality_requirements_task(),  # type: ignore
                self.judge_task()                         # type: ignore
            ],
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )

    """ def adequacy_crew(self) -> Crew:
        ""Checks the suitability of the architecture/implementation based on drivers & system documentation.""
        return Crew(  # type: ignore
            agents=[
                self.architect(),  # type: ignore
                self.developer(),  # type: ignore
                self.customer()    # type: ignore
            ],
            tasks=[
                self.evaluate_architecture_adequacy_task(),   # type: ignore
                self.evaluate_implementation_adequacy_task(), # type: ignore
                self.evaluate_project_adequacy_task()         # type: ignore
            ],
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        ) """