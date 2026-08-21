import type { AgentProfile, DriverColumn, DriverTemplate } from "./types";

export const COLUMNS: Array<{ key: DriverColumn; label: string }> = [
  { key: "businessGoals", label: "Business Goals" },
  { key: "constraints", label: "Constraints" },
  { key: "functionalRequirements", label: "Functional Requirements" },
  { key: "qualityRequirements", label: "Quality Requirements" },
];

export const EMPTY_TEMPLATE: DriverTemplate = {
  driverName: "",
  driverId: "",
  steps: "",
  relatedDesignDecisions: "",
  prosAndOpportunities: "",
  consAndRisks: "",
  assumptionsAndQuantifications: "",
  tradeOffs: "",
};

export const AGENT_PROFILES: AgentProfile[] = [
  {
    id: "architect",
    name: "architect",
    goal: "Prueft technische Konsistenz, Architekturfitness und Zielbildtreue.",
    backstory: "Erfahrene Systemarchitektur mit Fokus auf langfristige Wartbarkeit und Risikoabsicherung.",
  },
  {
    id: "developer",
    name: "developer",
    goal: "Prueft Umsetzbarkeit, Testbarkeit und Eindeutigkeit fuer die Implementierung.",
    backstory: "Senior-Entwicklung mit Praxisblick auf Deliverability, Integrationsaufwand und Nebenwirkungen.",
  },
  {
    id: "customer",
    name: "customer",
    goal: "Bewertet ob Driver den geschaeftlichen Nutzen, Nutzerbeduerfnisse und Abnahmekriterien klar widerspiegeln.",
    backstory: "Vertreter der Fachseite mit Verantwortung fuer Ergebnisqualitaet, Wertbeitrag und eindeutige Erwartungshaltung.",
  },
];
