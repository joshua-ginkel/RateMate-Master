import React, { useState, useRef, useEffect } from "react";

interface SelectOption {
  label: string;
  value: string;
}

interface EditableFieldProps {
  value: string;
  onSave: (value: string) => void;
  type?: "text" | "textarea" | "code" | "select";
  placeholder?: string;
  disabled?: boolean;
  minHeight?: string;
  options?: SelectOption[];
}

export default function EditableField({
  value,
  onSave,
  type = "text",
  placeholder = "",
  disabled = false,
  minHeight = "auto",
  options = []
}: EditableFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  
  // FEHLER 1 BEHOBEN: HTMLSelectElement zu den erlaubten Ref-Typen hinzugefügt
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditing]);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation(); // Verhindert, dass der Doppelklick andere Events (wie das Ausklappen) auslöst
    if (!disabled) {
      setIsEditing(true);
      setEditValue(value);
    }
  };

  const handleBlur = () => {
    if (isEditing) {
      setIsEditing(false);
      if (editValue !== value) {
        onSave(editValue);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleBlur();
    }
  };

  if (isEditing) {
    if (type === "select") {
      return (
        <select
          ref={inputRef as React.RefObject<HTMLSelectElement>}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          style={{
            width: "100%",
            padding: "4px 8px",
            border: "1px solid #ced4da",
            borderRadius: "4px",
            fontSize: "13px",
            boxSizing: "border-box"
          }}
          disabled={disabled}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (type === "textarea" || type === "code") {
      return (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          style={{
            width: "100%",
            padding: "8px",
            border: "1px solid #ced4da",
            borderRadius: "4px",
            fontSize: "13px",
            minHeight: type === "code" ? "100px" : minHeight,
            resize: type === "code" ? "vertical" : "vertical",
            fontFamily: type === "code" ? "monospace" : "inherit",
            boxSizing: "border-box"
          }}
          disabled={disabled}
        />
      );
    }

    return (
      <input
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type="text"
        value={editValue}
        onChange={(e) => setEditValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        style={{
          width: "100%",
          padding: "4px 8px",
          border: "1px solid #ced4da",
          borderRadius: "4px",
          fontSize: "13px",
          boxSizing: "border-box"
        }}
        disabled={disabled}
      />
    );
  }

  return (
    <span
      onDoubleClick={handleDoubleClick}
      style={{
        cursor: disabled ? "default" : "text",
        padding: "2px 4px",
        borderRadius: "2px",
        transition: "background-color 0.2s",
        display: "inline-block",
        minWidth: "20px", // Damit leere Felder klickbar bleiben
        minHeight: "18px"
      }}
      // FEHLER 2 BEHOBEN: onHover durch onMouseEnter ersetzt
      onMouseEnter={disabled ? undefined : (e: React.MouseEvent) => {
        (e.currentTarget as HTMLElement).style.backgroundColor = "#e8f5e9";
      }}
      onMouseLeave={disabled ? undefined : (e: React.MouseEvent) => {
        (e.currentTarget as HTMLElement).style.backgroundColor = "transparent";
      }}
    >
      {value || placeholder}
    </span>
  );
}