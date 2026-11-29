import type { CompiledN8nWorkflow } from "./compile.js";

export interface N8nDeployerOptions {
  n8nUrl?: string;
  ownerEmail?: string;
  ownerPassword?: string;
}

export function createN8nDeployer(opts: N8nDeployerOptions) {
  let cachedCookie: string | null = null;

  async function login(): Promise<string | null> {
    if (!opts.n8nUrl || !opts.ownerEmail || !opts.ownerPassword) return null;
    const base = opts.n8nUrl.replace(/\/$/, "");
    const res = await fetch(`${base}/rest/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        emailOrLdapLoginId: opts.ownerEmail,
        password: opts.ownerPassword
      })
    });
    if (!res.ok) return null;
    const cookies = res.headers.getSetCookie?.() ?? [];
    cachedCookie = cookies.map((c) => c.split(";")[0]).join("; ");
    return cachedCookie || null;
  }

  async function restFetch(endpoint: string, init: RequestInit = {}): Promise<Response> {
    const base = opts.n8nUrl!.replace(/\/$/, "");
    let cookie = cachedCookie ?? (await login());
    const makeHeaders = (c: string | null) => {
      const h = new Headers(init.headers);
      if (c) h.set("cookie", c);
      if (init.body && !h.has("content-type")) h.set("content-type", "application/json");
      return h;
    };
    let res = await fetch(`${base}${endpoint}`, { ...init, headers: makeHeaders(cookie) });
    if (res.status === 401) {
      cookie = await login();
      res = await fetch(`${base}${endpoint}`, { ...init, headers: makeHeaders(cookie) });
    }
    return res;
  }

  return async function deploy(req: {
    action: "activate" | "pause" | "delete";
    routineId: string;
    workflow?: CompiledN8nWorkflow;
    workflowId?: string | null;
  }): Promise<{ workflowId?: string } | void> {
    if (!opts.n8nUrl || !opts.ownerEmail || !opts.ownerPassword) {
      throw new Error("n8n belum siap: URL atau akun pemilik lokal tidak tersedia");
    }

    if (req.action === "delete" && req.workflowId) {
      const res = await restFetch(`/rest/workflows/${encodeURIComponent(req.workflowId)}/archive`, {
        method: "POST",
        body: "{}"
      });
      const alreadyGone = res.status === 400 || res.status === 403 || res.status === 404;
      if (!res.ok && !alreadyGone) {
        throw new Error(`Gagal menghapus workflow n8n (HTTP ${res.status})`);
      }
      return;
    }

    if (req.action === "pause" && req.workflowId) {
      const res = await restFetch(`/rest/workflows/${encodeURIComponent(req.workflowId)}/deactivate`, {
        method: "POST",
        body: "{}"
      });
      if (!res.ok && res.status !== 404) {
        throw new Error(`Gagal menjeda workflow n8n (HTTP ${res.status})`);
      }
      return;
    }

    if (req.action === "activate" && req.workflow) {
      const payload = {
        name: req.workflow.name,
        active: false,
        nodes: req.workflow.nodes,
        connections: req.workflow.connections,
        settings: req.workflow.settings
      };

      let wfId = req.workflowId ?? "";
      let versionId = "";

      if (wfId) {
        const patchRes = await restFetch(`/rest/workflows/${encodeURIComponent(wfId)}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        if (patchRes.ok) {
          const body = (await patchRes.json()) as { data?: { id?: string; versionId?: string } };
          wfId = body.data?.id ?? wfId;
          versionId = body.data?.versionId ?? "";
        } else {
          wfId = "";
        }
      }

      if (!wfId) {
        const createRes = await restFetch("/rest/workflows", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (!createRes.ok) {
          throw new Error(`Gagal memasang workflow n8n (HTTP ${createRes.status})`);
        }
        const body = (await createRes.json()) as { data?: { id?: string; versionId?: string } };
        wfId = body.data?.id ?? req.workflow.id;
        versionId = body.data?.versionId ?? "";
      }

      const actRes = await restFetch(`/rest/workflows/${encodeURIComponent(wfId)}/activate`, {
        method: "POST",
        body: JSON.stringify(versionId ? { versionId } : {})
      });
      if (!actRes.ok) {
        throw new Error(`Gagal mengaktifkan workflow n8n (HTTP ${actRes.status})`);
      }
      return { workflowId: wfId };
    }
  };
}
