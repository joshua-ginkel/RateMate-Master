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
    supporter: str = Field(
        "",
        description="Unterstützende Rolle für den Treiber; kann leer bleiben und später manuell ergänzt werden."
    )
    sponsor: str = Field(
        "",
        description="Finanziell verantwortliche Rolle für den Treiber; kann leer bleiben und später manuell ergänzt werden."
    )
    author: str = Field(
        "",
        description="Person, die den Treiber niedergeschrieben hat; kann leer bleiben und später manuell ergänzt werden."
    )
    inspector: str = Field(
        "",
        description="Person, die die Architektur im Hinblick auf diesen Treiber bewertet hat; kann leer bleiben und später manuell ergänzt werden."
    )
    priority: str = Field(
        "Medium", 
        description="Prioritätsstufe: 'High', 'Medium' oder 'Low'. Verwende KEINE anderen Werte wie 'critical', 'urgent' usw."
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


class DriverSolutionTemplate(BaseModel):
    driverName: str = Field(..., description="Name des Architekturtreibers")
    driverId: str = Field(..., description="Eindeutige ID des Treibers")
    steps: list[str] = Field(default_factory=list, description="Sequenz von Schritten zur Lösung")
    relatedDesignDecisions: list[str] = Field(default_factory=list, description="Damit verbundene Design-Entscheidungen")
    prosOpportunities: list[str] = Field(default_factory=list, description="Vorteile und Chancen")
    consRisks: list[str] = Field(default_factory=list, description="Nachteile und Risiken")
    assumptionsQuantifications: list[str] = Field(default_factory=list, description="Annahmen und Quantifizierungen")
    tradeOffs: list[str] = Field(default_factory=list, description="Kompromisse (Trade-offs)")
    relevantCodePassages: list[str] = Field(default_factory=list, description="Relevante Codepassagen zur Lösung")
    solutionAdequacy: str = Field(..., description="Bewertung: 'NO', 'PARTIAL', 'FULL' Solution Adequacy")
    adequacyNotes: str = Field(..., description="Begründung der Bewertung")