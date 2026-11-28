import { useEffect, useState } from "react";
import {
  CalendarClock,
  Columns2,
  Download,
  FileText,
  History,
  Home,
  Moon,
  RefreshCw,
  Sliders,
  Sun,
  Workflow,
  X
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { TRANSLATIONS } from "./i18n/translations";
import { useUiStore, type Screen } from "./store/uiStore";
import type { UpdateState } from "./vite-env";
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
import { SplashScreen } from "./screens/SplashScreen";
import { WizardScreen } from "./screens/WizardScreen";

const EASE_SPRING = [0.22, 1, 0.36, 1] as const;

export function App() {
  const {
    lang,
    theme,
    reducedTransparency,
    reducedMotion,
    screen,
    runtime,
    toasts,
    setTheme,
    setScreen,
    setRuntime,
    dismissToast
  } = useUiStore();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const t = TRANSLATIONS[lang];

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

  const isReady =
    runtime.engine === "ready" && runtime.workflow === "ready" && runtime.n8n === "ready";

  if (!isReady) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        <AuroraBackground />
        <SplashScreen status={runtime} />
      </MotionConfig>
    );
  }

  const navItems: Array<{ id: Screen; label: string; icon: typeof Home }> = [
    { id: "home", label: t.navHome, icon: Home },
    { id: "history", label: t.navHistory, icon: History },
    { id: "compare", label: lang === "id" ? "Bandingkan" : "Compare", icon: Columns2 },
    { id: "automation", label: "Automation", icon: CalendarClock },
    { id: "workflow", label: t.navWorkflow, icon: Workflow },
    { id: "settings", label: t.navSettings, icon: Sliders }
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <div className="relative min-h-screen flex flex-col">
        <AuroraBackground />

        <div className="relative z-10 flex-1 flex gap-4 p-4 max-w-[1600px] w-full mx-auto">
          <nav
            aria-label="Navigasi utama"
            className="w-[236px] shrink-0 hidden md:flex flex-col justify-between glass-panel p-4"
          >
            <div className="flex flex-col gap-1.5">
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
                <span className="text-[18px] font-bold tracking-tight">{t.appName}</span>
              </div>

              {navItems.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScreen(item.id)}
                    className="relative min-h-[42px] px-3.5 py-2 rounded-[12px] flex items-center gap-3 text-[14px] font-medium border-0 bg-transparent cursor-pointer"
                    style={{ color: active ? "var(--accent-text)" : "var(--text)" }}
                  >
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
                    <Icon className="relative z-10 w-4 h-4" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="p-3.5 rounded-[14px] border text-[12px] flex flex-col gap-1"
              style={{ background: "var(--bg)", borderColor: "var(--border)" }}
            >
              <div className="font-semibold flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: "var(--accent-2)" }}
                />
                {t.modeDeterministic}
              </div>
              <div style={{ color: "var(--text-3)" }}>Engine & n8n aktif</div>
            </div>
          </nav>

          <div className="flex-1 min-w-0 flex flex-col gap-4">
            <header className="glass-panel px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold text-[15px]">
                <span className="md:hidden">{t.appName} · </span>
                <span>{navItems.find((n) => n.id === screen)?.label ?? t.appName}</span>
              </div>

              <div className="flex items-center gap-2">
                <NeuButton
                  aria-label={theme === "light" ? t.themeDark : t.themeLight}
                  onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                >
                  {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <span className="hidden sm:inline">
                    {theme === "light" ? t.themeDark : t.themeLight}
                  </span>
                </NeuButton>
              </div>
            </header>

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
                          ? `Update v${updateState.latestVersion} tersedia`
                          : updateState.status === "downloading"
                            ? `Mengunduh NotulAgentic v${updateState.latestVersion}... ${updateState.progress ?? 0}%`
                            : `Update v${updateState.latestVersion} siap dipasang`}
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
                            ? "Unduh dan pasang langsung dari aplikasi tanpa perlu buka browser."
                            : "Aplikasi akan ditutup sebentar untuk memasang versi terbaru lalu terbuka kembali."}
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
                        <Download className="w-4 h-4" /> Unduh Update
                      </NeuButton>
                    ) : null}
                    {updateState.status === "downloaded" ? (
                      <NeuButton
                        variant="primary"
                        onClick={() => void window.notulagentic.installUpdate()}
                      >
                        <RefreshCw className="w-4 h-4" /> Restart & Pasang
                      </NeuButton>
                    ) : null}
                    {updateState.status !== "downloading" ? (
                      <NeuButton
                        aria-label="Tutup notifikasi update"
                        onClick={() => setUpdateDismissed(true)}
                      >
                        <X className="w-4 h-4" />
                      </NeuButton>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className="flex-1 flex flex-col xl:flex-row gap-4 min-w-0">
              <main className="flex-1 min-w-0 glass-panel p-6 overflow-x-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={screen}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE_SPRING }}
                  >
                    {screen === "home" ? <HomeScreen /> : null}
                    {screen === "ready" ? <ReadyScreen /> : null}
                    {screen === "processing" ? <ProcessingScreen /> : null}
                    {screen === "result" ? <ResultScreen /> : null}
                    {screen === "history" ? <HistoryScreen /> : null}
                    {screen === "compare" ? <CompareScreen /> : null}
                    {screen === "automation" ? <AutomationScreen /> : null}
                    {screen === "workflow" ? (
                      <div className="flex flex-col gap-4">
                        <h1 className="text-[22px] font-bold m-0">{t.navWorkflow}</h1>
                        <p className="text-[14px] m-0" style={{ color: "var(--text-2)" }}>
                          Workflow bawaan berjalan di n8n lokal ({runtime.n8nUrl}).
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
                              <span className="text-[12px] font-medium text-emerald-600">Aktif</span>
                            </li>
                          ))}
                        </ul>
                        <div>
                          <NeuButton
                            variant="primary"
                            onClick={() => void window.notulagentic.openN8nEditor()}
                          >
                            {t.openN8nEditor}
                          </NeuButton>
                        </div>
                      </div>
                    ) : null}
                    {screen === "settings" ? (
                      <SettingsScreen onOpenWizard={() => setWizardOpen(true)} />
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

        <WizardScreen open={wizardOpen} onClose={() => setWizardOpen(false)} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
