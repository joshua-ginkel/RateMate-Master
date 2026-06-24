import asyncio


class ProgressService:

    def __init__(self):
        self.subscribers: list[asyncio.Queue[str]] = []

    async def publish(
        self,
        message: str
    ):
        for queue in self.subscribers.copy():
            await queue.put(message)

    async def subscribe(
        self
    ) -> asyncio.Queue[str]:

        queue: asyncio.Queue[str] = asyncio.Queue()

        self.subscribers.append(queue)

        return queue

    def unsubscribe(
        self,
        queue: asyncio.Queue[str]
    ):
        if queue in self.subscribers:
            self.subscribers.remove(queue)


progress_service = ProgressService()