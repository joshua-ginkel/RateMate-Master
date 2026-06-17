import json
from typing import List

from crew import RateMate
from models.dic_model import Concern


class CrewService:

    async def simulate_stakeholder(
        self,
        role: str,
        repo_path: str,
        workspace_id: str,
        manual_concerns: list[str]
    ) -> list[Concern]:

        rate_mate = RateMate()

        agent_factory = getattr(rate_mate, role, None)
        if agent_factory is None:
            raise ValueError(f"Unknown agent: {role}")

        agent = agent_factory()

        task_map = {
            "architect": rate_mate.collect_doubts_architecture_task,  # type: ignore
            "developer": rate_mate.collect_doubts_implementation_task,  # type: ignore
            "external_validator": rate_mate.collect_doubts_project_task  # type: ignore
        }

        task_factory = task_map.get(role)
        if task_factory is None:
            raise ValueError(f"No task mapped for role: {role}")

        task = task_factory()

        crew = RateMate().crew()

        isolated_crew = crew.__class__(
            agents=[agent],
            tasks=[task],
            process=crew.process,
            verbose=True
        )

        print("TASK AGENT:", task.agent)
        print("TASK OUTPUT:", task.output_json)

        result = await isolated_crew.kickoff_async(
            inputs={
                "repo_path": repo_path,
                "workspace_id": workspace_id,
                "manual_concerns": manual_concerns,
                "topic": "software architecture evaluation"
            }
        )

        # -----------------------------
        # SAFE OUTPUT PARSING WITH LOGS
        # -----------------------------
        raw = getattr(result, "raw", None)
        if raw is None:
            raw = str(result)

        print("\n" + "="*50)
        print(f"🔍 DEBUG PARSING FOR ROLE: {role}")
        print("="*50)
        print("1. RAW LLM OUTPUT:")
        print(raw)
        print("-" * 50)

        try:
            data = json.loads(raw)
            print(f"2. PARSED JSON TYPE: {type(data)}")
            print(f"   CONTENT: {data}")
            print("-" * 50)

            # Unterstützt verschiedene LLM-Formate
            if isinstance(data, dict):
                items = data.get("punkte") or data.get("concerns") or []
                print(f"3. DETECTED DICT. Extracted items using keys ('punkte'/'concerns'): {items}")
            elif isinstance(data, list):
                items = data
                print(f"3. DETECTED LIST. Total items: {len(items)}")
            else:
                items = []
                print(f"3. UNKNOWN JSON STRUCTURE: Neither dict nor list.")

            print("-" * 50)
            print(f"4. PROCESSING {len(items)} ITEMS FOR CONCERN MODELS...")
            
            concerns: list[Concern] = []
            for i, item in enumerate(items):
                is_dict = isinstance(item, dict)
                print(f"   -> Item [{i}] is dict? {is_dict} | Content: {item}")
                
                if is_dict:
                    concern_obj = Concern(
                        title=item.get("title") or item.get("punkte") or "untitled",
                        description=item.get("description") or item.get("beschreibung") or "",
                        priority=(item.get("priority") or item.get("prioritaet") or "LOW").lower()
                    )
                    concerns.append(concern_obj)

            print("-" * 50)
            print(f"🚀 FINAL RECONSTRUCTED CONCERNS COUNT: {len(concerns)}")
            print("="*50 + "\n")

            return concerns

        except Exception as e:
            print(f"❌ JSON PARSING CRASHED: {str(e)}")
            print("="*50 + "\n")
            return [
                Concern(
                    title="unparsed_output",
                    description=raw,
                    priority="medium"
                )
            ]