from dotenv import load_dotenv

# WICHTIG: load_dotenv() MUSS als allererstes ausgeführt werden, 
# noch VOR den Imports der eigenen API-Router!
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Jetzt sind die Umgebungsvariablen im System und die Router können sicher geladen werden
from api.repository import (
    router as repository_router
)

""" from api.stakeholders import (
        router as stakeholder_router
    ) """

from api.dic import (
    router as dic_router
)

from api.reports import (
    router as reports_router
)

from api.progress_stream import (
    router as progress_router
)

app = FastAPI(
    title="Architecture Evaluation Backend",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(repository_router)
""" app.include_router(stakeholder_router) """
app.include_router(dic_router)
app.include_router(reports_router)
app.include_router(progress_router)


@app.get("/")
async def root():
    return {
        "application": "Architecture Evaluation Backend",
        "version": "1.0.0",
        "status": "running"
    }


@app.get("/health")
async def health():
    return {
        "status": "UP"
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )