import os
import json
import re
from pathlib import Path
import traceback
from typing import Optional, List, Dict, Any
from crewai import Crew, Process
from crew import AppCrewManager
from services.sac.utils import log_progress
from services.rag_service import rag_service

WORKSPACES_DIR = "./workspaces"

class SACEvaluator:
    async def evaluate_sac(self, workspace_id: str, stakeholders: Optional[List] = None) -> Dict[str, Any]:
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        repo_path = os.path.join(workspace_path, "repository")
        drivers_json_path = os.path.join(workspace_path, "architecture_drivers.json")
        
        print(f"[SAC] repo_path: {repo_path}")
        
        if not os.path.exists(drivers_json_path):
            raise FileNotFoundError("iSAQB-Treiber fehlen! Bitte lade die DIC-JSON-Datei hoch oder durchlaufe den DIC-Schritt.")

        with open(drivers_json_path, "r") as f:
            drivers_content = f.read()

        manager: AppCrewManager = AppCrewManager()
        
        inputs = {
            "workspace_id": workspace_id,
            "repo_path": repo_path,
            "architecture_drivers": drivers_content,
            "topic": "Solution Adequacy"
        }
        
        architect_notes = ""
        developer_notes = ""
        external_validator_notes = ""
        
        if stakeholders:
            simulated_ids = [s.id for s in stakeholders if s.mode == "simulated"]
            print(f"[SAC] Simulated stakeholders: {simulated_ids}")
            
            for stakeholder in stakeholders:
                if stakeholder.mode != "simulated":
                    continue
                    
                role = stakeholder.id
                await log_progress(f"SAC-Evaluierung: Start AI-agent für Rolle '{role}'...")
                
                agent_factory = getattr(manager, role, None)
                if agent_factory is None:
                    print(f"[SAC] Unknown agent: {role}")
                    continue
                    
                agent = agent_factory()
                
                task_map = {
                    "architect": manager.evaluate_architecture_adequacy_task,  # type: ignore
                    "developer": manager.evaluate_implementation_adequacy_task,  # type: ignore
                    "external_validator": manager.evaluate_project_adequacy_task  # type: ignore
                }
                
                task_factory = task_map.get(role)
                if task_factory is None:
                    print(f"[SAC] No task mapped for role: {role}")
                    continue
                    
                task = task_factory()
                
                isolated_crew = Crew(
                    agents=[agent],
                    tasks=[task],
                    process=Process.sequential,
                    verbose=True
                )
                
                for a in isolated_crew.agents:
                    for tool in getattr(a, "tools", []):
                        if getattr(tool, "name", None) == "rag_search":
                            tool.workspace_id = workspace_id
                result = await isolated_crew.kickoff_async(inputs=inputs)
                print(result)
                raw_output = getattr(result, "raw", "")
                
                if role == "architect":
                    architect_notes = raw_output
                elif role == "developer":
                    developer_notes = raw_output
                elif role == "external_validator":
                    external_validator_notes = raw_output
                
                await log_progress(f"SAC-Evaluierung: Agent für Rolle '{role}' abgeschlossen.")
        else:
            crew = manager.adequacy_crew() # type: ignore
            result = crew.kickoff(inputs=inputs)
            
            adequacy_task_output = next(
                (task for task in result.tasks_output if task.name == "evaluate_architecture_adequacy_task"), 
                None
            )
            final_notes = adequacy_task_output.raw if adequacy_task_output else result.raw

            architect_notes = final_notes
            developer_notes = result.tasks_output[1].raw if len(result.tasks_output) > 1 else ""
            external_validator_notes = result.tasks_output[2].raw if len(result.tasks_output) > 2 else ""
            
        return {
            "architect_notes": architect_notes,
            "developer_notes": developer_notes,
            "external_validator_notes": external_validator_notes
        }

    async def evaluate_driver_solutions(self, workspace_id: str, stakeholders: Optional[List] = None, driver_index: int = 0, feedback: Optional[str] = None) -> Dict[str, Any]:
        print("\n" + "="*80)
        print(f"[EVALUATOR] evaluate_driver_solutions START")
        print(f"[EVALUATOR] workspace_id: {workspace_id}")
        print(f"[EVALUATOR] driver_index: {driver_index}")
        print(f"[EVALUATOR] feedback: {feedback}")
        print(f"[EVALUATOR] stakeholders: {stakeholders}")
        print("="*80)
        
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        repo_path = os.path.join(workspace_path, "repository")
        drivers_json_path = os.path.join(workspace_path, "architecture_drivers.json")
        
        print(f"[EVALUATOR] workspace_path: {workspace_path}")
        print(f"[EVALUATOR] repo_path: {repo_path}")
        print(f"[EVALUATOR] drivers_json_path: {drivers_json_path}")
        
        # Prüfe, ob repo_path existiert
        if not os.path.exists(repo_path):
            print(f"[EVALUATOR] WARNING: repo_path existiert nicht: {repo_path}")
            print(f"[EVALUATOR] Verfügbare Verzeichnisse in workspace_path: {os.listdir(workspace_path) if os.path.exists(workspace_path) else 'workspace_path existiert nicht'}")
        
        if not os.path.exists(drivers_json_path):
            raise FileNotFoundError("iSAQB-Treiber fehlen! Bitte lade die DIC-JSON-Datei hoch oder durchlaufe den DIC-Schritt.")

        with open(drivers_json_path, "r") as f:
            drivers_data = json.load(f)
        
        print(f"[EVALUATOR] drivers_data loaded: {type(drivers_data)}")
        
        # Handle both dict with "drivers" key and direct list format
        if isinstance(drivers_data, dict):
            drivers_list = drivers_data.get("drivers", [])
        elif isinstance(drivers_data, list):
            drivers_list = drivers_data
        else:
            drivers_list = []
        
        print(f"[EVALUATOR] drivers_list length: {len(drivers_list)}")
        
        priority_order = {"high": 0, "medium": 1, "low": 2}
        
        for d in drivers_list:
            priority_val = (d.get("priority") or "medium").lower()
            if priority_val in ["critical", "urgent"]:
                d["priority"] = "high"
            elif priority_val not in ["high", "medium", "low"]:
                d["priority"] = "medium"
        drivers_list.sort(key=lambda d: priority_order.get(d.get("priority"), 1))
        
        print(f"[EVALUATOR] drivers_list sorted by priority")
        
        if driver_index >= len(drivers_list):
            print(f"[EVALUATOR] driver_index >= len(drivers_list), returning empty result")
            return {
                "driver_solutions": [],
                "completed": True,
                "current_driver_index": driver_index,
                "total_drivers": len(drivers_list)
            }
        
        current_driver = drivers_list[driver_index]
        print(f"[EVALUATOR] current_driver: {current_driver.get('driverName')}")
        drivers_content = json.dumps({"drivers": [current_driver]}, ensure_ascii=False)
        print(f"[EVALUATOR] drivers_content length: {len(drivers_content)}")

        manager: AppCrewManager = AppCrewManager()
        driver_solutions = []
        
        if driver_index == 0 and stakeholders:
            simulated_ids = [s.id for s in stakeholders if s.mode == "simulated"]
            print(f"[SAC] Simulated stakeholders for driver solutions: {simulated_ids}")
            
            for stakeholder in stakeholders:
                if stakeholder.mode != "simulated":
                    continue
                    
                role = stakeholder.id
                await log_progress(f"Driver Solution Evaluation: Start AI-agent für Rolle '{role}' (Treiber {driver_index + 1}/{len(drivers_list)})...")
                
                agent_factory = getattr(manager, role, None)
                if agent_factory is None:
                    print(f"[SAC] Unknown agent: {role}")
                    continue
                    
                agent = agent_factory()
                task_factory = manager.evaluate_driver_solutions_task  # type: ignore
                task = task_factory()
                task.agent = agent
                
                isolated_crew = Crew(
                    agents=[agent],
                    tasks=[task],
                    process=Process.sequential,
                    verbose=True
                )
                
                for a in isolated_crew.agents:
                    for tool in getattr(a, "tools", []):
                        if getattr(tool, "name", None) == "rag_search":
                            tool.workspace_id = workspace_id
                
                inputs = {
                    "workspace_id": workspace_id,
                    "repo_path": repo_path,
                    "architecture_drivers": drivers_content,
                    "topic": "Driver Solution Evaluation"
                }
                
                print(f"[EVALUATOR] Calling isolated_crew.kickoff_async for role '{role}'...")
                print(f"[EVALUATOR] inputs keys: {inputs.keys()}")
                print(f"[EVALUATOR] architecture_drivers length: {len(drivers_content)}")
                
                # Feedback hinzufügen, wenn vorhanden
                if feedback:
                    inputs["feedback"] = feedback
                
                result = await isolated_crew.kickoff_async(inputs=inputs)
                
                print(f"[EVALUATOR] result received for role '{role}'")
                print(f"[EVALUATOR] result type: {type(result)}")
                print(f"[EVALUATOR] result.raw: {getattr(result, 'raw', 'N/A')[:200]}...")
                
                pydantic_output = getattr(result, "pydantic", None)
                if pydantic_output and hasattr(pydantic_output, "driver_solutions"):
                    solutions = [s.model_dump() for s in pydantic_output.driver_solutions]
                    print(f"[EVALUATOR] pydantic solutions: {len(solutions)}")
                    driver_solutions.extend(solutions)
                else:
                    raw = getattr(result, "raw", "{}")
                    print(f"[EVALUATOR] no pydantic output, trying to parse raw JSON...")
                    json_match = re.search(r"(\{.*\"driver_solutions\".*\})", raw, re.DOTALL)
                    if json_match:
                        parsed = json.loads(json_match.group(1), strict=False)
                        solutions = parsed.get("driver_solutions", [])
                        print(f"[EVALUATOR] parsed solutions: {len(solutions)}")
                        driver_solutions.extend(solutions)
                    else:
                        print(f"[EVALUATOR] WARNING: No driver_solutions found in raw output!")
                
                await log_progress(f"Driver Solution Evaluation: Agent für Rolle '{role}' abgeschlossen.")
        else:
            role = "judge_agent"
            await log_progress(f"Driver Solution Evaluation: Start AI-agent für Rolle '{role}' (Treiber {driver_index + 1}/{len(drivers_list)})...")
            
            agent_factory = getattr(manager, role, None)
            if agent_factory is None:
                print(f"[SAC] Unknown agent: {role}")
                raise ValueError(f"Unbekannter Agent: {role}")
            
            agent = agent_factory()
            task_factory = manager.evaluate_driver_solutions_task  # type: ignore
            task = task_factory()
            task.agent = agent  # Assign agent to task
            
            isolated_crew = Crew(
                agents=[agent],
                tasks=[task],
                process=Process.sequential,
                verbose=True
            )
            
            for a in isolated_crew.agents:
                for tool in getattr(a, "tools", []):
                    if getattr(tool, "name", None) == "rag_search":
                        tool.workspace_id = workspace_id
            
            inputs = {
                "workspace_id": workspace_id,
                "repo_path": repo_path,
                "architecture_drivers": drivers_content,
                "topic": "Driver Solution Evaluation"
            }
            
            print(f"[EVALUATOR] Calling isolated_crew.kickoff_async for judge_agent...")
            print(f"[EVALUATOR] inputs keys: {inputs.keys()}")
            print(f"[EVALUATOR] architecture_drivers length: {len(drivers_content)}")
            
            # Feedback hinzufügen, wenn vorhanden
            if feedback:
                inputs["feedback"] = feedback
            
            result = await isolated_crew.kickoff_async(inputs=inputs)
            
            print(f"[EVALUATOR] result received for judge_agent")
            print(f"[EVALUATOR] result type: {type(result)}")
            print(f"[EVALUATOR] result.raw: {getattr(result, 'raw', 'N/A')[:200]}...")
            
            pydantic_output = getattr(result, "pydantic", None)
            if pydantic_output and hasattr(pydantic_output, "driver_solutions"):
                solutions = [s.model_dump() for s in pydantic_output.driver_solutions]
                print(f"[EVALUATOR] pydantic solutions: {len(solutions)}")
                driver_solutions.extend(solutions)
            else:
                raw = getattr(result, "raw", "{}")
                print(f"[EVALUATOR] no pydantic output, trying to parse raw JSON...")
                json_match = re.search(r"(\{.*\"driver_solutions\".*\})", raw, re.DOTALL)
                if json_match:
                    parsed = json.loads(json_match.group(1), strict=False)
                    solutions = parsed.get("driver_solutions", [])
                    print(f"[EVALUATOR] parsed solutions: {len(solutions)}")
                    driver_solutions.extend(solutions)
                else:
                    print(f"[EVALUATOR] WARNING: No driver_solutions found in raw output!")
            
            await log_progress(f"Driver Solution Evaluation: Agent für Rolle '{role}' abgeschlossen.")
        
        completed = (driver_index + 1) >= len(drivers_list)
        print(f"[EVALUATOR] completed: {completed}")
        print(f"[EVALUATOR] total driver_solutions: {len(driver_solutions)}")
        print("="*80 + "\n")
        
        return {
            "driver_solutions": driver_solutions,
            "completed": completed,
            "current_driver_index": driver_index,
            "total_drivers": len(drivers_list)
        }

    async def chat(self, workspace_id: str, question: str) -> str:
        """Chat-Method mit RAG-Unterstützung für Code- und Dokumentationssuche."""
        from tools.rag_search_tool import RagSearchTool, RetrievalService
        from crewai import Crew, Process
        from crew import AppCrewManager
        
        # RAG-Tool initialisieren (wird auch im Agenten verwendet)
        rag_tool = RagSearchTool()
        rag_tool.workspace_id = workspace_id
        
        # Retrieval-Service für async-Suche
        retrieval = RetrievalService()
        
        # RAG-Suche durchführen (async-fähig)
        try:
            # Zuerst im Repository suchen
            repo_docs = retrieval.search(workspace_id=workspace_id, query=f"Repository: {question}")
            repo_result = ""
            if repo_docs:
                for doc in repo_docs:
                    repo_result += f"FILE:\n{doc.metadata.get('file_path', 'unknown')}\n\nCONTENT:\n{doc.page_content}\n\n---\n\n"
            if not repo_result:
                repo_result = f"Keine relevanten Code-Segmente für die Anfrage '{question}' im Repository gefunden."
            
            # Dann in der Dokumentation suchen (falls vorhanden)
            docs_path = Path(f"workspaces/{workspace_id}/uploads")
            doc_result = ""
            if docs_path.exists():
                doc_files = list(docs_path.glob("*.html")) + list(docs_path.glob("*.pdf"))
                if doc_files:
                    doc_docs = retrieval.search(workspace_id=workspace_id, query=f"Dokumentation: {question}")
                    if doc_docs:
                        for doc in doc_docs:
                            doc_result += f"FILE:\n{doc.metadata.get('file_path', 'unknown')}\n\nCONTENT:\n{doc.page_content}\n\n---\n\n"
                    if not doc_result:
                        doc_result = f"Keine relevanten Code-Segmente für die Anfrage '{question}' in der Dokumentation gefunden."
            
            # Kontext zusammenstellen
            context_parts = []
            if repo_result and "Keine relevanten Code-Segmente" not in repo_result:
                context_parts.append(f"CODE-SUCHE ERGEBNIS:\n{repo_result}")
            if doc_result and "Keine relevanten Code-Segmente" not in doc_result:
                context_parts.append(f"DOKUMENTATION SUCHE ERGEBNIS:\n{doc_result}")
            
            context = "\n\n".join(context_parts) if context_parts else "Keine relevanten Informationen gefunden."
            
            # LLM-Anfrage mit Kontext und Tool-Zugriff
            manager = AppCrewManager()
            agent = manager.architect()  # type: ignore
            
            # RAG-Tool zum Agenten hinzufügen (wiederverwenden)
            if not hasattr(agent, "tools"):
                agent.tools = []
            agent.tools.append(rag_tool)
            
            prompt = f"""
            Du bist ein erfahrener Software-Architekt. Beantworte die folgende Frage basierend auf dem bereitgestellten Kontext aus dem Code-Repository und der Dokumentation.

            FRAGE:
            {question}

            KONTEXT (Code und Dokumentation):
            {context}

            ANWEISUNG:
            - Wenn der Kontext relevant ist, beantworte die Frage präzise und fundiert.
            - Wenn der Kontext nicht ausreicht, nutze das RAG-Tool für eine weitere Suche.
            - Zitiere relevante Code-Ausschnitte oder Dokumentationsstellen.
            - Halte dich knapp und fachlich präzise.
            """
            
            task = manager.evaluate_architecture_adequacy_task()  # type: ignore
            task.agent = agent
            task.description = prompt
            
            isolated_crew = Crew(
                agents=[agent],
                tasks=[task],
                process=Process.sequential,
                verbose=False
            )
            
            inputs = {
                "workspace_id": workspace_id,
                "repo_path": f"workspaces/{workspace_id}/repository",
                "architecture_drivers": "",
                "topic": "Chat Q&A"
            }
            
            result = await isolated_crew.kickoff_async(inputs=inputs)
            return getattr(result, "raw", "Ich konnte keine Antwort generieren.")
            
        except Exception as e:
            return f"Fehler bei der Chat-Anfrage: {str(e)}"

    async def identify_architecture_decisions(self, workspace_id: str) -> Dict[str, Any]:
        """Identifiziert Architektur-Entscheidungen im System."""
        print("\n" + "="*80)
        print(f"[EVALUATOR] identify_architecture_decisions START")
        print(f"[EVALUATOR] workspace_id: {workspace_id}")
        print("="*80)
        
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        repo_path = os.path.join(workspace_path, "repository")
        
        print(f"[EVALUATOR] workspace_path: {workspace_path}")
        print(f"[EVALUATOR] repo_path: {repo_path}")
        
        if not os.path.exists(repo_path):
            print(f"[EVALUATOR] WARNING: repo_path existiert nicht: {repo_path}")
            return {
                "decisions": [],
                "total_decisions": 0
            }
        
        manager: AppCrewManager = AppCrewManager()
        decisions = []
        
        # Architekt-Agent für die Aufgabe verwenden
        manager: AppCrewManager = AppCrewManager()
        task = manager.identify_architecture_decisions_task()  # type: ignore
        
        # RAG-Tool mit workspace_id initialisieren
        for tool in getattr(task, "tools", []):
            if getattr(tool, "name", None) == "rag_search":
                tool.workspace_id = workspace_id
        
        isolated_crew = Crew(
            agents=[manager.architect()],  # type: ignore
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        
        inputs = {
            "workspace_id": workspace_id,
            "repo_path": repo_path,
            "topic": "Identify Architecture Decisions"
        }
        
        print(f"[EVALUATOR] Calling isolated_crew.kickoff_async...")
        
        result = await isolated_crew.kickoff_async(inputs=inputs)
        
        print(f"[EVALUATOR] result received")
        print(f"[EVALUATOR] result type: {type(result)}")
        
        pydantic_output = getattr(result, "pydantic", None)
        if pydantic_output and hasattr(pydantic_output, "decisions"):
            decisions = [d.model_dump() for d in pydantic_output.decisions]
            print(f"[EVALUATOR] pydantic decisions: {len(decisions)}")
        else:
            raw = getattr(result, "raw", "[]")
            print(f"[EVALUATOR] no pydantic output, trying to parse raw JSON...")
            json_match = re.search(r"(\{.*\"decisions\".*\})", raw, re.DOTALL)
            if json_match:
                parsed = json.loads(json_match.group(1), strict=False)
                decisions = parsed.get("decisions", [])
                print(f"[EVALUATOR] parsed decisions: {len(decisions)}")
            else:
                print(f"[EVALUATOR] WARNING: No decisions found in raw output!")
        
        print(f"[EVALUATOR] total decisions: {len(decisions)}")
        print("="*80 + "\n")
        
        # Konvertiere Listen zu Strings für consequences und andere Felder
        for decision in decisions:
            if isinstance(decision.get("consequences"), list):
                decision["consequences"] = " | ".join(str(x) for x in decision["consequences"])
            if isinstance(decision.get("context"), list):
                decision["context"] = " | ".join(str(x) for x in decision["context"])
            if isinstance(decision.get("description"), list):
                decision["description"] = " | ".join(str(x) for x in decision["description"])
            if isinstance(decision.get("title"), list):
                decision["title"] = " | ".join(str(x) for x in decision["title"])
        
        return {
            "decisions": decisions,
            "total_decisions": len(decisions)
        }

    async def transform_business_goals(self, workspace_id: str, drivers: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Transformiert Business Goals in Functional/Quality Requirements."""
        print("\n" + "="*80)
        print(f"[EVALUATOR] transform_business_goals START")
        print(f"[EVALUATOR] workspace_id: {workspace_id}")
        print(f"[EVALUATOR] drivers count: {len(drivers)}")
        print("="*80)
        
        workspace_path = os.path.join(WORKSPACES_DIR, workspace_id)
        repo_path = os.path.join(workspace_path, "repository")
        drivers_json_path = os.path.join(workspace_path, "architecture_drivers.json")
        
        # Filtere nur Business Goals Treiber
        business_goals = [d for d in drivers if d.get("driverName", "").lower().startswith("business")]
        print(f"[EVALUATOR] business goals found: {len(business_goals)}")
        
        if not business_goals:
            print("[EVALUATOR] WARNING: No business goals found in drivers")
            return {
                "transformed_drivers": [],
                "total_transformed": 0
            }
        
        drivers_content = json.dumps({"drivers": business_goals}, ensure_ascii=False)
        
        # Lade Dokumentation in RAG-Service
        docs_path = Path(os.path.join(workspace_path, "uploads"))
        if docs_path.exists():
            doc_files = list(docs_path.glob("*.pdf")) + list(docs_path.glob("*.html"))
            if doc_files:
                print(f"[EVALUATOR] Found {len(doc_files)} documentation files, preparing RAG...")
                for doc_file in doc_files:
                    print(f"[EVALUATOR] Preparing documentation: {doc_file}")
                    await self.prepare_documentation(workspace_id, doc_file)
        
        manager: AppCrewManager = AppCrewManager()
        
        try:
            # Transformer Agent und Task verwenden
            agent = manager.transformer()  # type: ignore
            task = manager.transform_business_goals_task()  # type: ignore
            
            # RAG-Tool zum Agenten hinzufügen
            if not hasattr(agent, "tools"):
                agent.tools = []
            
            rag_tool = manager.rag_tool(workspace_id)  # type: ignore
            agent.tools.append(rag_tool)
            
            inputs = {
                "workspace_id": workspace_id,
                "repo_path": repo_path,
                "architecture_drivers": drivers_content,
                "topic": "Transform Business Goals to Functional/Quality Requirements"
            }
            
            isolated_crew = Crew(
                agents=[agent],
                tasks=[task],
                process=Process.sequential,
                verbose=True
            )
            
            result = await isolated_crew.kickoff_async(inputs=inputs)
            raw_output = getattr(result, "raw", "[]")
            
            print(f"[EVALUATOR] raw output length: {len(raw_output)}")
            
            # Versuche Pydantic Output zu parsen
            pydantic_output = None
            try:
                # Versuche, den Output als JSON zu parsen
                if raw_output.startswith("["):
                    parsed = json.loads(raw_output)
                    if isinstance(parsed, list):
                        pydantic_output = parsed
            except json.JSONDecodeError:
                print("[EVALUATOR] WARNING: Could not parse raw output as JSON")
            
            transformed_drivers = []
            if pydantic_output:
                transformed_drivers = pydantic_output
            else:
                # Fallback: versuche, JSON im Raw Output zu finden
                json_match = re.search(r"(\{.*\})", raw_output, re.DOTALL)
                if json_match:
                    try:
                        transformed_drivers = json.loads(json_match.group(1))
                    except json.JSONDecodeError:
                        print("[EVALUATOR] WARNING: Could not parse transformed drivers from raw output")
            
            print(f"[EVALUATOR] transformed drivers count: {len(transformed_drivers)}")
            print("="*80 + "\n")
            
            return {
                "transformed_drivers": transformed_drivers,
                "total_transformed": len(transformed_drivers)
            }
            
        except Exception as e:
            print("\n" + "="*50 + " CRITICAL ERROR " + "="*50)
            traceback.print_exc()
            print("="*124 + "\n")
            raise e

    async def prepare_documentation(self, workspace_id: str, doc_path: Path):
        """Lädt die Dokumentation in den RAG-Service."""
        print("\n" + "="*80)
        print(f"[EVALUATOR] prepare_documentation START")
        print(f"[EVALUATOR] workspace_id: {workspace_id}")
        print(f"[EVALUATOR] doc_path: {doc_path}")
        print("="*80)
        
        try:
            await rag_service.prepare_documentation(workspace_id, doc_path)
            print("[EVALUATOR] prepare_documentation completed successfully")
            print("="*80 + "\n")
        except Exception as e:
            print("\n" + "="*50 + " CRITICAL ERROR " + "="*50)
            print(f"[EVALUATOR] Error in prepare_documentation: {str(e)}")
            import traceback
            traceback.print_exc()
            print("="*124 + "\n")
            raise e