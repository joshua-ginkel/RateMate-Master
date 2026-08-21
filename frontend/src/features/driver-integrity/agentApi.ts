import type { AgentId, DriverCard, DriverColumn, DriverTemplate, Finding, JudgeInsight, JudgePatch } from "./types";
import { normalizeText, extractJsonBlock, parseFindingsFromRawNotes, formatDriverJson } from "./utils";

// Backend API URL
const API_BASE_URL = "http://localhost:8000";

export async function askTransformerForBusinessGoals(cards: DriverCard[]) {
  const businessCards = cards.filter((card) => card.column === "businessGoals");
  if (businessCards.length === 0) return cards;

  try {
    // Konvertiere DriverCards in das Format fuer das Backend
    const drivers = businessCards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: card.description,
    }));

    // Rufe den neuen Backend-Endpunkt auf
    const response = await fetch(`${API_BASE_URL}/api/dic/transform-business-goals`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ workspace_id: "", drivers }),
    });

    if (!response.ok) {
      throw new Error(`Backend API error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log("[askTransformerForBusinessGoals] Backend response:", result);

    // Verarbeite die transformierten Treiber aus dem Backend
    const transformedDrivers = Array.isArray(result) ? result : (result as { transformed_drivers?: any[] }).transformed_drivers || [];

    // Erstelle Update-Map fuer die transformierten Treiber
    interface TransformedDriver {
      driverId: string;
      originalDriverId?: string;
      transformedText?: string;
      rewrittenText?: string;
      targetColumn?: string;
    }

    const updateMap = new Map(
      (transformedDrivers as TransformedDriver[]).map((item) => {
        // Verwende originalDriverId, wenn vorhanden, sonst driverId
        const key = item.originalDriverId || item.driverId;
        return [key, item];
      })
    );

    // Wende Transformationen auf alle Karten an
    const updatedCards = cards.map((card) => {
      const hit = updateMap.get(card.id);

      if (!hit) {
        return card;
      }

      const target: DriverColumn =
        hit.targetColumn === "businessGoals" ||
          hit.targetColumn === "functionalRequirements" ||
          hit.targetColumn === "qualityRequirements"
          ? hit.targetColumn
          : "functionalRequirements";

      return {
        ...card,
        description: normalizeText(
          hit.transformedText ||
          hit.rewrittenText ||
          card.description
        ),
        source: "transformed" as const,
        column: target,
      };
    });

    return updatedCards;
  } catch (error) {
    console.error("[askTransformerForBusinessGoals] Error:", error);
    // Fallback: einfache Transformation ohne Backend
    return businessCards.map((card) => ({
      ...card,
      description: `Transformed: ${card.description || card.title}`,
      source: "transformed" as const,
      column: "functionalRequirements",
    }));
  }
}

export async function transformBusinessGoalsToRequirements(workspaceId: string, cards: DriverCard[]): Promise<DriverCard[]> {
  const businessCards = cards.filter((card) => card.column === "businessGoals");
  if (businessCards.length === 0) return cards;

  try {
    // Konvertiere DriverCards in das Format fuer das Backend
    const drivers = businessCards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: card.description,
    }));

    // Rufe den neuen Backend-Endpunkt auf
    const response = await fetch(`${API_BASE_URL}/api/dic/transform-business-goals`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ workspace_id: workspaceId, drivers }),
    });

    if (!response.ok) {
      throw new Error(`Backend API error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log("[transformBusinessGoalsToRequirements] Backend response:", result);

    // Verarbeite die transformierten Treiber aus dem Backend
    // Das Backend gibt entweder ein Array direkt oder ein Objekt mit transformed_drivers zurück
    const transformedDrivers = Array.isArray(result) ? result : (result as { transformed_drivers?: any[] }).transformed_drivers || [];

    // Erstelle Update-Map fuer die transformierten Treiber
    interface TransformedDriver {
      driverId: string;
      originalDriverId?: string;
      transformedText?: string;
      rewrittenText?: string;
      targetColumn?: string;
    }

    const updateMap = new Map(
      (transformedDrivers as TransformedDriver[]).map((item) => {
        // Verwende originalDriverId, wenn vorhanden, sonst driverId
        const key = item.originalDriverId || item.driverId;
        return [key, item];
      })
    );

    // Wende Transformationen auf alle Karten an
    const updatedCards = cards.map((card) => {
      const hit = updateMap.get(card.id);

      if (!hit) {
        return card;
      }

      const target: DriverColumn =
        hit.targetColumn === "businessGoals" ||
          hit.targetColumn === "functionalRequirements" ||
          hit.targetColumn === "qualityRequirements"
          ? hit.targetColumn
          : "functionalRequirements";

      return {
        ...card,
        description: normalizeText(
          hit.transformedText ||
          hit.rewrittenText ||
          card.description
        ),
        source: "transformed" as const,
        column: target,
      };
    });

    // Die transformierten Driver werden bereits im Backend gespeichert
    // (in dic_service.py transform_business_goals Methode)
    // Daher hier keine weitere Speicherung notwendig.

    return updatedCards;
  } catch (error) {
    console.error("[transformBusinessGoalsToRequirements] Error:", error);
    // Fallback: einfache Transformation ohne Backend
    return businessCards.map((card) => ({
      ...card,
      description: `Transformed: ${card.description || card.title}`,
      source: "transformed" as const,
      column: "functionalRequirements",
    }));
  }
}

export async function askTransformerForQualityTemplates(workspaceId: string, cards: DriverCard[]) {
  const qualityCards = cards.filter((card) => card.column === "qualityRequirements");
  if (qualityCards.length === 0) return cards;

  try {
    // Konvertiere DriverCards in das Format fuer das Backend
    const qualityRequirements = qualityCards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: card.description,
    }));

    const response = await fetch(`${API_BASE_URL}/api/workspace/transform-templates`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ workspace_id: workspaceId, quality_requirements: qualityRequirements }),
    });

    if (!response.ok) {
      throw new Error(`Backend API error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log("[askTransformerForQualityTemplates] Backend response:", result);

    // Verarbeite die transformierten Treiber aus dem Backend
    const transformedDrivers = Array.isArray(result) ? result : (result as { transformed_drivers?: any[] }).transformed_drivers || [];

    // Erstelle Update-Map fuer die transformierten Treiber
    interface TransformedDriver {
      driverId: string;
      driverName?: string;
      originalDriverId?: string;
      transformedText?: string;
      rewrittenText?: string;
      steps?: string;
      relatedDesignDecisions?: string;
      prosAndOpportunities?: string;
      consAndRisks?: string;
      assumptionsAndQuantifications?: string;
      tradeOffs?: string;
      qualityAttribute?: string;
      stimulus?: string;
      response?: string;
      metric?: string;
      threshold?: string;
      rationale?: string;
    }

    const updateMap = new Map(
      (transformedDrivers as TransformedDriver[]).map((item) => {
        // Verwende originalDriverId, wenn vorhanden, sonst driverId
        const key = item.originalDriverId || item.driverId;
        return [key, item];
      })
    );

    // Wende Transformationen auf alle Karten an
    const updatedCards = cards.map((card) => {
      const hit = updateMap.get(card.id);

      if (!hit) {
        return card;
      }

      // Erstelle ein Driver-Objekt fuer formatDriverJson
      const driverObj = {
        driverName: hit.driverName,
        driverId: hit.driverId,
        steps: hit.steps,
        relatedDesignDecisions: hit.relatedDesignDecisions,
        prosAndOpportunities: hit.prosAndOpportunities,
        consAndRisks: hit.consAndRisks,
        assumptionsAndQuantifications: hit.assumptionsAndQuantifications,
        tradeOffs: hit.tradeOffs,
        qualityAttribute: hit.qualityAttribute,
        stimulus: hit.stimulus,
        response: hit.response,
        metric: hit.metric,
        threshold: hit.threshold,
        rationale: hit.rationale,
      };

      return {
        ...card,
        source: "transformed" as const,
        description: formatDriverJson(driverObj),
        template: {
          driverName: hit.driverName || "",
          driverId: hit.driverId || "",
          steps: hit.steps || "",
          relatedDesignDecisions: hit.relatedDesignDecisions || "",
          prosAndOpportunities: hit.prosAndOpportunities || "",
          consAndRisks: hit.consAndRisks || "",
          assumptionsAndQuantifications: hit.assumptionsAndQuantifications || "",
          tradeOffs: hit.tradeOffs || "",
          qualityAttribute: hit.qualityAttribute || "",
          stimulus: hit.stimulus || "",
          response: hit.response || "",
          metric: hit.metric || "",
          threshold: hit.threshold || "",
          rationale: hit.rationale || "",
        },
      };
    });

    // Die transformierten Driver werden bereits im Backend gespeichert
    // (in dic_service.py transform_quality_attributes_to_driver_template Methode)
    // Daher hier keine weitere Speicherung notwendig.

    return updatedCards;
  } catch (error) {
    console.error("[askTransformerForQualityTemplates] Error:", error);
    // Fallback: einfache Transformation ohne Backend
    return qualityCards.map((card) => ({
      ...card,
      source: "transformed" as const,
      template: {
        qualityAttribute: "",
        stimulus: card.description,
        response: "",
        metric: "",
        threshold: "",
        rationale: "",
      },
    }));
  }
}

/* export async function askStructuredFindings(
  workspaceId: string,
  agentId: AgentId,
  noteText: string,
  cards: DriverCard[]
): Promise<Finding[]> {
  const question = [
    "Du bist ein Analyst.",
    "Erzeuge aus den Agenten-Notizen strukturierte Findings je Driver.",
    "Kategorien: Abweichung, Widerspruch, Mehrdeutigkeit.",
    "Severity: low, medium, high.",
    "Gib NUR JSON als Array aus mit Feldern: driverId, driverTitle, type, severity, text.",
    `AGENT: ${agentId}`,
    `NOTES:\n${noteText}`,
    `DRIVERS:\n${JSON.stringify(cards.map((card) => ({ driverId: card.id, driverTitle: card.title, description: card.description })))}`,
  ].join("\n\n");

  const answer = await chat(workspaceId, question);

  try {
    const parsed = extractJsonBlock(answer.answer);
    if (!Array.isArray(parsed)) return parseFindingsFromRawNotes(agentId, noteText, cards);

    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item, index) => ({
        id: `${agentId}-${String(item.driverId || "unknown")}-${index}`,
        driverId: String(item.driverId || cards[0]?.id || "unknown"),
        driverTitle: String(item.driverTitle || cards[0]?.title || "Unknown Driver"),
        agentId,
        type: item.type === "Widerspruch" || item.type === "Mehrdeutigkeit" ? item.type : "Abweichung",
        severity: item.severity === "high" || item.severity === "low" ? item.severity : "medium",
        text: String(item.text || "Keine Details."),
      }));
  } catch {
    return parseFindingsFromRawNotes(agentId, noteText, cards);
  }
} */

/* export async function synthesizeJudgeInsights(
  workspaceId: string,
  findings: Finding[],
  allSolutions: Array<{ driverName: string; adequacyNotes: string; solutionAdequacy: string }>
): Promise<JudgeInsight[]> {
  const insightPrompt = [
    "Du bist judge_agent.",
    "Identifiziere Interessensgebiete, wiederkehrende Themen, Brennpunkte, Meinungsverschiedenheiten und potenzielle Konflikte.",
    "Gib NUR JSON als Objekt mit Keys: interessensgebiete, wiederkehrendeThemen, brennpunkte, meinungsverschiedenheiten, potenzielleKonflikte.",
    `FINDINGS:\n${JSON.stringify(findings)}`,
    `SOLUTIONS:\n${JSON.stringify(allSolutions)}`,
  ].join("\n\n");

  const insightAnswer = await chat(workspaceId, insightPrompt);

  try {
    const parsed = extractJsonBlock(insightAnswer.answer) as Record<string, unknown>;
    return [
      { label: "Interessensgebiete", value: String(parsed.interessensgebiete || "") },
      { label: "Wiederkehrende Themen", value: String(parsed.wiederkehrendeThemen || "") },
      { label: "Brennpunkte", value: String(parsed.brennpunkte || "") },
      { label: "Meinungsverschiedenheiten", value: String(parsed.meinungsverschiedenheiten || "") },
      { label: "Potenzielle Konflikte", value: String(parsed.potenzielleKonflikte || "") },
    ];
  } catch {
    return [
      { label: "Interessensgebiete", value: "Nicht eindeutig extrahierbar." },
      { label: "Wiederkehrende Themen", value: "Nicht eindeutig extrahierbar." },
      { label: "Brennpunkte", value: "Nicht eindeutig extrahierbar." },
      { label: "Meinungsverschiedenheiten", value: "Nicht eindeutig extrahierbar." },
      { label: "Potenzielle Konflikte", value: "Nicht eindeutig extrahierbar." },
    ];
  }
} */

/* export async function suggestJudgePatches(workspaceId: string, cards: DriverCard[]): Promise<JudgePatch[]> {
  const patchPrompt = [
    "Du bist judge_agent.",
    "Vereinheitliche Terminologie und gib Vorschlaege als JSON-Array aus.",
    "Format je Eintrag: { driverId, removed, added }.",
    `DRIVERS:\n${JSON.stringify(cards.map((card) => ({ driverId: card.id, driverTitle: card.title, description: card.description })))}`,
  ].join("\n\n");

  const patchAnswer = await chat(workspaceId, patchPrompt);

  try {
    const parsed = extractJsonBlock(patchAnswer.answer);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => {
        const driverId = String(item.driverId || "");
        const card = cards.find((entry) => entry.id === driverId);
        return {
          driverId,
          driverTitle: card?.title || "Unknown Driver",
          removed: String(item.removed || ""),
          added: String(item.added || ""),
        };
      })
      .filter((item) => item.driverId && item.removed && item.added);
  } catch {
    return [];
  }
} */

/* export function applyJudgePatches(cards: DriverCard[], patches: JudgePatch[]): DriverCard[] {
  if (patches.length === 0) return cards;

  return cards.map((card) => {
    const hit = patches.find((patch) => patch.driverId === card.id);
    if (!hit) return card;

    const escaped = hit.removed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`\\b${escaped}\\b`, "gi");

    return {
      ...card,
      description: card.description.replace(pattern, hit.added),
    };
  });
}
 */