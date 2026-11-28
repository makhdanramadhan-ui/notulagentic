import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import type { PointStatus, ResultMode, SourceRef } from "@notulagentic/shared";

export function AuroraBackground() {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const onBlur = () => setPaused(true);
    const onFocus = () => setPaused(false);
    const onVisibility = () => setPaused(document.hidden);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className={`aurora-layer ${paused ? "aurora-paused" : ""}`} aria-hidden="true">
      <div className="aurora-blob aurora-blob-1" />
      <div className="aurora-blob aurora-blob-2" />
      <div className="aurora-blob aurora-blob-3" />
    </div>
  );
}

export function GlassPanel({
  children,
  strong = false,
  className = ""
}: {
  children: ReactNode;
  strong?: boolean;
  className?: string;
}) {
  return <div className={`${strong ? "glass-strong" : "glass-panel"} ${className}`}>{children}</div>;
}

export function NeuButton({
  variant = "secondary",
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
}) {
  const base = variant === "primary" ? "neu-btn-primary" : "neu-btn-secondary";
  return (
    <button
      type="button"
      {...rest}
      className={`${base} inline-flex items-center justify-center gap-2 px-4 py-2 text-[14px] font-medium cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function NeuToggle({
  checked,
  onChange,
  label
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center justify-between gap-4 min-h-[40px] cursor-pointer">
      <span className="text-[14px] font-medium">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative inline-flex items-center w-12 h-7 rounded-full p-1 transition-colors cursor-pointer"
        style={{
          background: checked ? "var(--accent)" : "var(--bg)",
          boxShadow: checked ? "var(--neu-flat)" : "var(--neu-pressed)",
          border: "1px solid var(--border)"
        }}
      >
        <span
          className="inline-block w-5 h-5 rounded-full transition-transform"
          style={{
            background: "#FFFFFF",
            boxShadow: "var(--neu-raised-sm)",
            transform: checked ? "translateX(20px)" : "translateX(0)"
          }}
        />
      </button>
    </label>
  );
}

export function NeuSegmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="neu-inset inline-flex items-center gap-1 p-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className="min-h-[36px] px-3 py-1.5 rounded-[10px] text-[13px] font-medium transition-all cursor-pointer"
            style={
              active
                ? {
                    background: "var(--accent)",
                    color: "var(--accent-text)",
                    boxShadow: "var(--neu-raised-sm)"
                  }
                : {
                    background: "transparent",
                    color: "var(--text-2)"
                  }
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function ModeBadge({ mode, label }: { mode: ResultMode; label?: string }) {
  const isDet = mode.kind === "deterministic";
  const text =
    label ?? (isDet ? "Tanpa LLM" : `LLM: ${mode.provider} · ${mode.model}`);
  return (
    <span
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-medium border"
      style={{
        background: isDet ? "var(--bg)" : "rgba(79,70,229,0.14)",
        color: isDet ? "var(--text-2)" : "var(--accent)",
        borderColor: isDet ? "var(--border)" : "var(--accent)"
      }}
    >
      <span
        className="w-2 h-2 rounded-full"
        style={{ background: isDet ? "var(--text-3)" : "var(--accent)" }}
      />
      {text}
    </span>
  );
}

export function formatChipLabel(ref: SourceRef): string {
  switch (ref.kind) {
    case "page":
      return `p${ref.page}`;
    case "slide":
      return ref.part === "notes" ? `s${ref.slide}n` : `s${ref.slide}`;
    case "time": {
      const m = Math.floor(ref.startSec / 60);
      const s = Math.floor(ref.startSec % 60);
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    case "chat":
      return `#${ref.line}`;
    case "metric":
      return "m";
  }
}

export function SourceChip({
  sourceRef,
  active = false,
  onSelect
}: {
  sourceRef: SourceRef;
  active?: boolean;
  onSelect: (ref: SourceRef) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(sourceRef)}
      className="font-mono-num inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium border cursor-pointer transition-colors"
      style={{
        background: active ? "var(--accent)" : "var(--bg)",
        color: active ? "var(--accent-text)" : "var(--text-2)",
        borderColor: active ? "var(--accent)" : "var(--border)"
      }}
      title="Lihat sumber kutipan"
    >
      {formatChipLabel(sourceRef)}
    </button>
  );
}

export function StatusChip({ status }: { status: PointStatus }) {
  if (status === "ok") return null;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium"
      style={{ background: "var(--warn-bg)", color: "var(--warn)" }}
    >
      <AlertTriangle className="w-3.5 h-3.5" />
      {status === "number_mismatch" ? "Angka perlu dicek" : "Belum terverifikasi"}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(15, 23, 42, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <GlassPanel strong className="w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-[20px] font-semibold m-0">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="neu-btn-secondary w-10 h-10 flex items-center justify-center rounded-full cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </GlassPanel>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss
}: {
  toasts: Array<{ id: string; kind: string; text: string }>;
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm" role="status">
      {toasts.map((t) => (
        <GlassPanel
          key={t.id}
          strong
          className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]"
        >
          <span className="flex items-center gap-2">
            {t.kind === "success" ? <Check className="w-4 h-4 text-emerald-600" /> : null}
            <span>{t.text}</span>
          </span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Tutup notifikasi"
            className="p-1 cursor-pointer bg-transparent border-0"
            style={{ color: "var(--text-2)" }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </GlassPanel>
      ))}
    </div>
  );
}
