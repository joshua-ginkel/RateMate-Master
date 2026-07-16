import json
import os
from typing import List
from pydantic import BaseModel, Field

# Importiere unseren neuen zentralen Manager
from crew import AppCrewManager
from models.driver_model import ArchitectureDriverSchema
from services.progress_service import progress_service


class ArchitectureDriverService:
    async def generate_drivers_from_concerns(
        self, 
        workspace_id: str, 
        manual_concerns: list, 
        simulated_concerns: list) -> list:
        async def log(msg: str):
            await progress_service.publish(msg)

        if not manual_concerns and not simulated_concerns:
            await log("Driver-pipeline: No concerns provided. Aborting.")
            return []

        await log(
            f"Driver-pipeline: Received {len(manual_concerns)} manual and {len(simulated_concerns)} simulated concerns"
        )
        await log("Driver-pipeline: Starting CrewAI transformation")

        try:
            # 1. Driver Crew über den zentralen Manager holen
            await log("Pipeline: Initializing Software Architecture Methodologist Crew...")
            crew_instance = AppCrewManager().driver_crew() # type: ignore
            
            for agent in getattr(crew_instance, "agents", []):
                for tool in getattr(agent, "tools", []):
                    if getattr(tool, "name", None) == "rag_search":
                        tool.workspace_id = workspace_id
            inputs={
                    "manual_concerns": json.dumps(manual_concerns, indent=2, ensure_ascii=False),
                    "simulated_concerns": json.dumps(simulated_concerns, indent=2, ensure_ascii=False)
                }
            
            # 2. kickoff_async mit BEIDEN Input-Quellen befeuern
            await log("Pipeline: Agents started. Analysing stakeholder-concerns via LLM...")
            
            result = await crew_instance.kickoff_async(
                inputs=inputs
            )
            
            await log("Pipeline: LLM-generation successfully completed. Starting extraction...")

            # 3. Typensicheres Parsen der Pydantic-Ausgabe aus dem Resultat
            pydantic_output = getattr(result, "pydantic", None)
            if pydantic_output and hasattr(pydantic_output, "drivers"):
                await log("Pipeline: Extracting structured iSAQB data...")
                drivers_list = getattr(pydantic_output, "drivers", [])
                
                await log(f"Pipeline: {len(drivers_list)} Architecture drivers successfully extracted.")
                drivers = [driver.model_dump() for driver in drivers_list]
                # Sort by priority: High > Medium > Low
                priority_order = {"high": 0, "medium": 1, "low": 2}
                # Normalisiere Priorität: "critical" -> "high"
                for d in drivers:
                    priority_val = (d.get("priority") or "").lower()
                    if priority_val in ["critical", "urgent"]:
                        d["priority"] = "high"
                    elif priority_val not in ["high", "medium", "low"]:
                        d["priority"] = "low"
                drivers.sort(key=lambda d: priority_order.get(d.get("priority"), 1))
                self.persist_drivers(workspace_id, drivers)
                await log("Pipeline: Architecture drivers persisted in workspace.")
                return drivers
            
            # ABSICHERUNG: Fallback über rohen Text mit Regex-Reinigung
            await log("Pipeline: Pydantic-Parsing failed. Extracting JSON via Regex-Fallback from raw text...")
            raw_output = getattr(result, "raw", str(result))
            
            # Thought-Blöcke entfernen (z.B. "Thought: I need to start by...", "I need to start by...", Code-Blöcke)
            import re
            # Entfernt Thought-Zeilen
            cleaned_raw = re.sub(r"Thought:[^\n]*\n?", "", raw_output, flags=re.IGNORECASE)
            # Entfernt Code-Blöcke mit json
            cleaned_raw = re.sub(r"```json[\s\S]*?```", "", cleaned_raw)
            cleaned_raw = re.sub(r"```[\s\S]*?```", "", cleaned_raw)
            # Entfernt Zeilen, die mit "I need to start by..." oder ähnlichen Thought-Phrasen beginnen
            cleaned_raw = re.sub(r"^\s*(I need to|Let me|I'll|First|Second|Next|STEP \d+:)[^\n]*\n?", "", cleaned_raw, flags=re.MULTILINE | re.IGNORECASE)
            
            # Regex sucht nach allem, was zwischen { und } oder [ und ] steht, und ignoriert ```json
            json_match = re.search(r"(\{.*\}|\[.*\])", cleaned_raw, re.DOTALL)
            
            if json_match:
                cleaned_json_string = json_match.group(1)
                parsed_data = json.loads(cleaned_json_string, strict=False)
                drivers_list = parsed_data.get("drivers", []) if isinstance(parsed_data, dict) else parsed_data
                
                await log(f"Pipeline: {len(drivers_list)} Architecture drivers via Fallback-Parser extrahiert.")
                # Sort by priority: High > Medium > Low
                priority_order = {"high": 0, "medium": 1, "low": 2}
                # Normalisiere Priorität: "critical" -> "high"
                for d in drivers_list:
                    priority_val = (d.get("priority") or "").lower()
                    if priority_val in ["critical", "urgent"]:
                        d["priority"] = "high"
                    elif priority_val not in ["high", "medium", "low"]:
                        d["priority"] = "low"
                drivers_list.sort(key=lambda d: priority_order.get(d.get("priority"), 1))
                self.persist_drivers(workspace_id, drivers_list)
                await log("Pipeline: Architecture drivers persisted in workspace.")
                return drivers_list
            else:
                raise ValueError("No valid JSON structure found in raw LLM output.")

        except json.JSONDecodeError as je:
            error_msg = f"JSON-Parsing fehlgeschlagen: Malformed LLM Output ({str(je)})"
            await log(f"Pipeline-Error: {error_msg}")
            return []
            
        except Exception as e:
            await log(f"Pipeline-Error: {str(e)}")
            return []

    def persist_drivers(self, workspace_id: str, drivers: list):
        normalized_drivers = [
            ArchitectureDriverSchema.model_validate(driver).model_dump()
            for driver in drivers
        ]

        workspace_dir = os.path.join("workspaces", workspace_id)
        os.makedirs(workspace_dir, exist_ok=True)

        drivers_path = os.path.join(workspace_dir, "architecture_drivers.json")
        with open(drivers_path, "w", encoding="utf-8") as file_handle:
            json.dump({"drivers": normalized_drivers}, file_handle, ensure_ascii=False, indent=2)

        return normalized_drivers