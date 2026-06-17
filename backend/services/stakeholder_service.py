# services/stakeholder_service.py

from data.stakeholders import STAKEHOLDERS


class StakeholderService:

    def get_all(self):
        return STAKEHOLDERS

    def exists(self, stakeholder_id: str) -> bool:
        return any(
            stakeholder["id"] == stakeholder_id
            for stakeholder in STAKEHOLDERS
        )

    def get_name(self, stakeholder_id: str) -> str | None:
        stakeholder = next(
            (
                s
                for s in STAKEHOLDERS
                if s["id"] == stakeholder_id
            ),
            None
        )

        if stakeholder:
            return stakeholder["name"]

        return None