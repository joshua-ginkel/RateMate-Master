import json
from typing import List
from pydantic import BaseModel, Field

# Importiere unseren neuen zentralen Manager
from crew import AppCrewManager
from services.progress_service import progress_service


class ArchitectureDriverService:
    async def generate_drivers_from_concerns(self, manual_concerns: list, simulated_concerns: list) -> list:
        async def log(msg: str):
            await progress_service.publish(msg)

        print("\n========== 1. RAW BACKEND RECEIVE ==========")
        try:
            print("MANUAL CONCERNS:", manual_concerns)
            print("SIMULATED CONCERNS:", simulated_concerns)
        except Exception as e:
            print("Fehler beim Loggen des Requests:", e)
        print("============================================\n")
        if not manual_concerns and not simulated_concerns:
            return []

        await log("Architekturtreiber-Pipeline: Starte CrewAI-Transformation")

        try:
            # 1. Driver Crew über den zentralen Manager holen
            crew_instance = AppCrewManager().driver_crew() # type: ignore
            
            inputs={
                    "manual_concerns": json.dumps(manual_concerns, indent=2, ensure_ascii=False),
                    "simulated_concerns": json.dumps(simulated_concerns, indent=2, ensure_ascii=False)
                }
            print("\n========== 2. CREW KICKOFF INPUTS ==========")
            print(json.dumps(inputs, indent=2, default=str))
            print("============================================\n")
            # 2. kickoff_async mit BEIDEN Input-Quellen befeuern
            result = await crew_instance.kickoff_async(
                inputs=inputs
            )
            
            await log("Architekturtreiber-Pipeline: Transformation abgeschlossen")

            # 3. Typensicheres Parsen der Pydantic-Ausgabe aus dem Resultat
            pydantic_output = getattr(result, "pydantic", None)
            if pydantic_output and hasattr(pydantic_output, "drivers"):
                drivers_list = getattr(pydantic_output, "drivers", [])
                return [driver.model_dump() for driver in drivers_list]
            
            # Fallback über rohen Text mit Aushebelung der Newline-Problematik
            raw_output = getattr(result, "raw", str(result))
            parsed_data = json.loads(raw_output, strict=False)
            return parsed_data.get("drivers", [])

        except Exception as e:
            print(f"Error in Driver Pipeline: {e}")
            await log(f"Fehler in der Pipeline: {str(e)}")
            return []