from services.progress_service import progress_service

async def log_progress(message: str):
    print(message)
    await progress_service.publish(message)