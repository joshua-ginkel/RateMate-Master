import { useMemo, useState } from "react";
import { type CSSProperties, type DragEvent, type ReactNode } from "react";
import { AGENT_PROFILES, COLUMNS } from "./constants";
import { styles } from "./styles";
import type {
  AgentId,
  DriverCard,
  DriverColumn,
  Finding,
  IntegrityRating,
  JudgeInsight,
  JudgePatch,
  Severity,
} from "./types";
import QualityAttributeCard from "./QualityAttributeCard";

export interface SectionCardProps {
  title: string;
  children: ReactNode;
}

export function SectionCard({ title, children }: SectionCardProps) {
  return (
    <section style={styles.sectionCard}>
      <h2 style={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export interface UploadTileProps {
  title: string;
  children: ReactNode;
}

export function UploadTile({ title, children }: UploadTileProps) {
  return (
    <div style={styles.uploadTile}>
      <h3 style={styles.tileTitle}>{title}</h3>
      {children}
    </div>
  );
}

export interface DriverMatrixProps {
  cards: DriverCard[];
  draggingCardId: string | null;
  onDragStart: (event: DragEvent<HTMLElement>, cardId: string) => void;
  onDragEnd: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>, toColumn: DriverColumn) => void;
  onQualityAttributeUpdate?: (driverId: string, updatedTemplate: any) => void;
  disabled?: boolean;
}

export interface DriverListProps {
  cards: DriverCard[];
  draggingCardId: string | null;
  onDragStart: (event: DragEvent<HTMLElement>, cardId: string) => void;
  onDragEnd: () => void;
  onQualityAttributeUpdate?: (driverId: string, updatedTemplate: any) => void;
  disabled?: boolean;
}

export function DriverList({ cards, draggingCardId, onDragStart, onDragEnd, onQualityAttributeUpdate, disabled = false }: DriverListProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const handleCardSelect = (cardId: string) => {
    setSelectedCardId(cardId === selectedCardId ? null : cardId);
  };

  const handleQualityAttributeUpdate = (driverId: string, updatedTemplate: any) => {
    if (onQualityAttributeUpdate) {
      onQualityAttributeUpdate(driverId, updatedTemplate);
    }
  };
  return (
    <div style={styles.driverList}>
      {cards.length === 0 ? (
        <p style={styles.helpText}>Noch keine Drivers hochgeladen.</p>
      ) : (
        cards.map((card) => (
          <article
            key={card.id}
            style={{
              ...(card.source === "transformed" ? styles.driverCardTransformed : styles.driverCard),
              opacity: draggingCardId === card.id ? 0.45 : 1,
            }}
            draggable
            onDragStart={(event) => onDragStart(event, card.id)}
            onDragEnd={onDragEnd}
          >
            {card.column === "qualityRequirements" ? (
              <QualityAttributeCard
                template={card.template}
                isSelected={selectedCardId === card.id}
                onSelect={handleCardSelect}
                onUpdate={(updatedTemplate) => handleQualityAttributeUpdate(card.id, updatedTemplate)}
                disabled={disabled}
                description={card.description}
              />
            ) : (
              <>
                <div
                  style={styles.driverJsonDisplay}
                  dangerouslySetInnerHTML={{ __html: card.description }}
                />
                <span style={styles.driverMeta}>{card.source === "transformed" ? "transformed" : "uploaded"}</span>
              </>
            )}
          </article>
        ))
      )}
    </div>
  );
}

export function DriverMatrix({ cards, draggingCardId, onDragStart, onDragEnd, onDrop, onQualityAttributeUpdate, disabled = false }: DriverMatrixProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    return COLUMNS.reduce((acc, column) => {
      acc[column.key] = cards.filter((card) => card.column === column.key);
      return acc;
    }, {} as Record<DriverColumn, DriverCard[]>);
  }, [cards]);

  const handleCardSelect = (cardId: string) => {
    setSelectedCardId(cardId === selectedCardId ? null : cardId);
  };

  const handleQualityAttributeUpdate = (driverId: string, updatedTemplate: any) => {
    if (onQualityAttributeUpdate) {
      onQualityAttributeUpdate(driverId, updatedTemplate);
    }
  };

  return (
    <div style={styles.matrixGrid}>
      {COLUMNS.map((column) => (
        <div
          key={column.key}
          style={styles.matrixColumn}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => onDrop(event, column.key)}
        >
          <h3 style={styles.columnTitle}>{column.label}</h3>
          {grouped[column.key].length === 0 ? (
            <div style={styles.dropHint}>Drop zone</div>
          ) : (
            grouped[column.key].map((card) => (
              <article
                key={card.id}
                style={{
                  ...(card.source === "transformed" ? styles.driverCardTransformed : styles.driverCard),
                  opacity: draggingCardId === card.id ? 0.45 : 1,
                }}
                draggable
                onDragStart={(event) => onDragStart(event, card.id)}
                onDragEnd={onDragEnd}
              >
                {card.column === "qualityRequirements" ? (
                  <QualityAttributeCard
                    template={card.template}
                    isSelected={selectedCardId === card.id}
                    onSelect={handleCardSelect}
                    onUpdate={(updatedTemplate) => handleQualityAttributeUpdate(card.id, updatedTemplate)}
                    disabled={disabled}
                    description={card.description}
                  />
                ) : (
                  <>
                    <div
                      style={styles.driverJsonDisplay}
                      dangerouslySetInnerHTML={{ __html: card.description }}
                    />
                    <span style={styles.driverMeta}>{card.source === "transformed" ? "transformed" : "uploaded"}</span>
                    <div style={styles.templateBox}>
                      <TemplateRow label="Quality Attribute" value={card.template.qualityAttribute} />
                      <TemplateRow label="Stimulus" value={card.template.stimulus} />
                      <TemplateRow label="Response" value={card.template.response} />
                      <TemplateRow label="Metric" value={card.template.metric} />
                      <TemplateRow label="Threshold" value={card.template.threshold} />
                      <TemplateRow label="Rationale" value={card.template.rationale} />
                    </div>
                  </>
                )}
              </article>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

function TemplateRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  
  return (
    <div style={styles.templateRow}>
      <span style={styles.templateKey}>{label}</span>
      <span style={styles.templateValue}>{value}</span>
    </div>
  );
}

export interface AgentSelectionProps {
  selectedAgents: AgentId[];
  onToggle: (agentId: AgentId) => void;
}

export function AgentSelection({ selectedAgents, onToggle }: AgentSelectionProps) {
  return (
    <div style={styles.agentGrid}>
      {AGENT_PROFILES.map((agent) => {
        const selected = selectedAgents.includes(agent.id);
        return (
          <label
            key={agent.id}
            style={{
              ...styles.agentCard,
              ...(selected ? styles.agentCardSelected : {}),
            }}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggle(agent.id)}
              style={styles.checkbox}
            />
            <strong>{agent.name}</strong>
            <p style={styles.helpText}><strong>Goal:</strong> {agent.goal}</p>
            <p style={styles.helpText}><strong>Backstory:</strong> {agent.backstory}</p>
          </label>
        );
      })}
    </div>
  );
}

export interface FindingsPanelProps {
  findings: Finding[];
}

export function FindingsPanel({ findings }: FindingsPanelProps) {
  const grouped = useMemo(() => {
    return AGENT_PROFILES
      .map((profile) => ({
        profile,
        items: findings.filter((item) => item.agentId === profile.id),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [findings]);

  if (grouped.length === 0) {
    return <p style={styles.helpText}>Noch keine Findings. Fuehre zuerst die Agentenpruefung aus.</p>;
  }

  return (
    <div style={styles.findingGroups}>
      {grouped.map((group) => (
        <div key={group.profile.id} style={styles.findingGroup}>
          <h3 style={styles.groupTitle}>{group.profile.name}</h3>
          {group.items.map((item) => (
            <div key={item.id} style={styles.findingItem}>
              <div style={styles.findingTopRow}>
                <strong>{item.driverTitle}</strong>
                <span style={severityBadgeStyle(item.severity)}>{item.severity.toUpperCase()}</span>
              </div>
              <p style={styles.findingType}>{item.type}</p>
              <p style={styles.findingText}>{item.text}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export interface JudgePanelProps {
  insights: JudgeInsight[];
  patches: JudgePatch[];
}

export function JudgePanel({ insights, patches }: JudgePanelProps) {
  return (
    <div style={styles.judgeGrid}>
      <div style={styles.judgeBox}>
        <h3 style={styles.groupTitle}>Judge Insights</h3>
        {insights.length === 0 ? (
          <p style={styles.helpText}>Noch keine Konsolidierung vorhanden.</p>
        ) : (
          insights.map((insight) => (
            <p key={insight.label} style={styles.judgeText}>
              <strong>{insight.label}:</strong> {insight.value}
            </p>
          ))
        )}
      </div>

      <div style={styles.judgeBox}>
        <h3 style={styles.groupTitle}>Terminologie-Anpassungen</h3>
        {patches.length === 0 ? (
          <p style={styles.helpText}>Keine Begriffe ersetzt.</p>
        ) : (
          patches.map((patch, index) => (
            <p key={`${patch.driverId}-${index}`} style={styles.judgeText}>
              <strong>{patch.driverTitle}:</strong> <span style={styles.removedText}>{patch.removed}</span>{" -> "}
              <span style={styles.addedText}>{patch.added}</span>
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export interface IntegrityRatingPanelProps {
  rating: IntegrityRating;
  canRate: boolean;
  onRate: (rating: IntegrityRating) => void;
  high: number;
  medium: number;
  low: number;
}

export function IntegrityRatingPanel({ rating, canRate, onRate, high, medium, low }: IntegrityRatingPanelProps) {
  const options: IntegrityRating[] = ["N/A", "NO", "PARTIAL", "LARGE", "FULL"];

  return (
    <>
      <p style={styles.helpText}>
        Vor Judge: N/A. Nach Judge: NO, PARTIAL, LARGE oder FULL Driver Integrity.
      </p>
      <div style={styles.statsRow}>
        <span>High: {high}</span>
        <span>Medium: {medium}</span>
        <span>Low: {low}</span>
      </div>
      <div style={styles.ratingRow}>
        {options.map((option) => {
          const disabled = !canRate && option !== "N/A";
          return (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onRate(option)}
              style={{
                ...ratingButtonStyle(option),
                ...(rating === option ? styles.activeRating : {}),
                opacity: disabled ? 0.45 : 1,
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
      <p style={styles.ratingValue}>Aktuelle Bewertung: {rating}</p>
    </>
  );
}

export function severityBadgeStyle(level: Severity): CSSProperties {
  if (level === "high") return { ...styles.severityBadge, background: "#fecaca", color: "#7f1d1d" };
  if (level === "low") return { ...styles.severityBadge, background: "#dcfce7", color: "#14532d" };
  return { ...styles.severityBadge, background: "#ffedd5", color: "#7c2d12" };
}

export function ratingButtonStyle(rating: IntegrityRating): CSSProperties {
  if (rating === "NO") return { ...styles.ratingButton, background: "#c1121f", color: "#fff" };
  if (rating === "PARTIAL") return { ...styles.ratingButton, background: "#f77f00", color: "#111" };
  if (rating === "LARGE") return { ...styles.ratingButton, background: "#fcbf49", color: "#111" };
  if (rating === "FULL") return { ...styles.ratingButton, background: "#2a9d8f", color: "#fff" };
  return { ...styles.ratingButton, background: "#9ca3af", color: "#fff" };
}
