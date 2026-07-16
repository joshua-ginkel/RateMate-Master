import json
from crewai import Crew, Process

from crew import AppCrewManager
from services.progress_service import progress_service
from models.dic_model import Concern


class CrewService:
    async def simulate_stakeholder(
        self,
        role: str,
        repo_path: str,
        workspace_id: str,
        manual_concerns: list[str]
    ) -> list[Concern]:
        
        async def log(msg: str):
            await progress_service.publish(msg)

        await log(f"{role}: Analyse wird vorbereitet")
        rate_mate = AppCrewManager()
        
        # 1. Agent und Task über die Factories holen
        agent_factory = getattr(rate_mate, role, None)
        if agent_factory is None:
            raise ValueError(f"Unknown agent: {role}")

        await log(f"{role}: Agent wird erstellt")
        agent = agent_factory()

        task_map = {
            "architect": rate_mate.collect_doubts_architecture_task,  # type: ignore
            "developer": rate_mate.collect_doubts_implementation_task,  # type: ignore
            "external_validator": rate_mate.collect_doubts_project_task  # type: ignore
        }

        task_factory = task_map.get(role)
        if task_factory is None:
            raise ValueError(f"No task mapped for role: {role}")

        await log(f"{role}: Task wird vorbereitet")
        task = task_factory()
        task.agent = agent 

        # 2. Die isolierte Crew zusammenbauen
        isolated_crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )

        # 3. HIER DIE INJEKTION: Jetzt verpassen wir der isolierten Crew die ID!
        for a in isolated_crew.agents:
            for tool in getattr(a, "tools", []):
                if getattr(tool, "name", None) == "rag_search":
                    tool.workspace_id = workspace_id

        print("TASK AGENT:", task.agent)
        print("TASK OUTPUT:", task.output_json)

        await log("Kickoff for role: " + role)            
        result = await isolated_crew.kickoff_async(
            inputs={
                "repo_path": repo_path,
                "workspace_id": workspace_id,
                "manual_concerns": manual_concerns,
                "topic": "software architecture evaluation"
            }
        )
        
        await log(f"{role}: Analyse abgeschlossen")

        # ---------------------------------------------------------
        # SAFE OUTPUT PARSING (FIXED FOR PYDANTIC V2 NAMESPACE BUG)
        # ---------------------------------------------------------
        await log(f"{role}: Ergebnisse werden verarbeitet")
        
        pydantic_output = getattr(result, "pydantic", None)

        if pydantic_output:
            try:
                pydantic_list = getattr(pydantic_output, "punkte", [])
                if pydantic_list:
                    await log(f"{role}: {len(pydantic_list)} Concerns via Pydantic extrahiert")
                    
                    cleaned_concerns: list[Concern] = []
                    for item in pydantic_list:
                        title = getattr(item, "title", None) or getattr(item, "punkte", "untitled")
                        description = getattr(item, "description", None) or getattr(item, "beschreibung", "")
                        priority = getattr(item, "priority", None) or getattr(item, "prioritaet", "low")
                        
                        # Normalisiere Priorität: "critical" -> "high"
                        priority_str = str(priority).lower()
                        if priority_str in ["critical", "urgent"]:
                            priority_str = "high"
                        elif priority_str not in ["high", "medium", "low"]:
                            priority_str = "low"
                        
                        cleaned_concerns.append(Concern(
                            title=title,
                            description=description,
                            priority=priority_str
                        ))
                    return cleaned_concerns
                    
            except Exception as pydantic_err:
                print(f"⚠️ Pydantic-Direktauslesung fehlgeschlagen: {pydantic_err}")

        # Fallback über robustes JSON-Parsing
        raw = getattr(result, "raw", str(result))
        
        # Säubere eventuelle Markdown-Formatierungen des LLMs
        if raw.startswith("```json"):
            raw = raw.replace("```json", "", 1)
        if raw.endswith("```"):
            raw = raw.rsplit("```", 1)[0]
        raw = raw.strip()

        try:
            data = json.loads(raw, strict=False)
            
            if isinstance(data, dict):
                items = data.get("punkte") or data.get("concerns") or []
            elif isinstance(data, list):
                items = data
            else:
                items = []
            
            await log(f"{role}: {len(items)} Findings via JSON-Fallback gefunden")
            
            concerns: list[Concern] = []
            for item in items:
                if isinstance(item, dict):
                    priority_val = (item.get("priority") or "low").lower()
                    # Normalisiere Priorität: "critical" -> "high"
                    if priority_val in ["critical", "urgent"]:
                        priority_val = "high"
                    elif priority_val not in ["high", "medium", "low"]:
                        priority_val = "low"
                    
                    concerns.append(Concern(
                        title=item.get("title") or item.get("punkte") or "untitled",
                        description=item.get("description") or item.get("beschreibung") or "",
                        priority=priority_val
                    ))
            return concerns

        except Exception as e:
            print(f"❌ Komplett-Crash beim Parsing: {str(e)}")
            return [
                Concern(
                    title=f"Raw Analysis Output ({role})",
                    description=raw,
                    priority="medium"
                )
            ]