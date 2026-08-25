import type { AgentId, ArchitectureDriver, DriverCard, DriverColumn, Finding, FindingType, IntegrityRating, Severity } from "./types";

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Formats driver JSON data as HTML with labeled fields
 * Displays all available fields dynamically
 * Uses Architecture Driver Template format
 */
export function formatDriverJson(driver: any): string {
  // Fields that should not be displayed in driverJsonDisplay (these are shown in the template box)
  const templateFields = [
    "driverName", "driverId", "status", "priority", "supporter", "sponsor", 
    "author", "inspector", "environmentDescription", "environmentQuantification", 
    "stimulusDescription", "stimulusQuantification", "responseDescription", "responseQuantification"
  ];
  
  // Dynamically collect all fields from the driver object
  const fields = Object.entries(driver)
    .filter(([key]) => !key.startsWith("_")) // Filter internal fields
    .filter(([key]) => !templateFields.includes(key)) // Filter template fields
    .map(([key, value]) => ({
      label: key.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase()), // Convert camelCase to Title Case
      value
    }))
    .sort((a, b) => {
      // Driver ID and Name always first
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
  // Combine driverId and driverName for title
  const driverId = driver.driverId || "Unknown";
  const driverName = driver.driverName || "Unnamed Driver";
  const title = normalizeText(`${driverId}: ${driverName}`);
  
  // Use formatted HTML display for all fields
  const description = formatDriverJson(driver);
  
  return {
    id: driver.driverId || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title,
    description,
    column: defaultColumn === "list" ? "list" : inferColumnFromText(title),
    source: "uploaded",
    template: {
      driverName: driver.driverName || "",
      driverId: driver.driverId || "",
      status: driver.status || "",
      priority: driver.priority || "",
      supporter: driver.supporter || "",
      sponsor: driver.sponsor || "",
      author: driver.author || "",
      inspector: driver.inspector || "",
      environmentDescription: driver.environmentDescription || "",
      environmentQuantification: driver.environmentQuantification || "",
      stimulusDescription: driver.stimulusDescription || "",
      stimulusQuantification: driver.stimulusQuantification || "",
      responseDescription: driver.responseDescription || "",
      responseQuantification: driver.responseQuantification || ""
    },
    rawDriver: { ...driver },
  };
}

export function cardToBackend(card: DriverCard): ArchitectureDriver {
  // Start with all raw driver data
  const backendDriver: any = { ...card.rawDriver };
  
  // Ensure required fields are present
  backendDriver.driverId = card.id;
  backendDriver.driverName = card.title;
  
  // WICHTIG: Die neue Spalte (Column) an das Backend übergeben!
  // (Falls dein Backend das Feld anders nennt, z.B. 'category' oder 'targetColumn', passe den Key hier an)
  backendDriver.column = card.column; 
  
  
  // Copy template fields to backend driver
  if (card.template) {
    backendDriver.driverName = card.template.driverName || card.title;
    backendDriver.driverId = card.template.driverId || card.id;
    if (card.template.status) backendDriver.status = card.template.status;
    if (card.template.priority) backendDriver.priority = card.template.priority;
    if (card.template.supporter) backendDriver.supporter = card.template.supporter;
    if (card.template.sponsor) backendDriver.sponsor = card.template.sponsor;
    if (card.template.author) backendDriver.author = card.template.author;
    if (card.template.inspector) backendDriver.inspector = card.template.inspector;
    if (card.template.environmentDescription) backendDriver.environmentDescription = card.template.environmentDescription;
    if (card.template.environmentQuantification) backendDriver.environmentQuantification = card.template.environmentQuantification;
    if (card.template.stimulusDescription) backendDriver.stimulusDescription = card.template.stimulusDescription;
    if (card.template.stimulusQuantification) backendDriver.stimulusQuantification = card.template.stimulusQuantification;
    if (card.template.responseDescription) backendDriver.responseDescription = card.template.responseDescription;
    if (card.template.responseQuantification) backendDriver.responseQuantification = card.template.responseQuantification;
  }
  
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

/**
 * Calculates severity score (1-4) based on findings
 * Higher score = more severe issues
 * Scale: 1=fatal, 2=serious, 3=minor, 4=no problem
 */
export function calculateSeverityScore(findings: Finding[]): number {
  if (findings.length === 0) return 4;
  
  const totalWeight = findings.reduce((sum, item) => {
    let weight = 0;
    switch (item.severity) {
      case "high": weight = 4; break;
      case "medium": weight = 2; break;
      case "low": weight = 1; break;
    }
    // Factor in finding type - Deviations and Inconsistencies are more severe
    if (item.type === "Deviations" || item.type === "Inconsistencies") {
      weight *= 1.2;
    }
    return sum + weight;
  }, 0);
  
  // Normalize to 1-4 scale (max theoretical weight per finding: 4*1.2=4.8)
  const maxPossible = findings.length * 4.8;
  const normalized = (totalWeight / maxPossible) * 4;
  
  // Invert so higher score = worse (1=fatal, 4=no problem)
  const score = 5 - normalized;
  return Math.max(1, Math.min(4, Math.round(score)));
}

/**
 * Calculates balance score (1-4) based on stakeholder alignment
 * Higher score = better balance between stakeholders
 * Scale: 1=fatal (major disagreements), 2=serious (partial consensus), 3=minor (most agree), 4=no problem (full consensus)
 */
export function calculateBalanceScore(findings: Finding[]): number {
  if (findings.length === 0) return 4;
  
  // Check for stakeholder conflicts (Inconsistencies between different agents)
  const inconsistencies = findings.filter(f => f.type === "Inconsistencies");
  if (inconsistencies.length === 0) return 4;
  
  // Check if inconsistencies span multiple agents (good sign - different perspectives considered)
  const agentsInvolved = new Set(inconsistencies.map(f => f.agentId));
  const agentMultiplier = agentsInvolved.size >= 2 ? 0.8 : 0.5;
  
  // Calculate penalty based on inconsistency severity
  const penalty = inconsistencies.reduce((sum, item) => {
    switch (item.severity) {
      case "high": return sum + 2;
      case "medium": return sum + 1;
      case "low": return sum + 0.5;
    }
  }, 0);
  
  const score = 4 - (penalty * agentMultiplier * 0.4);
  return Math.max(1, Math.min(4, Math.round(score)));
}

/**
 * Determines overall integrity rating based on severity and balance scores
 */
export function determineIntegrityRating(findings: Finding[]): IntegrityRating {
  if (findings.length === 0) return "N/A";
  
  const severityScore = calculateSeverityScore(findings);
  const balanceScore = calculateBalanceScore(findings);
  
  // Product of both scales determines rating (scale 1-16)
  const product = severityScore * balanceScore;
  
  if (product >= 13) return "FULL";      // 13-16
  if (product >= 9) return "LARGE";      // 9-12
  if (product >= 5) return "PARTIAL";    // 5-8
  return "NO";                           // 1-4
}

/**
 * Maps finding types from German to English
 */
export function mapFindingType(germanType: string): FindingType {
  const typeMap: Record<string, FindingType> = {
    "Abweichung": "Deviations",
    "Widerspruch": "Inconsistencies",
    "Mehrdeutigkeit": "Ambiguities"
  };
  return typeMap[germanType] || "Deviations";
}

export function parseFindingsFromRawNotes(agentId: AgentId, noteText: string, cards: DriverCard[]): Finding[] {
  const snippets = noteText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 20)
    .slice(0, Math.max(3, cards.length));

  return cards.map((card, index) => {
    const text = snippets[index] || snippets[0] || "No structured feedback available.";
    return {
      id: `${agentId}-${card.id}-${index}`,
      driverId: card.id,
      driverTitle: card.title,
      description: text,
      agentId,
      type: "Deviations" as const,
      severity: "medium" as const,
      text,
    };
  });
}
