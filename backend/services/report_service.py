import json
import os
from datetime import datetime

REPORT_FOLDER = "reports"


class ReportService:

    def __init__(self):
        os.makedirs(
            REPORT_FOLDER,
            exist_ok=True
        )

    def save_report(
        self,
        workspace_id: str,
        results: list[dict]
    ):

        report = {
            "workspace_id": workspace_id,
            "generated_at": datetime.utcnow().isoformat(),
            "results": results
        }

        report_path = os.path.join(
            REPORT_FOLDER,
            f"{workspace_id}.json"
        )

        with open(
            report_path,
            "w",
            encoding="utf-8"
        ) as file:
            json.dump(
                report,
                file,
                indent=2,
                ensure_ascii=False
            )

    def load_report(
        self,
        workspace_id: str
    ):

        report_path = os.path.join(
            REPORT_FOLDER,
            f"{workspace_id}.json"
        )

        if not os.path.exists(report_path):
            raise FileNotFoundError(
                "Report not found"
            )

        with open(
            report_path,
            "r",
            encoding="utf-8"
        ) as file:
            return json.load(file)