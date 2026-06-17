import { readFileSync } from "node:fs";

export interface DiscoveredServer {
  name: string;
  command: string;
  args: string[];
}

/** Does this parsed JSON look like an MCP client config (claude_desktop_config / mcp.json)? */
export function isMcpConfig(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  return typeof o["mcpServers"] === "object" || typeof o["servers"] === "object";
}

/** Pull stdio server definitions out of an MCP client config. */
export function discoverServers(configPath: string): DiscoveredServer[] {
  const raw = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
  const block = (raw["mcpServers"] ?? raw["servers"] ?? {}) as Record<string, unknown>;
  const out: DiscoveredServer[] = [];
  for (const [name, def] of Object.entries(block)) {
    if (def && typeof def === "object" && typeof (def as Record<string, unknown>)["command"] === "string") {
      const d = def as Record<string, unknown>;
      out.push({ name, command: d["command"] as string, args: Array.isArray(d["args"]) ? (d["args"] as string[]) : [] });
    }
  }
  return out;
}
