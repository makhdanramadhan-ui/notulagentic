import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { PointStatus, ResultMode, SourceRef } from "@notulagentic/shared";
import { useText } from "../../i18n/useText";

const SPRING = { type: "spring" as const, stiffness: 420, damping: 32 };
const EASE_SPRING = [0.22, 1, 0.36, 1] as const;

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
  return (
    <div className={`${strong ? "glass-strong" : "glass-panel"} ${className}`}>{children}</div>
  );
}

export function NeuButton({
  variant = "secondary",
  children,
  className = "",
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
}) {
  const base = variant === "primary" ? "neu-btn-primary" : "neu-btn-secondary";
  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={SPRING}
      {...(rest as Record<string, unknown>)}
      className={`${base} inline-flex items-center justify-center gap-2 px-4 py-2 text-[14px] font-medium cursor-pointer ${className}`}
    >
      {children}
    </motion.button>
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
        className="relative inline-flex items-center w-12 h-7 rounded-full p-1 cursor-pointer"
        style={{
          background: checked ? "var(--accent)" : "var(--bg)",
          boxShadow: checked ? "var(--neu-flat)" : "var(--neu-pressed)",
          border: "1px solid var(--border)"
        }}
      >
        <motion.span
          layout
          transition={SPRING}
          className="inline-block w-5 h-5 rounded-full"
          style={{
            background: "#FFFFFF",
            boxShadow: "var(--neu-raised-sm)",
            marginLeft: checked ? "auto" : 0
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
  ariaLabel,
  fill = false
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  fill?: boolean;
}) {
  const groupId = useId();
  const group = (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`neu-inset gap-1 p-1 ${fill ? "grid grid-cols-2 @xs:grid-cols-4" : "inline-flex items-center"}`}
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
            className={`relative min-h-[36px] py-1.5 rounded-[10px] text-[13px] font-medium cursor-pointer border-0 bg-transparent whitespace-nowrap ${fill ? "px-2.5" : "px-3.5"}`}
            style={{ color: active ? "var(--accent-text)" : "var(--text-2)" }}
          >
            {active ? (
              <motion.span
                layoutId={`seg-${groupId}`}
                transition={SPRING}
                className="absolute inset-0 rounded-[10px]"
                style={{
                  background: "var(--accent)",
                  boxShadow: "var(--neu-raised-sm)"
                }}
              />
            ) : null}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
  return fill ? <div className="@container w-full">{group}</div> : group;
}

export function ModeBadge({ mode, label }: { mode: ResultMode; label?: string }) {
  const tr = useText();
  const isDet = mode.kind === "deterministic";
  const text =
    label ?? (isDet ? tr("Tanpa LLM", "Without LLM") : `LLM: ${mode.provider} · ${mode.model}`);
  return (
    <span
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-medium border"
      style={{
        background: isDet ? "var(--bg)" : "rgba(79,70,229,0.14)",
        color: isDet ? "var(--text-2)" : "var(--accent-link)",
        borderColor: isDet ? "var(--border)" : "var(--accent)"
      }}
    >
      <span
        className="w-2 h-2 rounded-full"
        style={{ background: isDet ? "var(--accent-2)" : "var(--accent)" }}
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
  const tr = useText();
  return (
    <motion.button
      type="button"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.94 }}
      transition={SPRING}
      onClick={() => onSelect(sourceRef)}
      className="font-mono-num inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium border cursor-pointer"
      style={{
        background: active ? "var(--accent)" : "var(--bg)",
        color: active ? "var(--accent-text)" : "var(--text-2)",
        borderColor: active ? "var(--accent)" : "var(--border)"
      }}
      title={tr("Lihat sumber kutipan", "View source quote")}
    >
      {formatChipLabel(sourceRef)}
    </motion.button>
  );
}

export function StatusChip({ status }: { status: PointStatus }) {
  const tr = useText();
  if (status === "ok") return null;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium"
      style={{ background: "var(--warn-bg)", color: "var(--warn)" }}
    >
      <AlertTriangle className="w-3.5 h-3.5" />
      {status === "number_mismatch"
        ? tr("Angka perlu dicek", "Check this number")
        : tr("Belum terverifikasi", "Unverified")}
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
  const tr = useText();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 23, 42, 0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: EASE_SPRING }}
            className="w-full max-w-2xl"
          >
            <GlassPanel strong className="w-full max-h-[85vh] overflow-y-auto p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-[20px] font-semibold m-0">{title}</h2>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.93 }}
                  onClick={onClose}
                  aria-label={tr("Tutup", "Close")}
                  className="neu-btn-secondary w-10 h-10 flex items-center justify-center rounded-full cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>
              {children}
            </GlassPanel>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function ToastStack({
  toasts,
  onDismiss
}: {
  toasts: Array<{ id: string; kind: string; text: string }>;
  onDismiss: (id: string) => void;
}) {
  const tr = useText();
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm" role="status">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.22, ease: EASE_SPRING }}
          >
            <GlassPanel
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
                aria-label={tr("Tutup notifikasi", "Dismiss notification")}
                className="p-1 cursor-pointer bg-transparent border-0"
                style={{ color: "var(--text-2)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </GlassPanel>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
