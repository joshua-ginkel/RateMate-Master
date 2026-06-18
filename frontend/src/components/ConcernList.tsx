import React from "react";

interface Concern {
  title: string;
  description: string;
  priority: string;
}

interface Props {
  concerns: Concern[];
}

export default function ConcernList({ concerns }: Props) {
  if (!concerns || concerns.length === 0) {
    return null;
  }

  const getPriorityColor = (priority: string) => {
    switch (priority?.toLowerCase()) {
      case "high":
        return {
          background: "#ffebee",
          border: "#ef5350",
          badge: "#d32f2f",
        };

      case "medium":
        return {
          background: "#fff8e1",
          border: "#ffb300",
          badge: "#f57c00",
        };

      default:
        return {
          background: "#e8f5e9",
          border: "#66bb6a",
          badge: "#2e7d32",
        };
    }
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
        gap: "16px",
        marginTop: "15px",
      }}
    >
      {concerns.map((concern, index) => {
        const colors = getPriorityColor(concern.priority);

        return (
          <div
            key={index}
            style={{
              background: colors.background,
              border: `2px solid ${colors.border}`,
              borderRadius: "12px",
              padding: "16px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "10px",
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "16px",
                  color: "#222",
                  flex: 1,
                }}
              >
                {concern.title}
              </div>

              <div
                style={{
                  background: colors.badge,
                  color: "white",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  fontSize: "12px",
                  fontWeight: "bold",
                  whiteSpace: "nowrap",
                }}
              >
                {concern.priority.toUpperCase()}
              </div>
            </div>

            <div
              style={{
                color: "#444",
                lineHeight: 1.5,
                fontSize: "14px",
              }}
            >
              {concern.description}
            </div>
          </div>
        );
      })}
    </div>
  );
}