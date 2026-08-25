
export type DriverArea = "list" | "matrix"
export type DriverColumn = "list" | "businessGoals" | "constraints" | "functionalRequirements" | "qualityRequirements";
export type Severity = "low" | "medium" | "high";
export type IntegrityRating = "N/A" | "NO" | "PARTIAL" | "LARGE" | "FULL";
export type AgentId = "architect" | "developer" | "customer";

export type FindingType = "Deviations" | "Inconsistencies" | "Ambiguities";

export interface Finding {
  id: string;
  driverId: string;
  driverTitle: string;
  description: string;
  agentId: AgentId;
  type: FindingType;
  severity: Severity;
  text: string;
  // Two-factor assessment
  severityScore?: number; // 1-4 for severity (1=fatal, 4=no problem)
  balanceScore?: number;  // 1-4 for stakeholder balance (1=fatal disagreements, 4=full consensus)
}

export interface DriverTemplate {
  driverName: string;
  driverId: string;
  status?: string;
  priority?: string;
  supporter?: string;
  sponsor?: string;
  author?: string;
  inspector?: string;
  environmentDescription?: string;
  environmentQuantification?: string;
  stimulusDescription?: string;
  stimulusQuantification?: string;
  responseDescription?: string;
  responseQuantification?: string;
} 

export interface ArchitectureDriver {
  driverId: string;
  driverName: string;
  [key: string]: any;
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
