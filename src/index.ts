// Public, browser-safe API. The lint engine is pure (no node:* imports), so a
// playground can lint a pasted tools/list. The stdio client, config discovery,
// and CLI are node-only and intentionally not exported here.

export type { RawTool, Severity, Category, Finding, ToolReport, Totals, Report, Config } from "./types.js";
export { CATEGORY_LABELS } from "./types.js";
export { extractTools, parseToolsJson, estimateToolTokens } from "./parse.js";
export { validateSchema } from "./jsonschema.js";
export type { SchemaProblem } from "./jsonschema.js";
export { checkTool, checkToolset } from "./checks.js";
export { scoreFindings, gradeFor } from "./score.js";
export { analyze } from "./analyze.js";
export type { AnalyzeContext } from "./analyze.js";
export { DEFAULT_CONFIG, CONFIG_FILENAMES, parseConfig, mergeConfig } from "./config.js";
