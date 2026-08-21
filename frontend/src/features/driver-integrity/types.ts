import type { ArchitectureDriver } from "../../components/ArchitectureDriversTable";

export type DriverArea = "list" | "matrix"
export type DriverColumn = "list" | "businessGoals" | "constraints" | "functionalRequirements" | "qualityRequirements";
export type Severity = "low" | "medium" | "high";
export type IntegrityRating = "N/A" | "NO" | "PARTIAL" | "LARGE" | "FULL";
export type AgentId = "architect" | "developer" | "customer";

export interface DriverTemplate {
  driverName?: string;
  driverId?: string;
  steps?: string;
  relatedDesignDecisions?: string;
  prosAndOpportunities?: string;
  consAndRisks?: string;
  assumptionsAndQuantifications?: string;
  tradeOffs?: string;
  // Quality Attributes for Driver Template
  qualityAttribute?: string;
  stimulus?: string;
  response?: string;
  metric?: string;
  threshold?: string;
  rationale?: string;
  // Additional fields for Quality Requirements
  status?: string;
  priority?: string;
  supporter?: string;
  sponsor?: string;
  author?: string;
  inspector?: string;
  environment?: string;
  environmentQuantification?: string;
  stimulusQuantification?: string;
  responseQuantification?: string;
}

export interface DriverCard {
  id: string;
  title: string;
  description: string;
  column: DriverColumn;
  source: "uploaded" | "transformed";
  template: DriverTemplate;
  rawDriver: ArchitectureDriver;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  goal: string;
  backstory: string;
}

export interface Finding {
  id: string;
  driverId: string;
  driverTitle: string;
  agentId: AgentId;
  type: "Abweichung" | "Widerspruch" | "Mehrdeutigkeit";
  severity: Severity;
  text: string;
}

export interface JudgePatch {
  driverId: string;
  driverTitle: string;
  removed: string;
  added: string;
}

export interface JudgeInsight {
  label: string;
  value: string;
}
