import asyncio

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from services.progress_service import progress_service


router = APIRouter(
    prefix="/api/progress",
    tags=["Progress"]
)


@router.get("/{workspace_id}")
async def progress_stream(
    workspace_id: str,
    request: Request
):

    async def event_generator():

        queue = await progress_service.subscribe(
            workspace_id
        )

        while True:

            # Browser geschlossen?
            if await request.is_disconnected():
                break

            try:
                message = await asyncio.wait_for(
                    queue.get(),
                    timeout=15
                )

                yield (
                    f"data: {message}\n\n"
                )

            except asyncio.TimeoutError:
                # Keep-Alive für SSE
                yield ": keepalive\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )