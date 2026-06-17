import pc from "picocolors";
import type { Report, Finding } from "../types.js";
import { CATEGORY_LABELS } from "../types.js";

function mark(s: Finding["severity"]): string {
  return s === "error" ? pc.red("✗") : s === "warning" ? pc.yellow("!") : pc.dim("·");
}
function gradeColor(grade: string, s: string): string {
  return grade === "A" || grade === "B" ? pc.green(s) : grade === "C" || grade === "D" ? pc.yellow(s) : pc.red(s);
}

function line(f: Finding, ind: string): string {
  const cat = pc.dim(`[${CATEGORY_LABELS[f.category]}]`);
  const fix = f.fix ? pc.dim(`  → ${f.fix}`) : "";
  return `${ind}${mark(f.severity)} ${f.message} ${cat}${fix}`;
}

export function renderConsole(r: Report): string {
  const L: string[] = [];
  const ind = "  ";
  L.push("");
  const who = r.server?.name ? `${pc.bold(r.server.name)}${r.server.version ? pc.dim(" v" + r.server.version) : ""}` : pc.bold(r.source.label);
  L.push(`${ind}${pc.cyan("●")} ${pc.bold("oh-my-mcp")}  ${pc.dim("·")}  ${who} ${pc.dim(`(${r.source.mode}${r.server?.protocolVersion ? `, MCP ${r.server.protocolVersion}` : ""})`)}`);
  L.push("");

  if (r.global.length) {
    L.push(`${ind}${pc.bold("Server-wide")}`);
    for (const f of r.global) L.push(line(f, ind));
    L.push("");
  }

  for (const t of r.tools) {
    const head = `${ind}${gradeColor(t.grade, t.grade)} ${pc.bold(t.name)} ${pc.dim(`${t.score}/100 · ~${t.tokenCost} tok`)}`;
    L.push(head);
    if (t.findings.length === 0) {
      L.push(`${ind}  ${pc.green("clean")}`);
    } else {
      for (const f of t.findings) L.push(line(f, ind + "  "));
    }
  }
  L.push("");

  const t = r.totals;
  const summary = `${pc.red(t.errors + " errors")} ${pc.dim("·")} ${pc.yellow(t.warnings + " warnings")} ${pc.dim("·")} ${pc.dim(t.infos + " info")} ${pc.dim("·")} ${pc.dim("~" + t.tokenCost + " ctx tokens")}`;
  L.push(`${ind}${gradeColor(r.grade, pc.bold(`${r.score}/100 (${r.grade})`))}  ${summary}`);
  L.push("");
  return L.join("\n");
}
