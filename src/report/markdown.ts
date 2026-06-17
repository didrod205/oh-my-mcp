import type { Report, Finding } from "../types.js";

function icon(s: Finding["severity"]): string {
  return s === "error" ? "🔴" : s === "warning" ? "🟡" : "⚪";
}

export function toMarkdown(r: Report): string {
  const L: string[] = [];
  const who = r.server?.name ? `${r.server.name}${r.server.version ? ` v${r.server.version}` : ""}` : r.source.label;
  L.push(`# oh-my-mcp — ${who}`);
  L.push("");
  L.push(`**${r.score}/100 (${r.grade})** · ${r.totals.tools} tools · 🔴 ${r.totals.errors} · 🟡 ${r.totals.warnings} · ⚪ ${r.totals.infos} · ~${r.totals.tokenCost} ctx tokens`);
  L.push("");

  if (r.global.length) {
    L.push("## Server-wide");
    L.push("");
    for (const f of r.global) L.push(`- ${icon(f.severity)} ${f.message}${f.fix ? ` _(${f.fix})_` : ""}`);
    L.push("");
  }

  for (const t of r.tools) {
    L.push(`## \`${t.name}\` — ${t.score}/100 (${t.grade})  ·  ~${t.tokenCost} tokens`);
    if (t.findings.length === 0) {
      L.push("");
      L.push("✅ clean");
      L.push("");
      continue;
    }
    L.push("");
    for (const f of t.findings) L.push(`- ${icon(f.severity)} ${f.message}${f.fix ? ` _(${f.fix})_` : ""}`);
    L.push("");
  }

  L.push("---");
  L.push("<sub>generated locally by [oh-my-mcp](https://github.com/didrod205/oh-my-mcp)</sub>");
  return L.join("\n") + "\n";
}
