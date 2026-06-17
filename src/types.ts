// Data model for oh-my-mcp. The lint core is pure & browser-safe; the stdio
// client and config discovery are node-only and kept out of this file.

/** A tool definition as it appears in an MCP `tools/list` result (raw/untrusted). */
export interface RawTool {
  name?: unknown;
  description?: unknown;
  inputSchema?: unknown;
  annotations?: unknown;
  [k: string]: unknown;
}

export type Severity = "error" | "warning" | "info";

/** What a finding is about — drives grouping and the score weight. */
export type Category =
  | "validity" // breaks function-calling / the MCP contract
  | "clarity" // the model can't choose/use the tool well
  | "schema" // the inputSchema is wrong or weak
  | "context" // wastes the model's context window
  | "protocol"; // the server misbehaved on the wire (live mode)

export interface Finding {
  /** Tool name this is about, or undefined for server-wide findings. */
  tool?: string;
  rule: string;
  severity: Severity;
  category: Category;
  message: string;
  fix?: string;
}

export interface ToolReport {
  name: string;
  /** Estimated tokens this single tool definition costs on every request. */
  tokenCost: number;
  findings: Finding[];
  score: number;
  grade: string;
}

export interface Totals {
  tools: number;
  errors: number;
  warnings: number;
  infos: number;
  /** Total estimated context cost of the whole toolset, in tokens. */
  tokenCost: number;
}

export interface Report {
  source: { label: string; mode: "file" | "stdin" | "live" };
  /** Server info, when known (live mode). */
  server?: { name?: string; version?: string; protocolVersion?: string };
  tools: ToolReport[];
  /** Findings about the toolset as a whole (duplicates, total budget, protocol). */
  global: Finding[];
  totals: Totals;
  score: number;
  grade: string;
}

export interface Config {
  /** rule ids to ignore. */
  ignore: string[];
  /** Warn when the whole toolset exceeds this many tokens of context. */
  contextWarnTokens: number;
  /** Error when it exceeds this many. */
  contextErrorTokens: number;
  /** Warn when a single tool's description is shorter than this. */
  minDescriptionChars: number;
  /** CI gate: fail under this score. */
  minScore: number;
}

export const CATEGORY_LABELS: Record<Category, string> = {
  validity: "Breaks tool-calling",
  clarity: "The model can't use it well",
  schema: "Input schema",
  context: "Wastes context",
  protocol: "Protocol",
};
