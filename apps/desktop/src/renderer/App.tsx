import { useEffect, useState } from "react";
import type { RuntimeStatus, SpikeHelloResponse } from "@notulagentic/shared";

const INITIAL_STATUS: RuntimeStatus = {
  engine: "pending",
  n8n: "pending",
  workflow: "pending"
};

export function App() {
  const [status, setStatus] = useState<RuntimeStatus>(INITIAL_STATUS);
  const [message, setMessage] = useState("Halo dari UI NotulAgentic");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<SpikeHelloResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.notulagentic.getStatus().then(setStatus);
    return window.notulagentic.onStatus(setStatus);
  }, []);

  const ready =
    status.engine === "ready" && status.workflow === "ready" && status.n8n === "ready";

  async function handleTest() {
    setBusy(true);
    setError(null);
    setReply(null);
    try {
      const res = await window.notulagentic.runHelloSpike(message);
      setReply(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        padding: 32,
        maxWidth: 760,
        margin: "0 auto",
        color: "#0F172A",
        background: "#E9EEF6",
        minHeight: "100vh",
        boxSizing: "border-box"
      }}
    >
      <h1 style={{ marginTop: 0 }}>NotulAgentic — M0 Spike</h1>
      <p>Verifikasi runtime lokal: Electron + Node 24 bawaan + Engine + embedded n8n.</p>

      <section
        style={{
          background: "rgba(255,255,255,0.75)",
          borderRadius: 16,
          padding: 20,
          marginBottom: 20
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Status Komponen</h2>
        <ul>
          <li>
            Engine: <strong>{status.engine}</strong>{" "}
            {status.engineUrl ? `(${status.engineUrl}, PID ${status.enginePid ?? "-"})` : ""}
          </li>
          <li>
            Workflow (<code>na-hello-v1</code>): <strong>{status.workflow}</strong>
          </li>
          <li>
            n8n: <strong>{status.n8n}</strong>{" "}
            {status.n8nUrl ? `(${status.n8nUrl}, PID ${status.n8nPid ?? "-"})` : ""}
          </li>
        </ul>
        {status.error ? (
          <div style={{ color: "#DC2626", marginTop: 12 }}>
            <p>{status.error}</p>
            <button type="button" onClick={() => void window.notulagentic.retryStartup()}>
              Coba lagi
            </button>
          </div>
        ) : null}
      </section>

      <section
        style={{
          background: "rgba(255,255,255,0.75)",
          borderRadius: 16,
          padding: 20
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Uji Webhook Round-Trip</h2>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1" }}
          />
          <button
            type="button"
            disabled={!ready || busy}
            onClick={() => void handleTest()}
            style={{
              padding: "8px 16px",
              borderRadius: 10,
              border: "none",
              background: ready ? "#4F46E5" : "#94A3B8",
              color: "#FFFFFF",
              cursor: ready ? "pointer" : "not-allowed"
            }}
          >
            {busy ? "Mengirim..." : "Panggil Workflow"}
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => void window.notulagentic.openN8nEditor()}
            style={{ padding: "8px 14px", borderRadius: 10, border: "1px solid #CBD5E1" }}
          >
            Buka Editor n8n
          </button>
        </div>

        {error ? <pre style={{ color: "#DC2626", whiteSpace: "pre-wrap" }}>{error}</pre> : null}
        {reply ? (
          <pre
            style={{
              background: "#0F172A",
              color: "#F1F5F9",
              padding: 14,
              borderRadius: 10,
              overflowX: "auto"
            }}
          >
            {JSON.stringify(reply, null, 2)}
          </pre>
        ) : null}
      </section>
    </main>
  );
}
