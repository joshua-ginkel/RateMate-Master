import os
import sys
import traceback
from models.dic_model import (
    DICSimulationRequest,
    DICSimulationResponse,
    DICResult
)
from services.crew_service import CrewService
from services.report_service import ReportService
from services.progress_service import progress_service
from services.dic.architecture_driver_service import ArchitectureDriverService

class DICService:
    def __init__(self):
        self.crew_service = CrewService()
        self.report_service = ReportService()
        self.driver_service = ArchitectureDriverService()

    async def _log(self, msg: str):
        """Hilfsmethode für das Logging via Progress-Service."""
        await progress_service.publish(msg)

    async def simulate_dic(self, request: DICSimulationRequest) -> DICSimulationResponse:
        await self._log("DIC simulation started")    
        print(f"[DIC] Simulation started for workspace {request.workspace_id}, stakeholders={len(request.stakeholders)}")
        
        for i, s in enumerate(request.stakeholders):
            print(f"[DIC]   Stakeholder {i+1}: role={s.role}, mode={s.mode}, manual_concerns={s.manual_concerns}")
        
        if not request.stakeholders:
            await self._log("ERROR: No stakeholders provided")
            raise ValueError("No stakeholders provided. Please provide at least one stakeholder to simulate.")

        workspace_path = os.path.join(
            "workspaces",
            request.workspace_id,
            "repository"
        )

        if not os.path.exists(workspace_path):
            await self._log("ERROR: Workspace not found")
            raise FileNotFoundError("Workspace not found")

        results = []

        try:
            for stakeholder in request.stakeholders:
                await self._log(f"DIC-Simulation: Start AI-agent for role '{stakeholder.role}'...")
                
                concerns = await self.crew_service.simulate_stakeholder(
                    role=stakeholder.role,
                    repo_path=workspace_path,
                    workspace_id=request.workspace_id,
                    manual_concerns=stakeholder.manual_concerns
                )

                results.append(
                    DICResult(
                        stakeholder=stakeholder.role,
                        concerns=concerns
                    )
                )
            
            await self._log("DIC-Simulation: AI-agent completed successfully.")
            print(f"[DIC] Simulation finished with {len(results)} stakeholder result set")

            # Report speichern
            self.report_service.save_report(
                request.workspace_id,
                [r.model_dump() for r in results]
            )
            
            await self._log("DIC-Simulation: Results saved successfully in workspace.")

            return DICSimulationResponse(
                workspace_id=request.workspace_id,
                results=results
            )

        except Exception as ex:
            await self._log(f"ERROR: DIC-simulation failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex

    async def generate_drivers(self, workspace_id: str, manual_concerns: list, simulated_concerns: list) -> list:
        await self._log("Driver-pipeline: POST-request received")
        print(f"[DIC] Generate drivers for workspace {workspace_id} | manual={len(manual_concerns)} simulated={len(simulated_concerns)}")

        try:
            drivers = await self.driver_service.generate_drivers_from_concerns(
                workspace_id=workspace_id,
                manual_concerns=manual_concerns,
                simulated_concerns=simulated_concerns
            )
            
            await self._log(f"Driver-pipeline: {len(drivers)} architecture drivers successfully sent to the frontend")
            print(f"[DIC] Generated {len(drivers)} architecture drivers")
            
            return drivers
            
        except Exception as ex:
            await self._log(f"ERROR: Driver-generation failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex

    async def update_drivers(self, workspace_id: str, drivers: list) -> list:
        workspace_path = os.path.join("workspaces", workspace_id)
        if not os.path.exists(workspace_path):
            raise FileNotFoundError("Workspace not found")

        try:
            await self._log(f"Driver-pipeline: Saving {len(drivers)} edited architecture drivers")
            
            saved_drivers = self.driver_service.persist_drivers(
                workspace_id=workspace_id,
                drivers=[driver.model_dump() for driver in drivers]
            )
            await self._log("Driver-pipeline: Edited architecture drivers persisted successfully")

            return saved_drivers
            
        except Exception as ex:
            await self._log(f"ERROR: Saving drivers failed: {str(ex)}")
            traceback.print_exc(file=sys.stdout)
            raise ex