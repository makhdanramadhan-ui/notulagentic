import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, LogIn, RefreshCw, XCircle } from "lucide-react";
import type { CliAgent, CliAgentStatus } from "@notulagentic/shared";
import { NeuButton } from "../../components/ui/Primitives";
import { useText } from "../../i18n/useText";
import { errorText } from "../../lib/errorText";

const IS_WINDOWS = navigator.userAgent.includes("Windows");

export const CLI_AGENT_INFO: Record<
  CliAgent,
  { name: string; account: string; install: string | null; docsUrl: string }
> = {
  codex: {
    name: "Codex CLI",
    account: "ChatGPT",
    install: "npm install -g @openai/codex",
    docsUrl: "https://developers.openai.com/codex/cli"
  },
  claude: {
    name: "Claude Code",
    account: "Claude",
    install: IS_WINDOWS
      ? "irm https://claude.ai/install.ps1 | iex"
      : "curl -fsSL https://claude.ai/install.sh | bash",
    docsUrl: "https://code.claude.com/docs/en/setup"
  },
  antigravity: {
    name: "Antigravity CLI",
    account: "Google",
    install: null,
    docsUrl: "https://antigravity.google/docs/getting-started"
  }
};

export function CliConnect({
  agent,
  onStatus
}: {
  agent: CliAgent;
  onStatus: (status: CliAgentStatus | null) => void;
}) {
  const tr = useText();
  const info = CLI_AGENT_INFO[agent];
  const [status, setStatus] = useState<CliAgentStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginOpened, setLoginOpened] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const next = await window.notulagentic.getCliStatus(agent);
      setStatus(next);
      onStatus(next);
    } catch (err) {
      setStatus(null);
      onStatus(null);
      setError(errorText(err));
    } finally {
      setChecking(false);
    }
  }, [agent, onStatus]);

  useEffect(() => {
    setLoginOpened(false);
    void check();
  }, [check]);

  async function login() {
    await window.notulagentic.openCliLogin(agent);
    setLoginOpened(true);
  }

  const steps = [
    tr(
      `Login ini memakai ${info.name} resmi, jadi kuota langganan ${info.account} Anda dipakai lewat jalur yang diizinkan, tanpa API key.`,
      `This sign-in uses the official ${info.name}, so your ${info.account} plan is used through the approved route, with no API key.`
    ),
    info.install
      ? tr(
          `Pasang ${info.name} sekali saja. Buka Terminal / PowerShell, jalankan perintah di bawah.`,
          `Install ${info.name} once. Open Terminal / PowerShell and run the command below.`
        )
      : tr(
          `Pasang ${info.name} sekali saja dari situs resminya.`,
          `Install ${info.name} once from its official site.`
        ),
    tr(
      `Tekan Login. Jendela terminal terbuka dan browser meminta Anda masuk ke akun ${info.account}.`,
      `Press Sign in. A terminal window opens and your browser asks you to sign in to ${info.account}.`
    ),
    tr(
      "Setelah selesai, tekan Cek status, lalu Ambil daftar model.",
      "When done, press Check status, then Fetch models."
    )
  ];

  return (
    <div className="flex flex-col gap-3">
      <div
        className="p-4 rounded-[14px] text-[13px] flex flex-col gap-2"
        style={{ background: "var(--bg)" }}
      >
        <div className="font-semibold">
          {tr(`Login akun ${info.account}`, `Sign in with ${info.account}`)}
        </div>
        <ol
          className="m-0 pl-5 list-decimal flex flex-col gap-1"
          style={{ color: "var(--text-2)" }}
        >
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {info.install ? (
          <code
            className="font-mono-num text-[12px] px-3 py-2 rounded-[10px] break-all select-all"
            style={{ background: "var(--glass)", border: "1px solid var(--border)" }}
          >
            {info.install}
          </code>
        ) : null}
        <div>
          <a
            href={info.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium"
            style={{ color: "var(--accent-link)" }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {tr(`Panduan resmi ${info.name}`, `Official ${info.name} guide`)}
          </a>
        </div>
      </div>

      <div
        className="p-3.5 rounded-[14px] border flex flex-wrap items-center justify-between gap-3 text-[13px]"
        style={{ background: "var(--bg)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {status?.installed && status.loggedIn ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" style={{ color: "var(--warn)" }} />
          )}
          <span className="min-w-0 break-words">
            {checking
              ? tr("Memeriksa…", "Checking…")
              : error
                ? error
                : !status?.installed
                  ? tr(`${info.name} belum terpasang.`, `${info.name} is not installed.`)
                  : status.loggedIn
                    ? tr(
                        `Tersambung lewat ${info.name}${status.detail ? ` (${status.detail})` : ""}.`,
                        `Connected through ${info.name}${status.detail ? ` (${status.detail})` : ""}.`
                      )
                    : tr(
                        `${info.name} ${status.version ?? ""} terpasang, tapi belum login.`,
                        `${info.name} ${status.version ?? ""} is installed but not signed in.`
                      )}
          </span>
        </div>
        <div className="flex gap-2">
          <NeuButton disabled={checking} onClick={() => void check()}>
            <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
            {tr("Cek status", "Check status")}
          </NeuButton>
          <NeuButton variant="primary" disabled={!status?.installed} onClick={() => void login()}>
            <LogIn className="w-4 h-4" />
            {tr("Login", "Sign in")}
          </NeuButton>
        </div>
      </div>
      {loginOpened ? (
        <p className="m-0 text-[12px]" style={{ color: "var(--text-3)" }}>
          {tr(
            "Selesaikan login di jendela terminal dan browser yang terbuka, lalu tekan Cek status.",
            "Finish signing in in the terminal and browser windows that opened, then press Check status."
          )}
        </p>
      ) : null}
    </div>
  );
}
