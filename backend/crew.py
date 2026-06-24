import os
import json
from typing import List
from pydantic import BaseModel, Field

from crewai import Agent, Crew, Process, Task
from crewai.project import CrewBase, agent, task # HINWEIS: @crew wird nicht mehr importiert!
from crewai.agents.agent_builder.base_agent import BaseAgent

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
    priority: str = Field("Medium", description="Priority level: 'High', 'Medium', or 'Low'.")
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


# -------------------------
# MASTER CREW MANAGER
# -------------------------
@CrewBase
class AppCrewManager:
    """
    Zentrale Klasse für alle Flows. 
    Liest einmalig die YAMLs ein und deckt alle Keys ab -> Keine KeyErrors mehr!
    """
    agents_config = "config/agents.yaml"
    tasks_config = "config/tasks.yaml"

    # ==========================
    # AGENTS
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
    # TASKS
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
    def task_transform(self) -> Task:
        return Task(config=self.tasks_config["task_transform"]) # type: ignore

    @task
    def task_judge(self) -> Task:
        return Task(config=self.tasks_config["task_judge"], output_pydantic=ArchitectureDriverListSchema) # type: ignore

    # ==========================
    # FLOWS (Unsere Crews)
    # ==========================
    # Hier definieren wir gezielt, welche Agenten/Tasks zusammenarbeiten, 
    # ohne dass CrewAI alle auf einmal in einen Topf wirft.

    # ==========================
    # FLOWS (Unsere Crews)
    # ==========================
    # Hier definieren wir gezielt, welche Agenten/Tasks zusammenarbeiten, 
    # ohne dass CrewAI alle auf einmal in einen Topf wirft.

    def simulation_crew(self) -> Crew:
        return Crew(
            agents=[self.architect(), # type: ignore
                    self.developer(), # type: ignore
                    self.external_validator()], # type: ignore
            tasks=[self.collect_doubts_architecture_task(), # type: ignore
                   self.collect_doubts_implementation_task(), # type: ignore
                   self.collect_doubts_project_task()], # type: ignore
            process=Process.sequential,
            verbose=True
        )

    def driver_crew(self) -> Crew:
        return Crew(
            # Hier greifen wir nun sauber auf die YAML-basierten Agenten/Tasks von oben zu
            agents=[self.transformer_agent(), # type: ignore
                    self.judge_agent()], # type: ignore
            tasks=[self.task_transform(), # type: ignore
                   self.task_judge()], # type: ignore
            process=Process.sequential,
            verbose=True
        )