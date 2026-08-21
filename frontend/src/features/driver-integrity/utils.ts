import type { ArchitectureDriver } from "../../components/ArchitectureDriversTable";
import { EMPTY_TEMPLATE } from "./constants";
import type { AgentId, DriverCard, DriverColumn, Finding, IntegrityRating, Severity } from "./types";

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Formats driver JSON data as HTML with labeled fields
 * Displays all available fields dynamically
 * Uses Architecture Driver Template format
 */
export function formatDriverJson(driver: any): string {
  // Quality Attributes-Felder, die nicht im driverJsonDisplay angezeigt werden sollen
  const qualityAttributeFields = ["qualityAttribute", "stimulus", "response", "metric", "threshold", "rationale"];
  
  // Dynamisch alle Felder aus dem Driver-Objekt sammeln
  const fields = Object.entries(driver)
    .filter(([key]) => !key.startsWith("_")) // Filtere interne Felder
    .filter(([key]) => !qualityAttributeFields.includes(key.toLowerCase())) // Filtere Quality Attributes-Felder
    .map(([key, value]) => ({
      label: key.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase()), // Konvertiere camelCase zu Title Case
      value
    }))
    .sort((a, b) => {
      // Driver ID und Name immer zuerst
      if (a.label === "Driver Id") return -1;
      if (b.label === "Driver Id") return 1;
      if (a.label === "Driver Name") return -1;
      if (b.label === "Driver Name") return 1;
      return a.label.localeCompare(b.label);
    });
  
  const html = fields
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

export function cardToBackend(card: DriverCard): ArchitectureDriver {
  // Start with all raw driver data
  const backendDriver: any = { ...card.rawDriver };
  
  // Ensure required fields are present
  backendDriver.driverId = card.id;
  backendDriver.driverName = card.title;
  
  // Set default values for optional fields if not present
  if (!backendDriver.status) backendDriver.status = "Draft";
  if (!backendDriver.priority) backendDriver.priority = "Medium";
  
  return backendDriver;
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
