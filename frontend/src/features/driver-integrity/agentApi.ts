import type { AgentId, DriverCard, DriverColumn, DriverTemplate, Finding, JudgeInsight, JudgePatch } from "./types";
import { normalizeText, extractJsonBlock, parseFindingsFromRawNotes, formatDriverJson } from "./utils";

// Backend API URL
const API_BASE_URL = "http://localhost:8000";

/**
 * Hilfsfunktion zum sicheren Extrahieren von JSON aus KI-Antworten.
 * Entfernt automatisch Markdown Code-Fences (```json ... ```).
 */
function extractJsonFromAgentOutput<T>(rawOutput: unknown): T {
  if (typeof rawOutput !== "string") {
    return rawOutput as T;
  }

  // Entfernt Markdown-Fences wie ```json ... ``` oder ``` ... ```
  const jsonMatch = rawOutput.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const cleanString = jsonMatch ? jsonMatch[1].trim() : rawOutput.trim();

  return JSON.parse(cleanString);
}

/**
 * Hilfsfunktion zum flexiblen Extrahieren des Treiber-Arrays aus unterschiedlichen Backend-Antwortstrukturen.
 * Unterstützt: Array direkt, { transformed_drivers: [...] }, { transformed_drivers: { drivers: [...] } }, JSON-Strings etc.
 */
function extractDriversArray(result: any): any[] {
  if (!result) return [];

  // 1. Wenn result selbst schon ein Array ist
  if (Array.isArray(result)) return result;

  // 2. Entpacke result / final_output, falls das Backend es verschachtelt
  let data = result.result ?? result.final_output ?? result;

  if (typeof data === "string") {
    try {
      data = extractJsonFromAgentOutput(data);
    } catch {
      // Ignorieren
    }
  }

  if (Array.isArray(data)) return data;

  // 3. Nach bekannten Treiber-Keys suchen
  let td = data?.transformed_drivers ?? data?.drivers ?? data?.sorted_drivers;

  if (typeof td === "string") {
    try {
      td = extractJsonFromAgentOutput(td);
    } catch {
      // Ignorieren
    }
  }

  if (Array.isArray(td)) return td;

  // 4. Wenn td ein Objekt ist, das selbst wiederum drivers / transformed_drivers enthält
  if (td && typeof td === "object") {
    let drivers = td.drivers ?? td.transformed_drivers;
    if (typeof drivers === "string") {
      try {
        drivers = extractJsonFromAgentOutput(drivers);
      } catch {
        // Ignorieren
      }
    }
    if (Array.isArray(drivers)) return drivers;
  }

  return [];
}

/**
 * Hilfsfunktion zum Abrufen von Eigenschaftswerten unabhängig davon,
 * ob das Backend camelCase oder snake_case verwendet.
 */
function getDriverProperty(item: any, ...keys: string[]): string {
  if (!item) return "";
  for (const key of keys) {
    if (item[key] !== undefined && item[key] !== null) {
      return String(item[key]);
    }
    // Falls das Template verschachtelt im Item liegt
    if (item.template && item.template[key] !== undefined && item.template[key] !== null) {
      return String(item.template[key]);
    }
  }
  return "";
}

export async function askTransformerForBusinessGoals(cards: DriverCard[]) {
  const businessCards = cards.filter((card) => card.column === "businessGoals");
  if (businessCards.length === 0) return cards;

  try {
    const drivers = businessCards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: card.description,
    }));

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

    const transformedDrivers = extractDriversArray(result);

    const updateMap = new Map<string, any>();
    transformedDrivers.forEach((item) => {
      const key = getDriverProperty(item, "driverId");
      if (key) {
        updateMap.set(key.trim().toLowerCase(), item);
      }
    });

    const updatedCards = cards.map((card) => {
      const cardIdStr = String(card.id).trim().toLowerCase();
      const rawDriverIdStr = String(card.rawDriver?.driverId || "").trim().toLowerCase();
      const hit = updateMap.get(cardIdStr) || updateMap.get(rawDriverIdStr);

      if (!hit) {
        return card;
      }

      const targetColRaw = getDriverProperty(hit, "targetColumn", "target_column", "column");
      const target: DriverColumn =
        targetColRaw === "businessGoals" ||
        targetColRaw === "functionalRequirements" ||
        targetColRaw === "qualityRequirements"
          ? targetColRaw
          : "functionalRequirements";

      const text = getDriverProperty(hit, "transformedText", "transformed_text", "rewrittenText", "rewritten_text") || card.description;

      return {
        ...card,
        description: normalizeText(text),
        source: "transformed" as const,
        column: target,
        template: { ...card.template },
      };
    });

    return updatedCards;
  } catch (error) {
    console.error("[askTransformerForBusinessGoals] Error:", error);
    return businessCards.map((card) => ({
      ...card,
      description: `Transformed: ${card.description || card.title}`,
      source: "transformed" as const,
      column: "functionalRequirements",
      template: { ...card.template },
    }));
  }
}

export async function transformBusinessGoalsToRequirements(workspaceId: string, cards: DriverCard[]): Promise<DriverCard[]> {
  const businessCards = cards.filter((card) => card.column === "businessGoals");
  if (businessCards.length === 0) return cards;

  try {
    const drivers = businessCards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: card.description,
    }));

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

    const transformedDrivers = extractDriversArray(result);

    const updateMap = new Map<string, any>();
    transformedDrivers.forEach((item) => {
      const key = getDriverProperty(item, "driverId");
      if (key) {
        updateMap.set(key.trim().toLowerCase(), item);
      }
    });

    const updatedCards = cards.map((card) => {
      const cardIdStr = String(card.id).trim().toLowerCase();
      const rawDriverIdStr = String(card.rawDriver?.driverId || "").trim().toLowerCase();
      const hit = updateMap.get(cardIdStr) || updateMap.get(rawDriverIdStr);

      if (!hit) {
        return card;
      }

      const targetColRaw = getDriverProperty(hit, "targetColumn", "target_column", "column");
      const target: DriverColumn =
        targetColRaw === "businessGoals" ||
        targetColRaw === "functionalRequirements" ||
        targetColRaw === "qualityRequirements"
          ? targetColRaw
          : "functionalRequirements";

      const text = getDriverProperty(hit, "transformedText", "transformed_text", "rewrittenText", "rewritten_text") || card.description;

      return {
        ...card,
        description: normalizeText(text),
        source: "transformed" as const,
        column: target,
        template: { ...card.template },
      };
    });

    return updatedCards;
  } catch (error) {
    console.error("[transformBusinessGoalsToRequirements] Error:", error);
    return businessCards.map((card) => ({
      ...card,
      description: `Transformed: ${card.description || card.title}`,
      source: "transformed" as const,
      column: "functionalRequirements",
      template: { ...card.template },
    }));
  }
}

export async function runQualityCheck(workspaceId: string, cards: DriverCard[]): Promise<any> {
  const qualityCards = cards.filter((card) => card.column === "qualityRequirements");

  if (qualityCards.length === 0) {
    throw new Error("Keine Architekturtreiber für den Quality Check vorhanden.");
  }

  try {
    const qualityAttributes = qualityCards.map((card) => {
      const template = card.template;
      return {
        driverId: card.id,
        driverName: template.driverName || card.title,
        status: template.status,
        priority: template.priority,
        supporter: template.supporter,
        sponsor: template.sponsor,
        author: template.author,
        inspector: template.inspector,
        environmentDescription: template.environmentDescription,
        environmentQuantification: template.environmentQuantification,
        stimulusDescription: template.stimulusDescription,
        stimulusQuantification: template.stimulusQuantification,
        responseDescription: template.responseDescription,
        responseQuantification: template.responseQuantification
      };
    });

    const response = await fetch(`${API_BASE_URL}/api/dic/quality-check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        workspace_id: workspaceId, 
        quality_attributes: qualityAttributes,
        driver_templates: qualityCards.map(card => card.template)
      }),
    });

    if (!response.ok) {
      throw new Error(`Backend API error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log("[runQualityCheck] Backend response:", result);

    // Gib das gesamte geparste Objekt zurück (oder result.report / result.result), 
    // damit das Frontend direkt auf .findings zugreifen kann!
    return result.result || result;
  } catch (error) {
    console.error("[runQualityCheck] Error:", error);
    throw error;
  }
}

export async function askTransformerForQualityTemplates(workspaceId: string, cards: DriverCard[]) {
  const qualityCards = cards.filter((card) => card.column === "qualityRequirements");
  if (qualityCards.length === 0) return cards;

  try {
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

    // Nutzen der neuen extractDriversArray Funktion
    const transformedDrivers = extractDriversArray(result);

    console.log("[askTransformerForQualityTemplates] transformedDrivers:", transformedDrivers);
    console.log("[askTransformerForQualityTemplates] transformedDrivers type:", typeof transformedDrivers, "Is Array:", Array.isArray(transformedDrivers));

    const updateMap = new Map<string, any>();
    transformedDrivers.forEach((item) => {
      const key = getDriverProperty(item, "driverId");
      if (key) {
        updateMap.set(key.trim().toLowerCase(), item);
      }
    });

    const updatedCards = cards.map((card) => {
      const cardIdStr = String(card.id).trim().toLowerCase();
      const rawDriverIdStr = String(card.rawDriver?.driverId || "").trim().toLowerCase();
      const hit = updateMap.get(cardIdStr) || updateMap.get(rawDriverIdStr);

      if (!hit) {
        return card;
      }

      const driverName = getDriverProperty(hit, "driverName") || card.title;
      const driverId = getDriverProperty(hit, "driverId") || card.id;
      const status = getDriverProperty(hit, "status");
      const priority = getDriverProperty(hit, "priority");
      const supporter = getDriverProperty(hit, "supporter");
      const sponsor = getDriverProperty(hit, "sponsor");
      const author = getDriverProperty(hit, "author");
      const inspector = getDriverProperty(hit, "inspector");
      const environmentDescription = getDriverProperty(hit, "environmentDescription");
      const environmentQuantification = getDriverProperty(hit, "environmentQuantification");
      const stimulusDescription = getDriverProperty(hit, "stimulusDescription");
      const stimulusQuantification = getDriverProperty(hit, "stimulusQuantification");
      const responseDescription = getDriverProperty(hit, "responseDescription");
      const responseQuantification = getDriverProperty(hit, "responseQuantification");

      const driverObj = {
        driverName,
        driverId,
        status,
        priority,
        supporter,
        sponsor,
        author,
        inspector,
        environmentDescription,
        environmentQuantification,
        stimulusDescription,
        stimulusQuantification,
        responseDescription,
        responseQuantification
      };

      return {
        ...card,
        source: "transformed" as const,
        description: formatDriverJson(driverObj),
        template: {
          driverName,
          driverId,
          status,
          priority,
          supporter,
          sponsor,
          author,
          inspector,
          environmentDescription,
          environmentQuantification,
          stimulusDescription,
          stimulusQuantification,
          responseDescription,
          responseQuantification
        },
      };
    });

    return updatedCards;
  } catch (error) {
    console.error("[askTransformerForQualityTemplates] Error:", error);
    return qualityCards.map((card) => ({
      ...card,
      source: "transformed" as const,
      template: { ...card.template },
    }));
  }
}

export async function runMatrixSort(workspaceId: string, cards: DriverCard[]): Promise<DriverCard[]> {
  console.log("RUN MATRIX SORT");
  if (cards.length === 0) return cards;
  const stripHtml = (html: string) => {
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = html;
    return tempDiv.textContent || tempDiv.innerText || "";
  };

  try {
    const drivers = cards.map((card) => ({
      driverId: card.id,
      driverName: card.title,
      description: stripHtml(card.description),
    }));

    const response = await fetch(`${API_BASE_URL}/api/dic/matrix-sort`, {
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
    console.log("[runMatrixSort] Raw backend response:", result);

    const sortedArray = extractDriversArray(result);

    const normalizeColumn = (rawCol?: string): DriverColumn => {
      if (!rawCol) return "list";
      const cleaned = rawCol.trim().toLowerCase().replace(/[_-]/g, "");

      if (cleaned.includes("business")) return "businessGoals";
      if (cleaned.includes("functional")) return "functionalRequirements";
      if (cleaned.includes("quality")) return "qualityRequirements";
      if (cleaned.includes("constraint")) return "constraints";

      return "list";
    };

    const updateMap = new Map<string, DriverColumn>();

    sortedArray.forEach((item) => {
      const rawId = item.driverId;
      const rawCol = item.column;

      console.log("[runMatrixSort] Processing item from KI:", { rawId, rawCol, fullItem: item });

      if (rawId && rawCol) {
        const normalizedId = String(rawId).trim().toLowerCase();
        const targetCol = normalizeColumn(String(rawCol));
        updateMap.set(normalizedId, targetCol);
        console.log("[runMatrixSort] Adding to updateMap:", { rawId, normalizedId, targetCol });
      }
    });

    console.log("[runMatrixSort] updateMap entries:", Array.from(updateMap.entries()));
    console.log("[runMatrixSort] cards:", cards.map(c => ({ id: c.id, driverId: c.rawDriver?.driverId })));

    return cards.map((card) => {
      // Die KI gibt driverId zurück, also matchen wir gegen rawDriver.driverId
      const cardRawDriverId = String(card.rawDriver?.driverId || "").trim().toLowerCase();
      const cardId = String(card.id).trim().toLowerCase();

      const targetCol = updateMap.get(cardRawDriverId) || updateMap.get(cardId);

      console.log("[runMatrixSort] Matching card:", { 
        cardId: card.id, 
        cardRawDriverId, 
        targetCol,
        hasRawDriverId: !!card.rawDriver?.driverId
      });

      if (!targetCol) return card;

      return {
        ...card,
        column: targetCol,
      };
    });
  } catch (error) {
    console.error("[runMatrixSort] Error:", error);
    return cards;
  }
}