import { useMemo, useState } from "react";
import type { DragEvent } from "react";
import {
  evaluateDriverSolutions,
  evaluateWorkspace,
  getWorkspaceDrivers,
  updateArchitectureDrivers,
  uploadWorkspaceFiles,
} from "./services/api";
import {
  AgentSelection,
  DriverList,
  DriverMatrix,
  FindingsPanel,
  IntegrityRatingPanel,
  JudgePanel,
  SectionCard,
  UploadTile,
} from "./features/driver-integrity/components";
import { styles } from "./features/driver-integrity/styles";
import type { AgentId, DriverArea, DriverCard, DriverColumn, Finding, IntegrityRating, JudgeInsight, JudgePatch } from "./features/driver-integrity/types";
import { backendToCard, cardToBackend, suggestIntegrityRating } from "./features/driver-integrity/utils";
import {
  applyJudgePatches,
  askStructuredFindings,
  askTransformerForBusinessGoals,
  askTransformerForQualityTemplates,
  suggestJudgePatches,
  synthesizeJudgeInsights,
  transformBusinessGoalsToRequirements,
} from "./features/driver-integrity/agentApi";

function App() {
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [driversFile, setDriversFile] = useState<File | null>(null);
  const [documentationFile, setDocumentationFile] = useState<File | null>(null);

  const [cards, setCards] = useState<DriverCard[]>([]);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);

  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [judgeInsights, setJudgeInsights] = useState<JudgeInsight[]>([]);
  const [judgePatches, setJudgePatches] = useState<JudgePatch[]>([]);
  const [hasJudgeRun, setHasJudgeRun] = useState(false);
  const [integrityRating, setIntegrityRating] = useState<IntegrityRating>("N/A");

  const [status, setStatus] = useState("Bereit.");
  const [busy, setBusy] = useState(false);

  const severityStats = useMemo(() => {
    return {
      high: findings.filter((item) => item.severity === "high").length,
      medium: findings.filter((item) => item.severity === "medium").length,
      low: findings.filter((item) => item.severity === "low").length,
    };
  }, [findings]);

  const ensureWorkspace = (): boolean => {
    if (!workspaceId) {
      setStatus("Bitte laden Sie zuerst die Driver-Datei hoch.");
      return false;
    }
    return true;
  };

  const persistCards = async (nextCards: DriverCard[]) => {
    if (!workspaceId) return;
    try {
      await updateArchitectureDrivers(workspaceId, nextCards.map(cardToBackend));
    } catch (error) {
      console.warn("Failed to persist cards:", error);
      setStatus("Warnung: Driver konnten nicht gespeichert werden (Backend nicht erreichbar).");
      // Nicht blockieren, wenn Persistenz fehlschlägt
    }
  };

  const cardsInList = useMemo(() => cards.filter((c) => c.column === "list"), [cards]);
  const cardsInMatrix = useMemo(() => cards.filter((c) => c.column !== "list"), [cards]);

  const resetReviewState = () => {
    setFindings([]);
    setJudgeInsights([]);
    setJudgePatches([]);
    setHasJudgeRun(false);
    setIntegrityRating("N/A");
  };

  const onDragStart = (event: DragEvent<HTMLElement>, cardId: string) => {
    setDraggingCardId(cardId);
  };

  const onDragEnd = () => {
    setDraggingCardId(null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>, toColumn: DriverColumn) => {
    event.preventDefault();
    if (!draggingCardId) return;
    
    // Card aus dem einzigen State finden
    const card = cards.find((c) => c.id === draggingCardId);
    if (!card) return;
    
    // Wenn die Card bereits in der Ziel-Spalte ist, nichts tun
    if (card.column === toColumn) {
      setDraggingCardId(null);
      return;
    }
    
    // Card aktualisieren
    const updatedCard = { ...card, column: toColumn };
    
    // Card im State aktualisieren
    const updatedCards = cards.map((c) =>
      c.id === draggingCardId ? updatedCard : c
    );
    setCards(updatedCards);
    persistCards(updatedCards);
    
    setDraggingCardId(null);
  };





  const onDriversUpload = async (file: File) => {
    if (!file) return;

    // Generiere Workspace-ID, wenn noch nicht vorhanden
    let currentWorkspaceId = workspaceId;
    if (!currentWorkspaceId) {
      currentWorkspaceId = `ws_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
      setWorkspaceId(currentWorkspaceId);
    }

    setBusy(true);
    setStatus("Lade Driver-JSON hoch...");

    try {
      await uploadWorkspaceFiles(currentWorkspaceId, undefined, file);
      const mapped = (await getWorkspaceDrivers(currentWorkspaceId)).map((driver) => backendToCard(driver, "list"));
      console.log("Upload result:", mapped.length, "drivers", mapped);
      setCards(mapped);
      resetReviewState();
      setStatus(`${mapped.length} Driver importiert.`);
    } catch (error) {
      setStatus(`Fehler beim Driver-Upload: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const onDocumentationUpload = async (file: File) => {
    if (!file) return;

    // Generiere Workspace-ID, wenn noch nicht vorhanden
    let currentWorkspaceId = workspaceId;
    if (!currentWorkspaceId) {
      currentWorkspaceId = `ws_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
      setWorkspaceId(currentWorkspaceId);
    }

    setDocumentationFile(file);
    setBusy(true);
    setStatus("Lade Dokumentation hoch...");

    try {
      await uploadWorkspaceFiles(currentWorkspaceId, file, undefined);
      setStatus("Dokumentation erfolgreich hochgeladen.");
    } catch (error) {
      setStatus(`Fehler beim Doku-Upload: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runBusinessGoalTransform = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("Keine Driver vorhanden.");
      return;
    }

    setBusy(true);
    setStatus("Transformer Agent schreibt Business Goals um...");

    try {
      const next = await askTransformerForBusinessGoals(cardsInMatrix);
      setCards(next);
      await persistCards(next);
      setStatus("Business Goals wurden in Requirements transformiert.");
    } catch (error) {
      setStatus(`Transformer fehlgeschlagen: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runQualityTemplateTransform = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("Keine Driver vorhanden.");
      return;
    }

    setBusy(true);
    setStatus("Transformer Agent ueberfuehrt Quality Requirements in Driver Template...");

    try {
      const next = await askTransformerForQualityTemplates(workspaceId, cardsInMatrix);
      setCards(next);
      await persistCards(next);
      setStatus("Quality Requirements wurden ins Driver Template ueberfuehrt.");
    } catch (error) {
      setStatus(`Template-Transformation fehlgeschlagen: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runBusinessGoalsToRequirementsTransform = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("Keine Driver vorhanden.");
      return;
    }

    setBusy(true);
    setStatus("Transformer Agent transformiert Business Goals zu Functional/Quality Requirements...");

    try {
      const next = await transformBusinessGoalsToRequirements(workspaceId, cardsInMatrix);
      setCards(next);
      await persistCards(next);
      setStatus("Business Goals wurden zu Functional/Quality Requirements transformiert.");
    } catch (error) {
      setStatus(`Business Goals Transformation fehlgeschlagen: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleAgent = (agentId: AgentId) => {
    setSelectedAgents((previous) =>
      previous.includes(agentId) ? previous.filter((id) => id !== agentId) : [...previous, agentId]
    );
  };

  const runAgentReview = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("Keine Driver vorhanden.");
      return;
    }
    if (selectedAgents.length === 0) {
      setStatus("Bitte mindestens einen Agenten auswaehlen.");
      return;
    }

    setBusy(true);
    setStatus("Agenten pruefen Driver auf Korrektheit und Vollstaendigkeit...");

    try {
      const stakeholders = selectedAgents.map((agentId) => ({
        id: agentId === "customer" ? "external_validator" : agentId,
        mode: "simulated",
      }));

      const evaluation = await evaluateWorkspace(workspaceId, stakeholders);

      const noteByAgent: Record<AgentId, string> = {
        architect: String(evaluation.architect_notes || ""),
        developer: String(evaluation.developer_notes || ""),
        customer: String(evaluation.external_validator_notes || ""),
      };

      const allFindings: Finding[] = [];
      for (const agentId of selectedAgents) {
        allFindings.push(...(await askStructuredFindings(workspaceId, agentId, noteByAgent[agentId] || "", cardsInMatrix)));
      }

      setFindings(allFindings);
      setJudgeInsights([]);
      setJudgePatches([]);
      setHasJudgeRun(false);
      setIntegrityRating("N/A");
      setStatus(`${allFindings.length} Findings erzeugt.`);
    } catch (error) {
      setStatus(`Agenten-Review fehlgeschlagen: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runJudge = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("Keine Driver vorhanden.");
      return;
    }

    setBusy(true);
    setStatus("Judge Agent wird ausgefuehrt...");

    try {
      const allSolutions = [] as Array<{ driverName: string; adequacyNotes: string; solutionAdequacy: string }>;

      for (let index = 0; index < cardsInMatrix.length; index += 1) {
        const result = await evaluateDriverSolutions(workspaceId, undefined, index);
        for (const solution of result.driver_solutions || []) {
          allSolutions.push({
            driverName: solution.driverName || "Unknown",
            adequacyNotes: solution.adequacyNotes || "",
            solutionAdequacy: solution.solutionAdequacy || "PARTIAL",
          });
        }
      }

      const [insights, patches] = await Promise.all([
        synthesizeJudgeInsights(workspaceId, findings, allSolutions),
        suggestJudgePatches(workspaceId, cardsInMatrix),
      ]);

      const updated = applyJudgePatches(cardsInMatrix, patches);
      if (updated !== cardsInMatrix) {
        setCards(updated);
        await persistCards(updated);
      }

      setJudgeInsights(insights);
      setJudgePatches(patches);
      setHasJudgeRun(true);
      setIntegrityRating(suggestIntegrityRating(findings));
      setStatus("Judge-Agent abgeschlossen.");
    } catch (error) {
      setStatus(`Judge-Agent fehlgeschlagen: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={styles.appShell}>
      <header style={styles.header}>
        <h1 style={styles.pageTitle}>Driver Integrity Studio</h1>
        <p style={styles.subtitle}>
          Upload, Matrix-Sortierung, Transformer-Workflow, Multi-Agent-Review und Judge-Konsolidierung.
        </p>
      </header>



      <SectionCard title="Uploads">
        <div style={styles.uploadGrid}>
          <UploadTile title="Architecture Drivers (JSON)">
            <div
              style={{
                ...styles.textInput,
                padding: "20px",
                border: "2px dashed #ccc",
                borderRadius: "4px",
                textAlign: "center",
                cursor: "pointer",
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file && file.type === "application/json" || file.name.endsWith(".json")) {
                  setDriversFile(file);
                  onDriversUpload(file);
                } else if (file) {
                  setStatus("Nur JSON-Dateien sind für Drivers erlaubt.");
                }
              }}
              onClick={() => {
                // Simuliere Klick auf verstecktes File-Input
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "application/json,.json";
                input.onchange = (e) => {
                  const target = e.target as HTMLInputElement;
                  const file = target.files?.[0];
                  if (file) {
                    setDriversFile(file);
                    onDriversUpload(file);
                  }
                };
                input.click();
              }}
            >
              {driversFile ? `Datei: ${driversFile.name}` : "Drag & Drop JSON-Datei oder klicken zum Auswählen"}
            </div>
          </UploadTile>

          <UploadTile title="Dokumentation (PDF)">
            <div
              style={{
                ...styles.textInput,
                padding: "20px",
                border: "2px dashed #ccc",
                borderRadius: "4px",
                textAlign: "center",
                cursor: "pointer",
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file && file.type === "application/pdf" || file.name.endsWith(".pdf")) {
                  setDocumentationFile(file);
                  onDocumentationUpload(file);
                } else if (file) {
                  setStatus("Nur PDF-Dateien sind für Dokumentation erlaubt.");
                }
              }}
              onClick={() => {
                // Simuliere Klick auf verstecktes File-Input
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "application/pdf,.pdf";
                input.onchange = (e) => {
                  const target = e.target as HTMLInputElement;
                  const file = target.files?.[0];
                  if (file) {
                    setDocumentationFile(file);
                    onDocumentationUpload(file);
                  }
                };
                input.click();
              }}
            >
              {documentationFile ? `Datei: ${documentationFile.name}` : "Drag & Drop PDF-Datei oder klicken zum Auswählen"}
            </div>
          </UploadTile>
        </div>
      </SectionCard>

      <SectionCard title="Driver Liste">
        <DriverList
          cards={cardsInList}
          draggingCardId={draggingCardId}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
        />
        <DriverMatrix
          cards={cardsInMatrix}
          draggingCardId={draggingCardId}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDrop={onDrop}
        />
      </SectionCard>

      <SectionCard title="Transformer Aktionen">
        <div style={styles.actionRow}>
          <button type="button" style={styles.primaryButton} onClick={runBusinessGoalsToRequirementsTransform} disabled={busy || cardsInMatrix.length === 0}>
            Transform Business Goals to Functional/Quality Requirements
          </button>
          <button type="button" style={styles.primaryButton} onClick={runBusinessGoalTransform} disabled={busy || cardsInMatrix.length === 0}>
            Business Goals zu Functional/Quality Requirements
          </button>
          <button type="button" style={styles.primaryButton} onClick={runQualityTemplateTransform} disabled={busy || cardsInMatrix.length === 0}>
            Quality Requirements ins Driver Template
          </button>
        </div>
      </SectionCard>

      <SectionCard title="Agenten Auswahl und Review">
        <AgentSelection selectedAgents={selectedAgents} onToggle={toggleAgent} />
        <button
          type="button"
          style={styles.primaryButton}
          onClick={runAgentReview}
          disabled={busy || cardsInMatrix.length === 0 || selectedAgents.length === 0}
        >
          Ausgewaehlte Agenten pruefen Driver
        </button>
      </SectionCard>

      <SectionCard title="Findings je Agent und Driver">
        <FindingsPanel findings={findings} />
      </SectionCard>

      <SectionCard title="Judge Agent">
        <button type="button" style={styles.judgeButton} onClick={runJudge} disabled={busy || findings.length === 0}>
          Judge-Agent ausloesen
        </button>
        <JudgePanel insights={judgeInsights} patches={judgePatches} />
      </SectionCard>

      <SectionCard title="Driver Integrity Ampel">
        <IntegrityRatingPanel
          rating={integrityRating}
          canRate={hasJudgeRun}
          onRate={setIntegrityRating}
          high={severityStats.high}
          medium={severityStats.medium}
          low={severityStats.low}
        />
      </SectionCard>

      <footer style={styles.statusBar}>{status}</footer>
    </div>
  );
}

export default App;
