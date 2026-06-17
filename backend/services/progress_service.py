from collections import defaultdict
import asyncio


class ProgressService:

    def __init__(self):
        self.queues = defaultdict(asyncio.Queue)

    async def publish(
        self,
        workspace_id: str,
        message: str
    ):
        await self.queues[workspace_id].put(message)

    async def subscribe(
        self,
        workspace_id: str
    ) -> asyncio.Queue:
        return self.queues[workspace_id]


progress_service = ProgressService()