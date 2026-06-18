import { Stakeholder } from "../types/stakeholder";

interface StakeholderCardProps {
  stakeholder: Stakeholder;
  onModeChange: (
    mode: Stakeholder["mode"]
  ) => void;
  onConcernChange: (
    concern: string
  ) => void;
  onSimulate: () => void;
}

export default function StakeholderCard({
  stakeholder,
  onModeChange,
  onConcernChange
}: StakeholderCardProps) {

  return (
    <div className="stakeholder-card">

      <h4>{stakeholder.name}</h4>

      <select
        value={stakeholder.mode}
        onChange={(e) =>
          onModeChange(
            e.target.value as Stakeholder["mode"]
          )
        }
      >
        <option value="present">
          Present
        </option>

        <option value="simulated">
          Simulated
        </option>

        <option value="ignored">
          Ignored
        </option>
      </select>

      {stakeholder.mode === "present" && (
        <textarea
          rows={4}
          value={stakeholder.concerns}
          placeholder="Enter concerns"
          onChange={(e) =>
            onConcernChange(e.target.value)
          }
        />
      )}
    </div>
  );
}