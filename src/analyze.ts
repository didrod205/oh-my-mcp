import type { RawTool, Report, ToolReport, Finding, Config, Totals } from "./types.js";
import { estimateToolTokens } from "./parse.js";
import { checkTool, checkToolset } from "./checks.js";
import { scoreFindings, gradeFor } from "./score.js";

export interface AnalyzeContext {
  label: string;
  mode: "file" | "stdin" | "live";
  server?: { name?: string; version?: string; protocolVersion?: string };
  /** Extra protocol-level findings gathered in live mode. */
  protocolFindings?: Finding[];
}

/** The single pure entrypoint: raw tools + config + context → a scored report. */
export function analyze(tools: RawTool[], config: Config, ctx: AnalyzeContext): Report {
  const ignore = new Set(config.ignore);
  const keep = (f: Finding) => !ignore.has(f.rule);

  const tokenCosts = tools.map(estimateToolTokens);

  const toolReports: ToolReport[] = tools.map((tool, i) => {
    const findings = checkTool(tool, config).filter(keep);
    return {
      name: typeof tool.name === "string" && tool.name ? tool.name : "(unnamed)",
      tokenCost: tokenCosts[i]!,
      findings,
      score: scoreFindings(findings),
      grade: gradeFor(scoreFindings(findings)),
    };
  });

  const global = [...checkToolset(tools, tokenCosts, config), ...(ctx.protocolFindings ?? [])].filter(keep);

  const all: Finding[] = [...toolReports.flatMap((t) => t.findings), ...global];
  const totals: Totals = {
    tools: tools.length,
    errors: all.filter((f) => f.severity === "error").length,
    warnings: all.filter((f) => f.severity === "warning").length,
    infos: all.filter((f) => f.severity === "info").length,
    tokenCost: tokenCosts.reduce((a, b) => a + b, 0),
  };

  const score = scoreFindings(all);
  return {
    source: { label: ctx.label, mode: ctx.mode },
    server: ctx.server,
    tools: toolReports,
    global,
    totals,
    score,
    grade: gradeFor(score),
  };
}
