import logging
import os
from typing import Any
import litellm

logger = logging.getLogger(__name__)

_PHOENIX_INSTRUMENTED = False


def configure_phoenix() -> Any | None:
    """Configure Phoenix tracing for CrewAI, LLMs, and RAG."""
    global _PHOENIX_INSTRUMENTED

    endpoint = (
        os.getenv("PHOENIX_COLLECTOR_ENDPOINT")
        or os.getenv("PHOENIX_ENDPOINT")
        or "http://localhost:6006/v1/traces"
    )

    if not endpoint.endswith("/v1/traces") and not endpoint.endswith(":4317"):
        endpoint = endpoint.rstrip("/") + "/v1/traces"

    project_name = os.getenv("PHOENIX_PROJECT_NAME") or "ratemate"

    try:
        from phoenix.otel import register
        from openinference.instrumentation.crewai import CrewAIInstrumentor
        from openinference.instrumentation.langchain import LangChainInstrumentor
        from openinference.instrumentation.openai import OpenAIInstrumentor
    except ImportError as exc:
        logger.warning("Phoenix tracing dependencies missing: %s", exc)
        return None

    if _PHOENIX_INSTRUMENTED:
        return None

    tracer_provider = register(
        endpoint=endpoint,
        project_name=project_name,
        set_global_tracer_provider=True,
        verbose=False,
    )

    # CrewAI-spezifischer Instrumentor (erzeugt Agent & Task Spans)
    CrewAIInstrumentor().instrument(tracer_provider=tracer_provider)
    LangChainInstrumentor().instrument(tracer_provider=tracer_provider)
    OpenAIInstrumentor().instrument(tracer_provider=tracer_provider)

    # LiteLLM OpenTelemetry Callback für CrewAI
    litellm.callbacks = ["otel"]

    _PHOENIX_INSTRUMENTED = True
    logger.info("Phoenix tracing fully initialized for CrewAI project=%s", project_name)

    return tracer_provider