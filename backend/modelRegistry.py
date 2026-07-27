import os
from functools import lru_cache
from crewai import LLM
from langchain_openai import OpenAIEmbeddings
from pydantic import SecretStr 

class ModelRegistry:
    FHGENIE_BASE_URL = "https://fhgenie.fraunhofer.de/v1"
    TEXT_LLM = "Qwen/Qwen3-Coder-Next-FP8"
    EMBEDDING = "BAAI/bge-m3"


# =========================
# LLM (Native CrewAI)
# =========================

@lru_cache(maxsize=8)
def get_text_llm():
    api_key = os.getenv("FH_GENIE_API_KEY")
    
    if not api_key:
        raise ValueError("❌ FH_GENIE_API_KEY fehlt in den Umgebungsvariablen!")

    # LiteLLM Absicherung für das Routing
    os.environ["OPENAI_API_KEY"] = api_key
    os.environ["OPENAI_API_BASE"] = ModelRegistry.FHGENIE_BASE_URL

    return LLM(
        model=f"openai/{ModelRegistry.TEXT_LLM}", 
        base_url=ModelRegistry.FHGENIE_BASE_URL,
        api_key=api_key,
        timeout=120,
        max_tokens=16384,  # Begrenze die Antwort-Länge
        temperature=0.1    # Reduziere Temperatur für fokussiertere Antworten
    )


# =========================
# EMBEDDINGS (FhGenie)
# =========================

@lru_cache(maxsize=2)
def get_embeddings():
    api_key = os.getenv("FH_GENIE_API_KEY")

    if not api_key:
        raise ValueError("❌ FH_GENIE_API_KEY fehlt beim Initialisieren der Embeddings!")

    return OpenAIEmbeddings(
        model=ModelRegistry.EMBEDDING,
        base_url=ModelRegistry.FHGENIE_BASE_URL,
        api_key=SecretStr(api_key)
    )