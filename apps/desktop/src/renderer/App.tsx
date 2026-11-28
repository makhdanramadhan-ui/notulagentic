import { useEffect } from "react";
import { History, Home, Moon, Sliders, Sun, Workflow } from "lucide-react";
import { TRANSLATIONS } from "./i18n/translations";
import { useUiStore, type Screen } from "./store/uiStore";
import {
  AuroraBackground,
  GlassPanel,
  NeuButton,
  NeuSegmented,
  NeuToggle,
  ToastStack
} from "./components/ui/Primitives";
import { HistoryScreen } from "./screens/HistoryScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { ProcessingScreen } from "./screens/ProcessingScreen";
import { ReadyScreen } from "./screens/ReadyScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { SourcePanel } from "./screens/SourcePanel";
import { SplashScreen } from "./screens/SplashScreen";

export function App() {
  const {
    lang,
    theme,
    reducedTransparency,
    reducedMotion,
    screen,
    runtime,
    toasts,
    setLang,
    setTheme,
    setReducedTransparency,
    setReducedMotion,
    setScreen,
    setRuntime,
    dismissToast
  } = useUiStore();
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    void window.notulagentic.getStatus().then(setRuntime);
    return window.notulagentic.onStatus(setRuntime);
  }, [setRuntime]);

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
      <>
        <AuroraBackground />
        <SplashScreen status={runtime} />
      </>
    );
  }

  const navItems: Array<{ id: Screen; label: string; icon: typeof Home }> = [
    { id: "home", label: t.navHome, icon: Home },
    { id: "history", label: t.navHistory, icon: History },
    { id: "workflow", label: t.navWorkflow, icon: Workflow },
    { id: "settings", label: t.navSettings, icon: Sliders }
  ];

  return (
    <div className="relative min-h-screen flex flex-col">
      <AuroraBackground />

      <div className="relative z-10 flex-1 flex gap-4 p-4 max-w-[1600px] w-full mx-auto">
        <nav
          aria-label="Navigasi utama"
          className="w-[228px] shrink-0 hidden md:flex flex-col justify-between glass-panel p-4"
        >
          <div className="flex flex-col gap-2">
            <div className="px-3 py-2 text-[18px] font-bold tracking-tight">{t.appName}</div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className="min-h-[40px] px-3 py-2 rounded-[12px] flex items-center gap-3 text-[14px] font-medium border cursor-pointer transition-transform"
                  style={
                    active
                      ? {
                          background: "var(--accent)",
                          color: "var(--accent-text)",
                          borderColor: "transparent",
                          boxShadow: "var(--neu-raised-sm)"
                        }
                      : {
                          background: "transparent",
                          color: "var(--text)",
                          borderColor: "transparent"
                        }
                  }
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            className="p-3 rounded-[14px] border text-[12px]"
            style={{ background: "var(--bg)", borderColor: "var(--border)" }}
          >
            <div className="font-semibold">{t.modeDeterministic}</div>
            <div style={{ color: "var(--text-3)" }}>Engine & n8n aktif</div>
          </div>
        </nav>

        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <header className="glass-panel px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold text-[15px]">
              <span className="md:hidden">{t.appName} · </span>
              <span>
                {navItems.find((n) => n.id === screen)?.label ?? t.appName}
              </span>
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

          <div className="flex-1 flex flex-col xl:flex-row gap-4 min-w-0">
            <main className="flex-1 min-w-0 glass-panel p-6">
              {screen === "home" ? <HomeScreen /> : null}
              {screen === "ready" ? <ReadyScreen /> : null}
              {screen === "processing" ? <ProcessingScreen /> : null}
              {screen === "result" ? <ResultScreen /> : null}
              {screen === "history" ? <HistoryScreen /> : null}
              {screen === "workflow" ? (
                <div className="flex flex-col gap-4">
                  <h1 className="text-[22px] font-bold m-0">{t.navWorkflow}</h1>
                  <p className="text-[14px] m-0" style={{ color: "var(--text-2)" }}>
                    Workflow bawaan berjalan di n8n lokal ({runtime.n8nUrl}).
                  </p>
                  <ul className="list-none p-0 m-0 flex flex-col gap-2 text-[14px]">
                    {["na-document-v1", "na-data-v1", "na-chat-v1", "na-error-v1"].map((wf) => (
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
                <div className="flex flex-col gap-5 max-w-lg">
                  <h1 className="text-[22px] font-bold m-0">{t.navSettings}</h1>
                  <GlassPanel className="p-5 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{t.language}</span>
                      <NeuSegmented
                        ariaLabel={t.language}
                        value={lang}
                        onChange={setLang}
                        options={[
                          { value: "id", label: "Indonesia" },
                          { value: "en", label: "English" }
                        ]}
                      />
                    </div>
                    <NeuToggle
                      label={t.reducedTransparency}
                      checked={reducedTransparency}
                      onChange={setReducedTransparency}
                    />
                    <NeuToggle
                      label={t.reducedMotion}
                      checked={reducedMotion}
                      onChange={setReducedMotion}
                    />
                  </GlassPanel>
                </div>
              ) : null}
            </main>

            {screen === "result" ? <SourcePanel /> : null}
          </div>
        </div>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
