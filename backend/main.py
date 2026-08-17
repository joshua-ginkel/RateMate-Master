from dotenv import load_dotenv

from phoenix_tracing import configure_phoenix
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.repository import (
    router as repository_router
)

""" from api.dic import (
    router as dic_router
) """

from api.workspace import (
    router as workspace_router
)

from api.reports import (
    router as reports_router
)

from api.progress_stream import (
    router as progress_router
)

from api.sac import (
    router as sac_router
)

# 1. Phoenix initialisieren
configure_phoenix()

# 2. FastAPI App erstellen
app = FastAPI(title="Architecture Evaluation Backend", version="1.0.0")

# 3. Middleware hinzufügen
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 4. Alle Router einbinden
app.include_router(repository_router)
""" app.include_router(dic_router) """
app.include_router(workspace_router)
app.include_router(reports_router)
app.include_router(progress_router)
app.include_router(sac_router)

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