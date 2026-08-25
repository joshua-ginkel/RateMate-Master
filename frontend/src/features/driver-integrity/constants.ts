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
  status: "",
  priority: "",
  supporter: "",
  sponsor: "",
  author: "",
  inspector: "",
  environmentDescription: "",
  environmentQuantification: "",
  stimulusDescription: "",
  stimulusQuantification: "",
  responseDescription: "",
  responseQuantification: "",
};

export const AGENT_PROFILES: AgentProfile[] = [
  {
    id: "architect",
    name: "Architect",
    goal: "Checks technical consistency, architectural fitness, and alignment with target vision.",
    backstory: "Experienced system architecture with focus on long-term maintainability and risk mitigation.",
  },
  {
    id: "developer",
    name: "Developer",
    goal: "Checks implementability, testability, and clarity for implementation.",
    backstory: "Senior development with practical focus on deliverability, integration effort, and side effects.",
  },
  {
    id: "customer",
    name: "Customer",
    goal: "Evaluates whether drivers clearly reflect business value, user needs, and acceptance criteria.",
    backstory: "Representative of the business side with responsibility for result quality, value contribution, and clear expectations.",
  },
];
