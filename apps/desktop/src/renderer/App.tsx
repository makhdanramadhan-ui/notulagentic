import { useEffect, useState } from "react";
import {
  CalendarClock,
  Columns2,
  Download,
  FileText,
  History,
  Home,
  Loader2,
  Moon,
  Plug,
  RefreshCw,
  Sliders,
  Sun,
  Workflow,
  X
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useText } from "./i18n/useText";
import { useUiStore, type Screen } from "./store/uiStore";
import type { UpdateState } from "./vite-env";
import { TitleBar } from "./components/TitleBar";
import { AuroraBackground, NeuButton, ToastStack } from "./components/ui/Primitives";
import { AutomationScreen } from "./screens/AutomationScreen";
import { CompareScreen } from "./screens/CompareScreen";
import { HistoryScreen } from "./screens/HistoryScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { ProcessingScreen } from "./screens/ProcessingScreen";
import { ReadyScreen } from "./screens/ReadyScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { SourcePanel } from "./screens/SourcePanel";
import { ProvidersScreen } from "./screens/ProvidersScreen";
import { StartupStatus } from "./screens/StartupStatus";
import { WelcomeModal } from "./screens/WelcomeModal";

const EASE_SPRING = [0.22, 1, 0.36, 1] as const;

export function App() {
  const {
    theme,
    reducedTransparency,
    reducedMotion,
    onboarded,
    screen,
    runtime,
    toasts,
    setTheme,
    setScreen,
    setRuntime,
    dismissToast
  } = useUiStore();
  const [welcomeOpen, setWelcomeOpen] = useState(!onboarded);
  const [providerCount, setProviderCount] = useState(0);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<Screen | null>(null);
  const tr = useText();

  useEffect(() => {
    void window.notulagentic.getStatus().then(setRuntime);
    return window.notulagentic.onStatus(setRuntime);
  }, [setRuntime]);

  useEffect(() => {
    void window.notulagentic.getUpdateState().then(setUpdateState);
    return window.notulagentic.onUpdateState((next) => {
      setUpdateState(next);
      if (next.status === "available" || next.status === "downloaded") {
        setUpdateDismissed(false);
      }
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-reduced-transparency", String(reducedTransparency));
    root.setAttribute("data-reduced-motion", String(reducedMotion));
  }, [theme, reducedTransparency, reducedMotion]);

  useEffect(() => {
    void window.notulagentic.setTitleBarTheme(theme);
  }, [theme]);

  const engineReady = runtime.engine === "ready";
  const allReady = engineReady && runtime.workflow === "ready" && runtime.n8n === "ready";

  useEffect(() => {
    if (!engineReady) return;
    void window.notulagentic
      .listProviders()
      .then((list) => setProviderCount(list.length))
      .catch(() => setProviderCount(0));
  }, [engineReady, screen]);

  const navItems: Array<{ id: Screen; label: string; icon: typeof Home }> = [
    { id: "home", label: tr("Beranda", "Home"), icon: Home },
    { id: "history", label: tr("Riwayat", "History"), icon: History },
    { id: "compare", label: tr("Bandingkan", "Compare"), icon: Columns2 },
    { id: "automation", label: "Automation", icon: CalendarClock },
    { id: "workflow", label: tr("Workflow", "Workflows"), icon: Workflow },
    { id: "providers", label: tr("Konek Provider", "Connect Provider"), icon: Plug },
    { id: "settings", label: tr("Tampilan", "Appearance"), icon: Sliders }
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <div className="relative h-screen overflow-hidden flex flex-col pt-10">
        <AuroraBackground />
        <TitleBar
          title={navItems.find((n) => n.id === screen)?.label ?? tr("NotulAgentic", "NotulAgentic")}
          update={updateState}
        />

        <div className="relative z-10 flex-1 min-h-0 flex gap-4 p-4 max-w-[1600px] w-full mx-auto">
          <nav
            aria-label={tr("Navigasi utama", "Main navigation")}
            className="w-[236px] shrink-0 hidden md:flex flex-col justify-between glass-panel p-4"
          >
            <div className="flex flex-col gap-1.5" onMouseLeave={() => setHoveredNav(null)}>
              <div className="px-2.5 py-2 mb-2 flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-text)",
                    boxShadow: "var(--neu-raised-sm)"
                  }}
                >
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-[18px] font-bold tracking-tight">
                  {tr("NotulAgentic", "NotulAgentic")}
                </span>
              </div>

              {navItems.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScreen(item.id)}
                    onMouseEnter={() => setHoveredNav(item.id)}
                    onFocus={() => setHoveredNav(item.id)}
                    onBlur={() => setHoveredNav(null)}
                    className="relative min-h-[42px] px-3.5 py-2 rounded-[12px] flex items-center gap-3 text-[14px] font-medium border-0 bg-transparent cursor-pointer"
                    style={{ color: active ? "var(--accent-text)" : "var(--text)" }}
                  >
                    {hoveredNav === item.id && !active ? (
                      <motion.span
                        layoutId="sidebar-hover-pill"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ type: "spring", stiffness: 520, damping: 38 }}
                        className="absolute inset-0 rounded-[12px]"
                        style={{
                          background: "var(--glass-strong)",
                          boxShadow: "var(--neu-raised-sm)"
                        }}
                      />
                    ) : null}
                    {active ? (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-[12px]"
                        style={{
                          background: "var(--accent)",
                          boxShadow: "var(--neu-raised-sm)"
                        }}
                      />
                    ) : null}
                    <motion.span
                      className="relative z-10 flex items-center gap-3"
                      animate={{ x: hoveredNav === item.id && !active ? 3 : 0 }}
                      transition={{ type: "spring", stiffness: 520, damping: 34 }}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </motion.span>
                  </button>
                );
              })}
            </div>

            <div
              className="p-3.5 rounded-[14px] border text-[12px] flex flex-col gap-1"
              style={{ background: "var(--bg)", borderColor: "var(--border)" }}
            >
              <div className="font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ background: "var(--accent-2)" }} />
                {providerCount > 0
                  ? tr(
                      `LLM: ${providerCount} provider`,
                      `LLM: ${providerCount} provider${providerCount > 1 ? "s" : ""}`
                    )
                  : tr("Tanpa LLM", "Without LLM")}
              </div>
              <div className="flex items-center gap-1.5" style={{ color: "var(--text-3)" }}>
                {allReady || runtime.error ? null : <Loader2 className="w-3 h-3 animate-spin" />}
                {allReady
                  ? tr("Engine & n8n aktif", "Engine & n8n running")
                  : runtime.error
                    ? tr("Layanan berhenti, tekan Coba lagi", "Services stopped, press Retry")
                    : tr("Menyiapkan engine & n8n…", "Starting engine & n8n…")}
              </div>
            </div>
          </nav>

          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-4">
            <header className="glass-panel px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold text-[15px]">
                <span className="md:hidden">{tr("NotulAgentic", "NotulAgentic")} · </span>
                <span>
                  {navItems.find((n) => n.id === screen)?.label ??
                    tr("NotulAgentic", "NotulAgentic")}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <NeuButton
                  aria-label={theme === "light" ? tr("Gelap", "Dark") : tr("Terang", "Light")}
                  onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                >
                  {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <span className="hidden sm:inline">
                    {theme === "light" ? tr("Gelap", "Dark") : tr("Terang", "Light")}
                  </span>
                </NeuButton>
              </div>
            </header>

            {allReady ? null : <StartupStatus status={runtime} />}

            <AnimatePresence>
              {updateState &&
              !updateDismissed &&
              (updateState.status === "available" ||
                updateState.status === "downloading" ||
                updateState.status === "downloaded") ? (
                <motion.div
                  key="update-banner"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: EASE_SPRING }}
                  className="glass-panel px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                    >
                      {updateState.status === "downloading" ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold">
                        {updateState.status === "available"
                          ? tr(
                              `Update v${updateState.latestVersion} tersedia`,
                              `Update v${updateState.latestVersion} available`
                            )
                          : updateState.status === "downloading"
                            ? tr(
                                `Mengunduh NotulAgentic v${updateState.latestVersion}... ${updateState.progress ?? 0}%`,
                                `Downloading NotulAgentic v${updateState.latestVersion}... ${updateState.progress ?? 0}%`
                              )
                            : tr(
                                `Update v${updateState.latestVersion} siap dipasang`,
                                `Update v${updateState.latestVersion} ready to install`
                              )}
                      </div>
                      {updateState.status === "downloading" ? (
                        <div
                          className="mt-1.5 h-1.5 w-full max-w-xs rounded-full overflow-hidden"
                          style={{ background: "var(--bg)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${updateState.progress ?? 0}%`,
                              background: "var(--accent)"
                            }}
                          />
                        </div>
                      ) : (
                        <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
                          {updateState.status === "available"
                            ? tr(
                                "Unduh dan pasang langsung dari aplikasi tanpa perlu buka browser.",
                                "Download and install from inside the app, no browser needed."
                              )
                            : tr(
                                "Aplikasi akan ditutup sebentar untuk memasang versi terbaru lalu terbuka kembali.",
                                "The app closes briefly to install the new version, then reopens."
                              )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {updateState.status === "available" ? (
                      <NeuButton
                        variant="primary"
                        onClick={() => void window.notulagentic.downloadUpdate()}
                      >
                        <Download className="w-4 h-4" /> {tr("Unduh update", "Download update")}
                      </NeuButton>
                    ) : null}
                    {updateState.status === "downloaded" ? (
                      <NeuButton
                        variant="primary"
                        onClick={() => void window.notulagentic.installUpdate()}
                      >
                        <RefreshCw className="w-4 h-4" />{" "}
                        {tr("Restart & pasang", "Restart & install")}
                      </NeuButton>
                    ) : null}
                    {updateState.status !== "downloading" ? (
                      <NeuButton
                        aria-label={tr("Tutup notifikasi update", "Dismiss update notice")}
                        onClick={() => setUpdateDismissed(true)}
                      >
                        <X className="w-4 h-4" />
                      </NeuButton>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col xl:flex-row gap-4 min-w-0">
              <main className="flex-1 min-w-0 glass-panel p-6 overflow-x-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={screen}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE_SPRING }}
                  >
                    {!engineReady ? (
                      <div className="py-16 flex flex-col items-center gap-3 text-center">
                        <Loader2
                          className="w-6 h-6 animate-spin"
                          style={{ color: "var(--accent)" }}
                        />
                        <p className="m-0 text-[14px] max-w-md" style={{ color: "var(--text-2)" }}>
                          {tr(
                            "Engine lokal sedang dinyalakan. Biasanya hanya beberapa detik.",
                            "The local engine is starting. This usually takes a few seconds."
                          )}
                        </p>
                      </div>
                    ) : null}
                    {engineReady && screen === "home" ? <HomeScreen /> : null}
                    {engineReady && screen === "ready" ? <ReadyScreen /> : null}
                    {engineReady && screen === "processing" ? <ProcessingScreen /> : null}
                    {engineReady && screen === "result" ? <ResultScreen /> : null}
                    {engineReady && screen === "history" ? <HistoryScreen /> : null}
                    {engineReady && screen === "compare" ? <CompareScreen /> : null}
                    {engineReady && screen === "automation" ? <AutomationScreen /> : null}
                    {engineReady && screen === "providers" ? <ProvidersScreen /> : null}
                    {engineReady && screen === "workflow" ? (
                      <div className="flex flex-col gap-4">
                        <h1 className="text-[22px] font-bold m-0">{tr("Workflow", "Workflows")}</h1>
                        <p className="text-[14px] m-0" style={{ color: "var(--text-2)" }}>
                          {tr(
                            "Workflow bawaan berjalan di n8n lokal",
                            "Bundled workflows run on embedded n8n"
                          )}{" "}
                          ({runtime.n8nUrl ?? tr("menyiapkan…", "starting…")}).
                        </p>
                        <ul className="list-none p-0 m-0 flex flex-col gap-2.5 text-[14px]">
                          {[
                            "na-document-v1",
                            "na-data-v1",
                            "na-chat-v1",
                            "na-meeting-v1",
                            "na-error-v1"
                          ].map((wf) => (
                            <li
                              key={wf}
                              className="px-4 py-3 rounded-[14px] border flex items-center justify-between"
                              style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                            >
                              <span className="font-mono-num">{wf}</span>
                              <span className="text-[12px] font-medium text-emerald-600">
                                {runtime.n8n === "ready"
                                  ? tr("Aktif", "Active")
                                  : tr("Menunggu n8n", "Waiting for n8n")}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div>
                          <NeuButton
                            variant="primary"
                            disabled={runtime.n8n !== "ready"}
                            onClick={() => void window.notulagentic.openN8nEditor()}
                          >
                            {tr("Buka editor n8n", "Open n8n editor")}
                          </NeuButton>
                        </div>
                      </div>
                    ) : null}
                    {engineReady && screen === "settings" ? (
                      <SettingsScreen onOpenWelcome={() => setWelcomeOpen(true)} />
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </main>

              <AnimatePresence>
                {screen === "result" ? (
                  <motion.div
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 16 }}
                    transition={{ duration: 0.24, ease: EASE_SPRING }}
                    className="w-full xl:w-[360px] shrink-0"
                  >
                    <SourcePanel />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <WelcomeModal open={welcomeOpen} onClose={() => setWelcomeOpen(false)} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
