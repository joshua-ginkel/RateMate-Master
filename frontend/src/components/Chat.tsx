import React from "react";
import ReactMarkdown from "react-markdown";

export interface ChatMessage {
  role: "user" | "assistant" | "system" | string;
  content: string;
  timestamp: string;
}

interface ChatInterfaceProps {
  chatMessages: ChatMessage[];
  chatInput: string;
  setChatInput: (value: string) => void;
  isChatLoading: boolean;
  workspaceId: string | null;
handleChatSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  streamingContent?: string;
}

export default function ChatInterface({
  chatMessages,
  chatInput,
  setChatInput,
  isChatLoading,
  workspaceId,
  handleChatSubmit,
  streamingContent,
}: ChatInterfaceProps) {
  return (
    <div
      style={{
        marginTop: "20px",
        padding: "15px",
        background: "#f8f9fa",
        border: "1px solid #dee2e6",
        borderRadius: "8px",
      }}
    >
      <h3 style={{ marginTop: 0, fontSize: "14px", color: "#333" }}>
        💬 Chat - Fragen zu Code & Dokumentation
      </h3>
      <p style={{ fontSize: "12px", color: "#666", margin: "0 0 10px 0" }}>
        Stellen Sie Fragen zum Code, zur Architektur oder zur Dokumentation. Das
        System nutzt RAG für kontextbasierte Antworten.
      </p>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          maxHeight: "400px",
          overflowY: "auto",
        }}
      >
        {/* Chat Messages */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            flex: 1,
            overflowY: "auto",
          }}
        >
          {chatMessages.map((msg, index) => (
            <div
              key={index}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                maxWidth: "90%",
                fontSize: "13px",
                lineHeight: "1.5",
              }}
              className={msg.role === "user" ? "self-end" : "self-start"}
            >
              <div
                style={{
                  background: msg.role === "user" ? "#009688" : "#e9ecef",
                  color: msg.role === "user" ? "#fff" : "#333",
                  padding: "8px 12px",
                  borderRadius: "12px",
                  wordWrap: "break-word",
                }}
              >
                {msg.role === "user" ? (
                  <span>{msg.content}</span>
                ) : (
                  <div className="markdown-content">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>
              <div
                style={{
                  fontSize: "10px",
                  color: "#999",
                  marginTop: "4px",
                  textAlign: msg.role === "user" ? "right" : "left",
                }}
              >
                {msg.role === "user" ? "Sie" : "System"} • {msg.timestamp}
              </div>
            </div>
          ))}

          {/* Live Streaming Anzeige, falls aktiv */}
          {isChatLoading && (
            <div
              style={{
                padding: "10px 12px",
                background: "#e9ecef",
                borderRadius: "12px",
                maxWidth: "90%",
                fontSize: "13px",
                color: "#333",
              }}
            >
              {streamingContent ? (
                <div className="markdown-content">
                  <ReactMarkdown>{streamingContent}</ReactMarkdown>
                  <span style={{ animation: "blink 1s infinite" }}>▌</span>
                </div>
              ) : (
                <span style={{ color: "#666" }}>Antwort wird generiert...</span>
              )}
            </div>
          )}
        </div>

        {/* Chat Input */}
        <form onSubmit={handleChatSubmit} style={{ display: "flex", gap: "8px" }}>
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Stellen Sie eine Frage zum Code oder zur Dokumentation..."
            disabled={isChatLoading || !workspaceId}
            style={{
              flex: 1,
              padding: "10px 12px",
              border: "1px solid #ced4da",
              borderRadius: "6px",
              fontSize: "13px",
              outline: "none",
            }}
          />
          <button
            type="submit"
            disabled={isChatLoading || !chatInput.trim() || !workspaceId}
            style={{
              background:
                chatInput.trim() && !isChatLoading && workspaceId
                  ? "#009688"
                  : "#ccc",
              color: "#fff",
              border: "none",
              padding: "10px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: "bold",
              cursor:
                chatInput.trim() && !isChatLoading && workspaceId
                  ? "pointer"
                  : "not-allowed",
            }}
          >
            {isChatLoading ? "..." : "Senden"}
          </button>
        </form>
      </div>
    </div>
  );
}