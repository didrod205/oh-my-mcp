import type { RawTool, Finding, Config } from "./types.js";
import { validateSchema } from "./jsonschema.js";

// Tool names are used verbatim as function names by most clients (OpenAI-style),
// which require ^[a-zA-Z0-9_-]+$ and ≤ 64 chars. A name outside that silently
// breaks tool-calling for a lot of users.
const NAME_OK = /^[a-zA-Z0-9_-]+$/;
const MUTATION_HINT = /\b(delete|remove|drop|destroy|truncate|write|create|update|set|put|post|send|kill|reset)\b|^(delete|rm|write|create|update|set|put|post|send)/i;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Per-tool checks. */
export function checkTool(tool: RawTool, config: Config): Finding[] {
  const F: Finding[] = [];
  const name = typeof tool.name === "string" ? tool.name : "";
  const add = (severity: Finding["severity"], category: Finding["category"], rule: string, message: string, fix?: string) =>
    F.push({ tool: name || "(unnamed)", severity, category, rule, message, fix });

  // ── name ──
  if (typeof tool.name !== "string" || name.trim() === "") {
    add("error", "validity", "name-missing", "Tool has no name.", "Add a unique name.");
  } else {
    if (name.length > 64) add("error", "validity", "name-too-long", `Name is ${name.length} chars; >64 breaks function-calling.`, "Shorten to ≤64 chars.");
    if (!NAME_OK.test(name)) add("error", "validity", "name-bad-chars", `Name "${name}" has characters that break function-calling.`, "Use only [a-zA-Z0-9_-].");
  }

  // ── description ──
  const desc = typeof tool.description === "string" ? tool.description : "";
  if (typeof tool.description !== "string" || desc.trim() === "") {
    add("error", "clarity", "desc-missing", "No description — the model can't tell what this tool does or when to use it.", "Add a one-line description.");
  } else {
    if (desc.trim().length < config.minDescriptionChars)
      add("warning", "clarity", "desc-short", `Description is only ${desc.trim().length} chars — too thin for the model to choose it reliably.`, "Say what it does and when to use it.");
    if (desc.length > 1024) add("warning", "context", "desc-long", `Description is ${desc.length} chars (~${Math.ceil(desc.length / 4)} tokens) — paid on every request.`, "Trim to the essentials.");
  }

  // ── inputSchema ──
  if (tool.inputSchema === undefined) {
    add("error", "schema", "schema-missing", "No inputSchema. MCP tools must declare one (use { \"type\": \"object\" } for no args).", "Add an inputSchema.");
  } else {
    const problems = validateSchema(tool.inputSchema);
    for (const p of problems) add("error", "schema", "schema-invalid", `inputSchema problem at ${p.path}: ${p.message}`);

    if (isObject(tool.inputSchema)) {
      const s = tool.inputSchema;
      if (s["type"] !== undefined && s["type"] !== "object") {
        add("warning", "schema", "schema-not-object", `Top-level inputSchema type is ${JSON.stringify(s["type"])}; tools take named args, so it should be "object".`);
      }
      const props = s["properties"];
      if (isObject(props)) {
        for (const [pname, sub] of Object.entries(props)) {
          if (!isObject(sub)) continue;
          if (typeof sub["description"] !== "string" || (sub["description"] as string).trim() === "")
            add("warning", "clarity", "param-no-desc", `Param "${pname}" has no description — the model leans on these to fill arguments.`);
          if (sub["type"] === undefined && sub["enum"] === undefined && sub["oneOf"] === undefined && sub["anyOf"] === undefined && sub["$ref"] === undefined)
            add("warning", "schema", "param-no-type", `Param "${pname}" has no type.`);
        }
      }
    }
  }

  // ── annotations / hints ──
  if (tool.annotations !== undefined) {
    if (!isObject(tool.annotations)) {
      add("warning", "schema", "annotations-bad", "annotations should be an object.");
    } else {
      const a = tool.annotations;
      for (const hint of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
        if (a[hint] !== undefined && typeof a[hint] !== "boolean") add("warning", "schema", "hint-not-bool", `annotations.${hint} should be a boolean.`);
      }
      if (a["readOnlyHint"] === true && name && MUTATION_HINT.test(name)) {
        add("warning", "validity", "hint-mismatch", `Marked readOnlyHint:true, but the name "${name}" suggests it changes state.`, "Fix the hint or the name.");
      }
    }
  }

  return F;
}

/** Whole-toolset checks: duplicates, context budget, naming consistency. */
export function checkToolset(tools: RawTool[], tokenCosts: number[], config: Config): Finding[] {
  const F: Finding[] = [];
  const add = (severity: Finding["severity"], category: Finding["category"], rule: string, message: string, fix?: string) =>
    F.push({ severity, category, rule, message, fix });

  if (tools.length === 0) {
    add("error", "validity", "no-tools", "No tools found. Is this a tools/list result, an array of tools, or a live server?");
    return F;
  }

  // duplicate names
  const counts = new Map<string, number>();
  for (const t of tools) if (typeof t.name === "string" && t.name) counts.set(t.name, (counts.get(t.name) ?? 0) + 1);
  for (const [n, c] of counts) if (c > 1) add("error", "validity", "name-duplicate", `Duplicate tool name "${n}" (${c} tools share it) — the model can't address them.`, "Make every name unique.");

  // context budget
  const total = tokenCosts.reduce((a, b) => a + b, 0);
  const msg = `Your ${tools.length} tool definition${tools.length === 1 ? "" : "s"} cost ~${total} tokens of context on every single request.`;
  if (total > config.contextErrorTokens) add("error", "context", "context-budget", msg + " That's a lot — trim descriptions/schemas or split servers.", "Reduce per-tool verbosity or expose fewer tools.");
  else if (total > config.contextWarnTokens) add("warning", "context", "context-budget", msg, "Watch the per-request cost as you add tools.");
  else add("info", "context", "context-budget", msg);

  // naming consistency
  const named = tools.map((t) => (typeof t.name === "string" ? t.name : "")).filter(Boolean);
  const hasSnake = named.some((n) => /[a-z]_[a-z]/.test(n));
  const hasCamel = named.some((n) => /[a-z][A-Z]/.test(n));
  if (hasSnake && hasCamel) add("info", "clarity", "name-casing", "Tool names mix snake_case and camelCase — pick one for a tidier surface.");

  return F;
}
