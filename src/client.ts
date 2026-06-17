import { spawn } from "node:child_process";
import type { RawTool, Finding } from "./types.js";

export interface LiveResult {
  tools: RawTool[];
  server: { name?: string; version?: string; protocolVersion?: string };
  /** Protocol-level findings gathered during the handshake. */
  findings: Finding[];
}

interface JsonRpc {
  id?: unknown;
  result?: { serverInfo?: { name?: string; version?: string }; protocolVersion?: string; capabilities?: Record<string, unknown>; tools?: unknown };
  error?: unknown;
}

/**
 * Speak MCP over stdio to a live server: spawn it, run the
 * initialize → notifications/initialized → tools/list handshake, and return its
 * tools plus any protocol findings. Newline-delimited JSON-RPC; non-JSON stdout
 * lines (server logs) are ignored. Self-protecting via a hard timeout.
 */
export function probeServer(command: string, args: string[], opts: { timeoutMs?: number } = {}): Promise<LiveResult> {
  const timeoutMs = opts.timeoutMs ?? 15_000;

  return new Promise<LiveResult>((resolve, reject) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    } catch (e) {
      return reject(e);
    }

    const findings: Finding[] = [];
    const pending = new Map<number, (msg: JsonRpc) => void>();
    let buf = "";
    let stderr = "";
    let settled = false;
    let server: LiveResult["server"] = {};

    const timer = setTimeout(() => done(new Error(`server didn't complete the MCP handshake within ${timeoutMs} ms`)), timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      try {
        child.kill("SIGKILL");
      } catch {
        /* already gone */
      }
    }
    function done(err: Error | null, tools?: RawTool[]) {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve({ tools: tools ?? [], server, findings });
    }

    child.on("error", (e) =>
      done((e as NodeJS.ErrnoException).code === "ENOENT" ? new Error(`"${command}" is not installed or not on your PATH.`) : (e as Error)),
    );
    child.stderr!.on("data", (d) => (stderr += d));
    child.on("close", (code) => {
      if (!settled) done(new Error(`server exited (code ${code}) before tools/list.${stderr.trim() ? ` stderr: ${stderr.trim().slice(0, 200)}` : ""}`));
    });
    child.stdout!.on("data", (d) => {
      buf += d;
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let msg: JsonRpc;
        try {
          msg = JSON.parse(line) as JsonRpc;
        } catch {
          continue; // a log line, not JSON-RPC
        }
        if (typeof msg.id === "number" && pending.has(msg.id)) {
          const cb = pending.get(msg.id)!;
          pending.delete(msg.id);
          cb(msg);
        }
      }
    });

    const send = (m: unknown) => child.stdin!.write(JSON.stringify(m) + "\n");
    const request = (id: number, method: string, params: unknown) =>
      new Promise<JsonRpc>((res) => {
        pending.set(id, res);
        send({ jsonrpc: "2.0", id, method, params });
      });

    void (async () => {
      try {
        const init = await request(1, "initialize", {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "oh-my-mcp", version: "0.1.0" },
        });
        if (init.error) return done(new Error(`initialize failed: ${JSON.stringify(init.error).slice(0, 200)}`));
        const r = init.result ?? {};
        server = { name: r.serverInfo?.name, version: r.serverInfo?.version, protocolVersion: r.protocolVersion };
        if (!r.serverInfo?.name) findings.push({ severity: "warning", category: "protocol", rule: "no-server-info", message: "initialize is missing serverInfo.name." });
        if (!r.protocolVersion) findings.push({ severity: "warning", category: "protocol", rule: "no-protocol-version", message: "initialize is missing protocolVersion." });
        if (!r.capabilities || (r.capabilities as Record<string, unknown>)["tools"] === undefined)
          findings.push({ severity: "info", category: "protocol", rule: "no-tools-capability", message: "Server didn't advertise a 'tools' capability." });

        send({ jsonrpc: "2.0", method: "notifications/initialized" });

        const list = await request(2, "tools/list", {});
        if (list.error) return done(new Error(`tools/list failed: ${JSON.stringify(list.error).slice(0, 200)}`));
        const tools = list.result?.tools;
        if (!Array.isArray(tools)) {
          findings.push({ severity: "error", category: "protocol", rule: "bad-tools-list", message: "tools/list result has no 'tools' array." });
          return done(null, []);
        }
        done(null, tools.filter((t) => typeof t === "object" && t !== null) as RawTool[]);
      } catch (e) {
        done(e as Error);
      }
    })();
  });
}
