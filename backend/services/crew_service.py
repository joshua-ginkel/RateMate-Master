import json
import os
from pathlib import Path
from typing import List, Any, Union

from crew import AppCrewManager
from crewai import Crew, Process
from crewai.crews.crew_output import CrewOutput
from crewai.types.streaming import CrewStreamingOutput  # Import-Pfad korrigiert


class CrewService:
    """
    Service class to manage and execute CrewAI crews.
    """

    def __init__(self):
        self.app_crew_manager = AppCrewManager()

    async def transform_business_goals(self, workspace_id: str, drivers: list) -> list:
        """
        Transform business goals into functional/quality requirements.
        """
        # Prepare the input for the task
        drivers_json = json.dumps(drivers, ensure_ascii=False, indent=2)
        
        # Create the crew
        crew = Crew(  # type: ignore
            agents=[
                self.app_crew_manager.transformer_agent(),  # type: ignore
            ],
            tasks=[
                self.app_crew_manager.transform_business_goals_task(),  # type: ignore
            ],
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )
        
        # Run the crew
        result = await crew.kickoff_async(
            inputs={
                "drivers": drivers_json
            }
        )
        
        # Parse the result
        try:
            # Extract string from CrewOutput or CrewStreamingOutput
            if isinstance(result, CrewOutput):
                result_str = result.raw
            elif isinstance(result, CrewStreamingOutput):
                result_str = str(result)
            else:
                result_str = str(result)
            
            result_json = json.loads(result_str)
            return result_json
        except json.JSONDecodeError:
            # If the result is not JSON, return it as a string
            if isinstance(result, CrewOutput):
                result_str = result.raw
            elif isinstance(result, CrewStreamingOutput):
                result_str = str(result)
            else:
                result_str = str(result)
            return [{"transformedText": result_str, "targetColumn": "functionalRequirements"}]

    async def transform_quality_attributes_to_driver_template(self, workspace_id: str, quality_requirements: list) -> list:
        """
        Transform quality requirements into architecture driver templates.
        """
        # Prepare the input for the task
        quality_requirements_json = json.dumps(quality_requirements, ensure_ascii=False, indent=2)
        
        # Create the crew
        crew = Crew(  # type: ignore
            agents=[
                self.app_crew_manager.transformer_agent(),  # type: ignore
            ],
            tasks=[
                self.app_crew_manager.transform_quality_attributes_to_driver_template_task(),  # type: ignore
            ],
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )
        
        # Run the crew
        result = await crew.kickoff_async(
            inputs={
                "quality_requirements": quality_requirements_json
            }
        )
        
        # Parse the result
        try:
            # Extract string from CrewOutput or CrewStreamingOutput
            if isinstance(result, CrewOutput):
                result_str = result.raw
            elif isinstance(result, CrewStreamingOutput):
                result_str = str(result)
            else:
                result_str = str(result)
            
            result_json = json.loads(result_str)
            return result_json
        except json.JSONDecodeError:
            # If the result is not JSON, return it as a string
            if isinstance(result, CrewOutput):
                result_str = result.raw
            elif isinstance(result, CrewStreamingOutput):
                result_str = str(result)
            else:
                result_str = str(result)
            return [{"driverName": "Unknown", "driverId": "AD.UNKNOWN", "steps": result_str}]

    async def run_quality_check(self, workspace_id: str, requirements_list: list, driver_templates: list | None = None) -> dict:
        """
        Run the quality check crew to analyze requirements and return integrity ratings.
        """
        # Prepare the input for the task
        print(f"[CrewService] Workspace ID: {workspace_id}")
        print(f"[CrewService] Requirements list: {json.dumps(requirements_list, ensure_ascii=False, indent=2)}")
        if driver_templates:
            print(f"[CrewService] Driver templates: {len(driver_templates)} templates received")
        requirements_list_json = json.dumps(requirements_list, ensure_ascii=False, indent=2)
        
        # Create the crew
        crew = self.app_crew_manager.quality_check_crew(workspace_id)  # type: ignore
        
        # Run the crew
        result = await crew.kickoff_async(
            inputs={
                "workspace_id": workspace_id,
                "requirements_list": requirements_list_json,
                "driver_templates": json.dumps(driver_templates, ensure_ascii=False, indent=2) if driver_templates else "[]"
            }
        )
        
        # Extract string from CrewOutput or CrewStreamingOutput
        if isinstance(result, CrewOutput):
            result_str = result.raw
        elif isinstance(result, CrewStreamingOutput):
            result_str = str(result)
        else:
            result_str = str(result)
        
        # Parse as JSON
        try:
            result_json = json.loads(result_str) if result_str else {}
            
            # Ensure all required fields are present
            # Use 'drivers' if 'driverIntegrity' is missing (backward compatibility)
            if "driverIntegrity" not in result_json and "drivers" in result_json:
                # Convert drivers to driverIntegrity
                result_json["driverIntegrity"] = result_json.pop("drivers")
            
            # Ensure averageSeverity and averageBalance are present
            if "averageSeverity" not in result_json:
                result_json["averageSeverity"] = 0.0
            if "averageBalance" not in result_json:
                result_json["averageBalance"] = 0.0
            
            # Recalculate averages from driverIntegrity if not present or invalid
            driver_integrity = result_json.get("driverIntegrity", [])
            if driver_integrity:
                total_severity = sum(f.get("severity", 0) for f in driver_integrity)
                total_balance = sum(f.get("balance", 0) for f in driver_integrity)
                avg_severity = total_severity / len(driver_integrity)
                avg_balance = total_balance / len(driver_integrity)
                
                result_json["averageSeverity"] = avg_severity
                result_json["averageBalance"] = avg_balance
            
            # Calculate integrity rating if not present or update if present
            if "integrityRating" not in result_json:
                avg_severity = result_json.get("averageSeverity", 0.0)
                avg_balance = result_json.get("averageBalance", 0.0)
                product = avg_severity * avg_balance
                
                if product >= 13:
                    result_json["integrityRating"] = "FULL"
                elif product >= 9:
                    result_json["integrityRating"] = "LARGE"
                elif product >= 5:
                    result_json["integrityRating"] = "PARTIAL"
                else:
                    result_json["integrityRating"] = "NO"
            
            return result_json
        except json.JSONDecodeError:
            # If not JSON, return empty structure
            return {
                "driverIntegrity": [],
                "averageSeverity": 0.0,
                "averageBalance": 0.0,
                "integrityRating": "N/A"
            }

    async def matrix_sort(self, workspace_id: str, drivers: list) -> list:
        """
        Sort drivers into matrix columns based on their content.
        """
        # Prepare the input for the task
        drivers_json = json.dumps(drivers, ensure_ascii=False, indent=2)
        
        # Create the crew
        crew = Crew(  # type: ignore
            agents=[
                self.app_crew_manager.transformer_agent(),  # type: ignore
            ],
            tasks=[
                self.app_crew_manager.matrix_sort_task(),  # type: ignore
            ],
            process=Process.sequential,  # type: ignore
            verbose=True  # type: ignore
        )
        
        # Run the crew
        result = await crew.kickoff_async(
            inputs={
                "drivers": drivers_json
            }
        )
        
        # Parse the result
        try:
            if isinstance(result, CrewOutput):
                result_str = result.raw
            elif isinstance(result, CrewStreamingOutput):
                result_str = str(result)
            else:
                result_str = str(result)
            
            cleaned_str = result_str.strip()
            if cleaned_str.startswith("```"):
                lines = cleaned_str.splitlines()
                if lines[0].startswith("```"):
                    lines = lines[1:]
                if lines and lines[-1].startswith("```"):
                    lines = lines[:-1]
                cleaned_str = "\n".join(lines).strip()

            # Try to parse as JSON
            result_json = json.loads(cleaned_str)
            
            # If it's a single object, wrap in list
            if isinstance(result_json, dict):
                return [result_json]
            
            # If it's already a list, return as is
            if isinstance(result_json, list):
                return result_json
            
            return []
        except json.JSONDecodeError as e:
            # Falls es fehlschlägt, loggen wir den Fehler jetzt, statt ihn zu verschlucken!
            print(f"[ERROR] JSONDecodeError: {e} | Raw Output was: {result_str}")
            return []