#!/usr/bin/env node
import { cac } from "cac";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Config, Report } from "./types.js";
import { extractTools } from "./parse.js";
import { analyze } from "./analyze.js";
import { loadConfig } from "./load-config.js";
import { isMcpConfig, discoverServers } from "./discover.js";
import { probeServer } from "./client.js";
import { toMarkdown } from "./report/markdown.js";

const VERSION = "0.1.0";

function fail(message: string): never {
  process.stderr.write(`\noh-my-mcp: ${message}\n\n`);
  process.exit(2);
}

interface Flags {
  cmd?: string;
  servers?: string;
  stdin?: boolean;
  config?: string;
  minScore?: number;
  timeout?: number;
  json?: boolean | string;
  md?: boolean | string;
  quiet?: boolean;
  color?: boolean;
}

function splitCommand(s: string): { command: string; args: string[] } {
  const parts = s.trim().split(/\s+/);
  return { command: parts[0]!, args: parts.slice(1) };
}

async function buildReports(target: string | undefined, flags: Flags, config: Config): Promise<Report[]> {
  const timeoutMs = flags.timeout ?? 15000;

  // 1) stdin
  if (flags.stdin) {
    const raw = readFileSync(0, "utf8");
    return [analyze(parseOrFail(raw), config, { label: "stdin", mode: "stdin" })];
  }

  // 2) a live server command
  if (flags.cmd) {
    const { command, args } = splitCommand(flags.cmd);
    const live = await probeServer(command, args, { timeoutMs }).catch((e) => fail((e as Error).message));
    return [analyze(live.tools, config, { label: flags.cmd, mode: "live", server: live.server, protocolFindings: live.findings })];
  }

  // 3) an MCP client config full of servers
  const serversCfg = flags.servers ?? (target && looksLikeMcpConfig(target) ? target : undefined);
  if (serversCfg) {
    const abs = resolve(serversCfg);
    if (!existsSync(abs)) fail(`File not found: ${serversCfg}`);
    const servers = discoverServers(abs);
    if (servers.length === 0) fail(`No stdio servers found in ${serversCfg}.`);
    const reports: Report[] = [];
    for (const s of servers) {
      try {
        const live = await probeServer(s.command, s.args, { timeoutMs });
        reports.push(analyze(live.tools, config, { label: s.name, mode: "live", server: live.server, protocolFindings: live.findings }));
      } catch (e) {
        reports.push(analyze([], config, { label: s.name, mode: "live", protocolFindings: [{ severity: "error", category: "protocol", rule: "spawn-failed", message: `couldn't probe ${s.name}: ${(e as Error).message}` }] }));
      }
    }
    return reports;
  }

  // 4) a tools/list JSON file
  if (target) {
    const abs = resolve(target);
    if (!existsSync(abs)) fail(`File not found: ${target}`);
    return [analyze(parseOrFail(readFileSync(abs, "utf8")), config, { label: target, mode: "file" })];
  }

  fail('Nothing to lint. Try a tools JSON file, --cmd "node server.js", --servers <mcp-config>, or --stdin.');
}

function parseOrFail(raw: string) {
  try {
    return extractTools(JSON.parse(raw));
  } catch {
    fail("Not valid JSON. Expected a tools/list result, an array of tools, or a single tool.");
  }
}

function looksLikeMcpConfig(file: string): boolean {
  try {
    return isMcpConfig(JSON.parse(readFileSync(resolve(file), "utf8")));
  } catch {
    return false;
  }
}

function failed(report: Report, minScore: number): boolean {
  return report.totals.errors > 0 || report.score < minScore;
}

async function cmdLint(target: string | undefined, flags: Flags): Promise<void> {
  let loaded;
  try {
    loaded = loadConfig(process.cwd(), flags.config);
  } catch (e) {
    fail((e as Error).message);
  }
  const config: Config = { ...loaded.config };
  if (flags.minScore !== undefined) config.minScore = Math.max(0, Math.min(100, flags.minScore));

  const reports = await buildReports(target, flags, config);

  if (flags.color === false) process.env["NO_COLOR"] = "1";

  if (flags.json !== undefined) {
    const out = JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2);
    if (typeof flags.json === "string") writeFileSync(resolve(flags.json), out + "\n", "utf8");
    else process.stdout.write(out + "\n");
  } else if (flags.md !== undefined) {
    const out = reports.map(toMarkdown).join("\n");
    if (typeof flags.md === "string") writeFileSync(resolve(flags.md), out, "utf8");
    else process.stdout.write(out);
  } else if (!flags.quiet) {
    const { renderConsole } = await import("./report/console.js");
    for (const r of reports) process.stdout.write(renderConsole(r));
  }

  process.exitCode = reports.some((r) => failed(r, config.minScore)) ? 1 : 0;
}

const cli = cac("oh-my-mcp");

function addOpts(cmd: ReturnType<typeof cli.command>) {
  return cmd
    .option("--cmd <command>", 'Lint a live server: spawn it and run the MCP handshake, e.g. --cmd "node server.js"')
    .option("--servers <file>", "Lint every stdio server in an MCP client config (claude_desktop_config.json / mcp.json)")
    .option("--stdin", "Read a tools/list JSON from stdin")
    .option("--config <file>", "Path to an oh-my-mcp lint config")
    .option("--min-score <n>", "Fail (exit 1) below this score", { default: undefined })
    .option("--timeout <ms>", "Handshake timeout for live servers (default 15000)")
    .option("--json [file]", "JSON output")
    .option("--md [file]", "Markdown output")
    .option("--quiet", "No output (use the exit code)")
    .option("--no-color", "Disable colors");
}

addOpts(cli.command("[target]", "Lint MCP tool definitions (default)")).action((t: string | undefined, f: Flags) => cmdLint(t, f));
addOpts(cli.command("lint [target]", "Lint MCP tool definitions")).action((t: string | undefined, f: Flags) => cmdLint(t, f));

cli.help();
cli.version(VERSION);

try {
  cli.parse();
} catch (err) {
  fail((err as Error).message);
}
