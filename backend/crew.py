import os
from typing import List
from pydantic import BaseModel, Field

from crewai import Agent, Crew, Process, Task
from crewai.project import CrewBase, agent, crew, task
from crewai.agents.agent_builder.base_agent import BaseAgent

from tools.local_repo_tools import LocalListFilesTool, LocalReadFileTool
from tools.rag_search_tool import RagSearchTool
from models.concern_model import Concern
from modelRegistry import get_text_llm


# -------------------------
# LLM
# -------------------------

llm = get_text_llm()


class DoubtResultList(BaseModel):
    punkte: List[Concern] = Field(
        default_factory=list,
        description="The complete list of architectural, implementation, or project-level doubts and concerns found."
    )


# -------------------------
# CREW
# -------------------------

@CrewBase
class RateMate:

    agents_config = "config/agents.yaml"
    tasks_config = "config/tasks.yaml"

    agents: list[BaseAgent]
    tasks: list[Task]

    # -------------------------
    # AGENTS
    # -------------------------

    @agent
    def architect(self) -> Agent:
        return Agent(
            config=self.agents_config["architect"],  # type: ignore
            verbose=True,
            llm=llm,
            tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()],
        )

    @agent
    def developer(self) -> Agent:
        return Agent(
            config=self.agents_config["developer"],  # type: ignore
            verbose=True,
            llm=llm,
            tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()],
        )

    @agent
    def external_validator(self) -> Agent:
        return Agent(
            config=self.agents_config["external_validator"],  # type: ignore
            verbose=True,
            llm=llm,
            tools=[RagSearchTool(), LocalListFilesTool(), LocalReadFileTool()],
        )

    # -------------------------
    # TASKS
    # -------------------------

    # -------------------------
    # TASKS
    # -------------------------

    @task
    def collect_doubts_architecture_task(self) -> Task:
        return Task(
            config=self.tasks_config["collect_doubts_architecture_task"],  # type: ignore
            output_pydantic=DoubtResultList,
        )

    @task
    def collect_doubts_implementation_task(self) -> Task:
        return Task(
            config=self.tasks_config["collect_doubts_implementation_task"],  # type: ignore
            output_pydantic=DoubtResultList,
        )

    @task
    def collect_doubts_project_task(self) -> Task:
        return Task(
            config=self.tasks_config["collect_doubts_project_task"],  # type: ignore
            context=[
                self.collect_doubts_architecture_task(),  # type: ignore
                self.collect_doubts_implementation_task()  # type: ignore
            ],
            output_pydantic=DoubtResultList,
        )
        
    # -------------------------
    # CREW
    # -------------------------

    @crew
    def crew(self) -> Crew:
        return Crew(
            agents=self.agents,
            tasks=self.tasks,
            process=Process.sequential,
            verbose=True,
        )