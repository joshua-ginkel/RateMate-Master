export interface Concern {
  title: string;
  description: string;
  priority: string;
}

export type StakeholderMode =
  | "present"
  | "simulated"
  | "ignored";

export interface Stakeholder {
  name: string;
  mode: StakeholderMode;
  concerns: string;
  simulatedConcerns: Concern[];
}