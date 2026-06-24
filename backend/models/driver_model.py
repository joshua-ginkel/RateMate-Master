from pydantic import BaseModel, Field


class ArchitectureDriverSchema(BaseModel):
    driverName: str = Field(
        ..., 
        description="Kurzer, prägnanter Name des Qualitätstreibers (z.B. 'Skalierbarkeit bei Lastspitzen')."
    )
    driverId: str = Field(
        ..., 
        description="Eindeutige ID nach dem Muster 'AD.[NUMMER].[KATEGORIE]', z.B. 'AD.01.PERF'."
    )
    status: str = Field(
        "Draft", 
        description="Aktueller Status des Treibers, z.B. 'Draft' oder 'Realized'."
    )
    priority: str = Field(
        "Medium", 
        description="Prioritätsstufe: 'High', 'Medium' oder 'Low'."
    )
    environment: str = Field(
        ..., 
        description="Ausführlicher Text, der den Zustand des Systems während des Szenarios beschreibt (z.B. 'Normalbetrieb', 'Überlast')."
    )
    environmentQuantification: str = Field(
        "", 
        description="Konkrete Metriken oder Bedingungen für die Umgebung (z.B. 'CPU-Auslastung > 80%')."
    )
    stimulus: str = Field(
        ..., 
        description="Das Ereignis, das das Qualitätsszenario auslöst (z.B. 'Benutzer lädt großen Bericht herunter')."
    )
    stimulusQuantification: str = Field(
        "", 
        description="Messbare Werte für den Auslöser, falls zutreffend (z.B. '500 gleichzeitige API-Anfragen')."
    )
    response: str = Field(
        ..., 
        description="Wie das System auf den Stimulus reagieren soll."
    )
    responseQuantification: str = Field(
        ..., 
        description="Harte, messbare Zielmetriken für die Reaktion (z.B. 'Antwortzeit < 1s' oder 'Fehlerrate bleibt bei 0%')."
    )
    
    
class ArchitectureDriverListSchema(BaseModel):
    drivers: list[ArchitectureDriverSchema] = Field(
        default_factory=list,
        description="Die vollständige Liste aller formatierten und orthogonalisierten iSAQB-Architekturtreiber."
    )