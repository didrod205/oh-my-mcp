import type { Config } from "./types.js";

export const DEFAULT_CONFIG: Config = {
  ignore: [],
  contextWarnTokens: 2000,
  contextErrorTokens: 8000,
  minDescriptionChars: 12,
  minScore: 0,
};

export const CONFIG_FILENAMES = ["oh-my-mcp.config.json", ".ohmymcprc.json"];

function asStringArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is string => typeof x === "string");
}
function asInt(v: unknown, lo: number, hi: number): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return Math.max(lo, Math.min(hi, Math.floor(v)));
}

export function parseConfig(raw: unknown): Partial<Config> {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Config> = {};
  const ignore = asStringArray(o["ignore"]);
  if (ignore) out.ignore = ignore;
  const cw = asInt(o["contextWarnTokens"], 0, 10_000_000);
  if (cw !== undefined) out.contextWarnTokens = cw;
  const ce = asInt(o["contextErrorTokens"], 0, 10_000_000);
  if (ce !== undefined) out.contextErrorTokens = ce;
  const md = asInt(o["minDescriptionChars"], 0, 10_000);
  if (md !== undefined) out.minDescriptionChars = md;
  const ms = asInt(o["minScore"], 0, 100);
  if (ms !== undefined) out.minScore = ms;
  return out;
}

export function mergeConfig(base: Config, over: Partial<Config>): Config {
  return {
    ignore: over.ignore ?? base.ignore,
    contextWarnTokens: over.contextWarnTokens ?? base.contextWarnTokens,
    contextErrorTokens: over.contextErrorTokens ?? base.contextErrorTokens,
    minDescriptionChars: over.minDescriptionChars ?? base.minDescriptionChars,
    minScore: over.minScore ?? base.minScore,
  };
}
