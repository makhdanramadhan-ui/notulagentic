import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useText } from "../../i18n/useText";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
  group?: string;
}

const PANEL_MAX_HEIGHT = 320;
const PANEL_GAP = 6;
const VIEWPORT_MARGIN = 12;
const SEARCH_THRESHOLD = 8;

interface Placement {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function matchesQuery(option: SelectOption, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${option.label} ${option.hint ?? ""} ${option.value}`.toLowerCase().includes(q);
}

function usePlacement(anchor: RefObject<HTMLElement | null>, open: boolean): Placement | null {
  const [placement, setPlacement] = useState<Placement | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    function measure() {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - PANEL_GAP - VIEWPORT_MARGIN;
      const above = rect.top - PANEL_GAP - VIEWPORT_MARGIN;
      const dropUp = below < 220 && above > below;
      setPlacement({
        left: rect.left,
        width: rect.width,
        maxHeight: Math.min(PANEL_MAX_HEIGHT, dropUp ? above : below),
        ...(dropUp
          ? { bottom: window.innerHeight - rect.top + PANEL_GAP }
          : { top: rect.bottom + PANEL_GAP })
      });
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [anchor, open]);

  return open ? placement : null;
}

function useOutsideClose(
  refs: Array<RefObject<HTMLElement | null>>,
  open: boolean,
  onClose: () => void
) {
  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      const target = e.target as Node;
      if (refs.some((ref) => ref.current?.contains(target))) return;
      onClose();
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [refs, open, onClose]);
}

function nextIndex(key: string, current: number, length: number): number | null {
  if (length === 0) return null;
  if (key === "ArrowDown") return Math.min(length - 1, current + 1);
  if (key === "ArrowUp") return Math.max(0, current - 1);
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return null;
}

function OptionsPanel<T extends string>({
  listId,
  anchor,
  panelRef,
  open,
  options,
  activeIndex,
  selectedValue,
  search,
  onPick,
  onHover
}: {
  listId: string;
  anchor: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  open: boolean;
  options: SelectOption<T>[];
  activeIndex: number;
  selectedValue: string | undefined;
  search?: {
    query: string;
    onQuery: (q: string) => void;
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
    inputRef: RefObject<HTMLInputElement | null>;
  };
  onPick: (option: SelectOption<T>) => void;
  onHover: (index: number) => void;
}) {
  const tr = useText();
  const placement = usePlacement(anchor, open);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  return createPortal(
    <AnimatePresence>
      {open && placement ? (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: placement.top !== undefined ? -4 : 4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: placement.top !== undefined ? -4 : 4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[1000] flex flex-col overflow-hidden rounded-[14px] border"
          style={{
            left: placement.left,
            width: placement.width,
            top: placement.top,
            bottom: placement.bottom,
            maxHeight: placement.maxHeight,
            transformOrigin: placement.top !== undefined ? "top" : "bottom",
            background: "var(--glass-strong)",
            backdropFilter: "blur(var(--blur-strong))",
            WebkitBackdropFilter: "blur(var(--blur-strong))",
            borderColor: "var(--glass-border)",
            boxShadow: "var(--glass-shadow)"
          }}
        >
          {search ? (
            <div className="p-2 border-b" style={{ borderColor: "var(--border)" }}>
              <div className="neu-inset flex items-center gap-2 px-2.5 min-h-[34px]">
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-3)" }} />
                <input
                  ref={search.inputRef}
                  value={search.query}
                  onChange={(e) => search.onQuery(e.target.value)}
                  onKeyDown={search.onKeyDown}
                  placeholder={tr("Cari…", "Search…")}
                  aria-controls={listId}
                  aria-activedescendant={
                    options[activeIndex] ? `${listId}-${activeIndex}` : undefined
                  }
                  className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[13px]"
                  style={{ color: "var(--text)" }}
                />
              </div>
            </div>
          ) : null}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            className="list-none m-0 p-1.5 overflow-y-auto flex-1"
          >
            {options.length === 0 ? (
              <li className="px-3 py-3 text-[13px] text-center" style={{ color: "var(--text-3)" }}>
                {tr("Tidak ada yang cocok", "No matches")}
              </li>
            ) : (
              options.map((option, index) => {
                const showGroup = option.group && option.group !== options[index - 1]?.group;
                const active = index === activeIndex;
                const selected = option.value === selectedValue;
                return (
                  <li key={`${option.group ?? ""}:${option.value}`} role="presentation">
                    {showGroup ? (
                      <div
                        className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: "var(--text-3)" }}
                      >
                        {option.group}
                      </div>
                    ) : null}
                    <div
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={selected}
                      data-index={index}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseMove={() => onHover(index)}
                      onClick={() => onPick(option)}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-[10px] cursor-pointer text-[13px]"
                      style={{
                        background: active
                          ? "color-mix(in srgb, var(--accent) 14%, transparent)"
                          : "transparent",
                        color: "var(--text)"
                      }}
                    >
                      <span className="flex-1 min-w-0 truncate">{option.label}</span>
                      {option.hint ? (
                        <span className="shrink-0 text-[11px]" style={{ color: "var(--text-3)" }}>
                          {option.hint}
                        </span>
                      ) : null}
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)", opacity: selected ? 1 : 0 }}
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  searchable,
  ariaLabel,
  mono = false,
  className = ""
}: {
  value: T | undefined;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  ariaLabel?: string;
  mono?: boolean;
  className?: string;
}) {
  const tr = useText();
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const withSearch = searchable ?? options.length > SEARCH_THRESHOLD;
  const filtered = useMemo(
    () => options.filter((option) => matchesQuery(option, query)),
    [options, query]
  );
  const selected = options.find((option) => option.value === value);
  const outsideRefs = useMemo(() => [triggerRef, panelRef], []);

  function openPanel() {
    if (disabled) return;
    setQuery("");
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value)
      )
    );
    setOpen(true);
  }

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function pick(option: SelectOption<T>) {
    onChange(option.value);
    close(true);
  }

  useOutsideClose(outsideRefs, open, () => setOpen(false));

  useEffect(() => {
    if (open && withSearch) searchRef.current?.focus();
  }, [open, withSearch]);

  function handleListKey(e: KeyboardEvent<HTMLElement>) {
    const moved = nextIndex(e.key, activeIndex, filtered.length);
    if (moved !== null) {
      e.preventDefault();
      setActiveIndex(moved);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = filtered[activeIndex];
      if (option) pick(option);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  function handleTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (open && !withSearch) {
      handleListKey(e);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      openPanel();
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-activedescendant={
          open && !withSearch && filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined
        }
        disabled={disabled}
        onClick={() => (open ? close(false) : openPanel())}
        onKeyDown={handleTriggerKey}
        className={`neu-inset w-full flex items-center justify-between gap-2 px-3 min-h-[40px] text-left text-[14px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        <span
          className={`truncate ${mono ? "font-mono-num text-[13px]" : ""}`}
          style={{ color: selected ? "var(--text)" : "var(--text-3)" }}
        >
          {selected?.label ?? placeholder ?? tr("Pilih…", "Choose…")}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          style={{ color: "var(--text-3)" }}
        />
      </button>
      <OptionsPanel
        listId={listId}
        anchor={triggerRef}
        panelRef={panelRef}
        open={open}
        options={filtered}
        activeIndex={activeIndex}
        selectedValue={value}
        search={
          withSearch
            ? {
                query,
                onQuery: (q) => {
                  setQuery(q);
                  setActiveIndex(0);
                },
                onKeyDown: handleListKey,
                inputRef: searchRef
              }
            : undefined
        }
        onPick={pick}
        onHover={setActiveIndex}
      />
    </>
  );
}

export function ComboInput({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  ariaLabel,
  mono = false
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  mono?: boolean;
}) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const filtered = useMemo(
    () => options.filter((option) => matchesQuery(option, query)),
    [options, query]
  );
  const outsideRefs = useMemo(() => [wrapRef, panelRef], []);

  useOutsideClose(outsideRefs, open, () => setOpen(false));

  function showAll() {
    if (disabled || options.length === 0) return;
    setQuery("");
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value)
      )
    );
    setOpen(true);
  }

  function pick(option: SelectOption) {
    onChange(option.value);
    setOpen(false);
    inputRef.current?.focus();
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        showAll();
      }
      return;
    }
    const moved = nextIndex(e.key, activeIndex, filtered.length);
    if (moved !== null && e.key !== "Home" && e.key !== "End") {
      e.preventDefault();
      setActiveIndex(moved);
    } else if (e.key === "Enter") {
      const option = filtered[activeIndex];
      if (option) {
        e.preventDefault();
        pick(option);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <>
      <div
        ref={wrapRef}
        className={`neu-inset flex items-center min-h-[40px] w-full ${disabled ? "opacity-50" : ""}`}
      >
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          aria-activedescendant={
            open && filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined
          }
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            setQuery(e.target.value);
            setActiveIndex(0);
            if (options.length > 0) setOpen(true);
          }}
          onKeyDown={handleKey}
          className={`flex-1 min-w-0 bg-transparent border-0 outline-none px-3 py-2 ${mono ? "font-mono-num text-[13px]" : "text-[14px]"}`}
          style={{ color: "var(--text)" }}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled || options.length === 0}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (open ? setOpen(false) : showAll())}
          className="h-full px-2.5 bg-transparent border-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            style={{ color: "var(--text-3)" }}
          />
        </button>
      </div>
      <OptionsPanel
        listId={listId}
        anchor={wrapRef}
        panelRef={panelRef}
        open={open}
        options={filtered}
        activeIndex={activeIndex}
        selectedValue={value}
        onPick={pick}
        onHover={setActiveIndex}
      />
    </>
  );
}
