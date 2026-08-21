import json
from crewai import Crew, Process

from crew import AppCrewManager
from services.progress_service import progress_service


class CrewService:
    """ async def simulate_stakeholder(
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
            ] """

    async def transform_business_goals(
        self,
        workspace_id: str,
        drivers: list
    ) -> list:
        """Transformiert Business Goals in Functional/Quality Requirements."""
        
        async def log(msg: str):
            await progress_service.publish(msg)

        await log("Business Goals Transformation: Crew Kite startet...")
        print(f"[CrewService] Transform business goals for workspace {workspace_id} | drivers={len(drivers)}")

        rate_mate = AppCrewManager()

        # Hole den transformer_agent
        agent = rate_mate.transformer_agent() # type: ignore

        # Hole die transform_business_goals_task
        task = rate_mate.transform_business_goals_task() # type: ignore
        task.agent = agent

        # Erstelle die Crew
        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )

        # Inject workspace_id in rag_search tool
        for a in crew.agents:
            for tool in getattr(a, "tools", []):
                if getattr(tool, "name", None) == "rag_search":
                    tool.workspace_id = workspace_id

        await log("Business Goals Transformation: Crew kickoff...")
        result = await crew.kickoff_async(
            inputs={
                "workspace_id": workspace_id,
                "drivers": json.dumps(drivers, indent=2, ensure_ascii=False)
            }
        )

        await log("Business Goals Transformation: Ergebnisse werden verarbeitet")
        print(f"[CrewService] Transform business goals result: {result}")

        # Parse das Ergebnis
        raw = getattr(result, "raw", str(result))

        # Säubere eventuelle Markdown-Formatierungen des LLMs
        if raw.startswith("```json"):
            raw = raw.replace("```json", "", 1)
        if raw.endswith("```"):
            raw = raw.rsplit("```", 1)[0]
        raw = raw.strip()

        try:
            data = json.loads(raw, strict=False)

            if isinstance(data, list):
                # Füge originalDriverId hinzu, um die Zuordnung zu behalten
                # Das LLM behält nun die ursprüngliche driverId bei (ohne Suffixe wie .FUNC, .QUAL)
                for item in data:
                    original_id = item.get("driverId", "")
                    # Entferne Suffixe wie .FUNC, .QUAL, .CONSTRAINT, falls vorhanden
                    # (das LLM sollte diese nicht hinzufügen, aber zur Sicherheit)
                    if original_id.endswith(".FUNC") or original_id.endswith(".QUAL") or original_id.endswith(".CONSTRAINT"):
                        base_id = original_id.rsplit(".", 1)[0]
                        item["originalDriverId"] = base_id
                    else:
                        # Die driverId ist bereits die ursprüngliche ID
                        item["originalDriverId"] = original_id
                
                await log(f"Business Goals Transformation: {len(data)} transformierte Drivers extrahiert")
                return data
            else:
                await log("Business Goals Transformation: Unerwartetes Format")
                return []

        except Exception as e:
            print(f"❌ Komplett-Crash beim Parsing: {str(e)}")
            await log(f"ERROR: Business Goals Transformation parsing failed: {str(e)}")
            return []

    async def transform_quality_attributes_to_driver_template(
        self,
        workspace_id: str,
        quality_requirements: list
    ) -> list:
        """Transformiert Quality Attributes ins Driver Template."""
        
        async def log(msg: str):
            await progress_service.publish(msg)

        await log("Quality Attributes to Driver Template Transformation: Crew Kite startet...")
        print("[CrewService] Transform quality attributes to driver template for workspace {workspace_id} | requirements={len(quality_requirements)}")

        rate_mate = AppCrewManager()

        # Hole den transformer_agent
        agent = rate_mate.transformer_agent() # type: ignore

        # Hole die transform_quality_attributes_to_driver_template_task
        task = rate_mate.transform_quality_attributes_to_driver_template_task() # type: ignore
        task.agent = agent

        # Erstelle die Crew
        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )

        # Inject workspace_id in rag_search tool
        for a in crew.agents:
            for tool in getattr(a, "tools", []):
                if getattr(tool, "name", None) == "rag_search":
                    tool.workspace_id = workspace_id

        await log("Quality Attributes to Driver Template Transformation: Crew kickoff...")
        result = await crew.kickoff_async(
            inputs={
                "workspace_id": workspace_id,
                "quality_requirements": json.dumps(quality_requirements, indent=2, ensure_ascii=False)
            }
        )

        await log("Quality Attributes to Driver Template Transformation: Ergebnisse werden verarbeitet")
        print(f"[CrewService] Transform quality attributes to driver template result: {result}")

        # Parse das Ergebnis
        raw = getattr(result, "raw", str(result))

        # Säubere eventuelle Markdown-Formatierungen des LLMs
        if raw.startswith("```json"):
            raw = raw.replace("```json", "", 1)
        if raw.endswith("```"):
            raw = raw.rsplit("```", 1)[0]
        raw = raw.strip()

        try:
            data = json.loads(raw, strict=False)

            if isinstance(data, list):
                # Füge originalDriverId hinzu, um die Zuordnung zu behalten
                for item in data:
                    original_id = item.get("driverId", "")
                    item["originalDriverId"] = original_id
                
                await log(f"Quality Attributes to Driver Template Transformation: {len(data)} transformierte Templates extrahiert")
                return data
            else:
                await log("Quality Attributes to Driver Template Transformation: Unerwartetes Format")
                return []

        except Exception as e:
            print(f"❌ Komplett-Crash beim Parsing: {str(e)}")
            await log(f"ERROR: Quality Attributes to Driver Template Transformation parsing failed: {str(e)}")
            return []
        