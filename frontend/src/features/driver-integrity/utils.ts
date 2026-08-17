import type { ArchitectureDriver } from "../../components/ArchitectureDriversTable";
import { EMPTY_TEMPLATE } from "./constants";
import type { AgentId, DriverCard, DriverColumn, Finding, IntegrityRating, Severity } from "./types";

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Formats driver JSON data as HTML with labeled fields
 * Example output:
 * <div class="driver-json-display">
 *   <div><strong>driverId:</strong> R-1</div>
 *   <div><strong>driverName:</strong> R-1 - Missing Image Files</div>
 *   ...
 * </div>
 */
export function formatDriverJson(driver: any): string {
  const fields = [
    { label: "driverId", value: driver.driverId },
    { label: "driverName", value: driver.driverName },
    { label: "priority", value: driver.priority },
    { label: "qualityGoal", value: driver.qualityGoal },
    { label: "scenario", value: driver.scenario },
  ];
  
  const html = fields
    .filter(f => f.value)
    .map(f => `<div><strong>${f.label}:</strong> ${normalizeText(String(f.value))}</div>`)
    .join("");
  
  return `<div class="driver-json-display">${html}</div>`;
}

export function inferColumnFromText(value: string): DriverColumn {
  const lower = value.toLowerCase();

  if (
    lower.includes("latency") ||
    lower.includes("availability") ||
    lower.includes("security") ||
    lower.includes("performance") ||
    lower.includes("reliability") ||
    lower.includes("scalability") ||
    lower.includes("response time")
  ) {
    return "qualityRequirements";
  }

  if (lower.includes("must") || lower.includes("shall") || lower.includes("limit") || lower.includes("budget")) {
    return "constraints";
  }

  if (
    lower.includes("create") ||
    lower.includes("update") ||
    lower.includes("delete") ||
    lower.includes("workflow") ||
    lower.includes("api") ||
    lower.includes("report")
  ) {
    return "functionalRequirements";
  }

  return "businessGoals";
}

export function backendToCard(driver: any, defaultColumn: DriverColumn = "list"): DriverCard {
  const title = normalizeText(driver.driverName || driver.driverId || "Unnamed Driver");
  
  // Use formatted HTML display for all fields
  const description = formatDriverJson(driver);
  
  return {
    id: driver.driverId || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title,
    description,
    column: defaultColumn === "list" ? "list" : inferColumnFromText(title),
    source: "uploaded",
    template: { ...EMPTY_TEMPLATE },
    rawDriver: { ...driver },
  };
}

export function cardToBackend(card: DriverCard): any {
  // Preserve all rawDriver fields including qualityGoal, scenario, etc.
  return {
    ...card.rawDriver,
    driverId: card.id,
    driverName: card.title,
  };
}

export function extractJsonBlock(text: string): unknown {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  if (fenced) return JSON.parse(fenced[1]);

  const arrayMatch = text.match(/\[[\s\S]*\]/);
  if (arrayMatch) return JSON.parse(arrayMatch[0]);

  const objectMatch = text.match(/\{[\s\S]*\}/);
  if (objectMatch) return JSON.parse(objectMatch[0]);

  throw new Error("No JSON found");
}

function severityWeight(value: Severity): number {
  if (value === "high") return 3;
  if (value === "medium") return 2;
  return 1;
}

export function suggestIntegrityRating(findings: Finding[]): IntegrityRating {
  if (findings.length === 0) return "FULL";

  const score = findings.reduce((sum, item) => sum + severityWeight(item.severity), 0);
  if (score >= 18) return "NO";
  if (score >= 10) return "PARTIAL";
  if (score >= 5) return "LARGE";
  return "FULL";
}

export function parseFindingsFromRawNotes(agentId: AgentId, noteText: string, cards: DriverCard[]): Finding[] {
  const snippets = noteText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 20)
    .slice(0, Math.max(3, cards.length));

  return cards.map((card, index) => {
    const text = snippets[index] || snippets[0] || "Keine strukturierte Rueckmeldung vorhanden.";
    return {
      id: `${agentId}-${card.id}-${index}`,
      driverId: card.id,
      driverTitle: card.title,
      agentId,
      type: "Abweichung",
      severity: "medium",
      text,
    };
  });
}
