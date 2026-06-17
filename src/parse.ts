import type { RawTool } from "./types.js";

/**
 * Pull a list of tool definitions out of whatever JSON someone hands us:
 *   - a tools/list result:           { "tools": [ ... ] }
 *   - a full JSON-RPC response:      { "result": { "tools": [ ... ] } }
 *   - a bare array of tools:         [ ... ]
 *   - a single tool object:          { "name": ..., "inputSchema": ... }
 * Pure: feed it `JSON.parse(...)` output.
 */
export function extractTools(value: unknown): RawTool[] {
  if (Array.isArray(value)) return value.filter(isObject) as RawTool[];
  if (isObject(value)) {
    const o = value as Record<string, unknown>;
    if (Array.isArray(o["tools"])) return (o["tools"] as unknown[]).filter(isObject) as RawTool[];
    const result = o["result"];
    if (isObject(result) && Array.isArray((result as Record<string, unknown>)["tools"])) {
      return ((result as Record<string, unknown>)["tools"] as unknown[]).filter(isObject) as RawTool[];
    }
    // a single tool
    if (typeof o["name"] === "string" || o["inputSchema"] !== undefined) return [o as RawTool];
  }
  return [];
}

/** Parse a JSON string into tools, with a friendly error. */
export function parseToolsJson(raw: string): RawTool[] {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Not valid JSON. Expected a tools/list result, an array of tools, or a single tool.");
  }
  return extractTools(value);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Rough token estimate (chars / 4) of the serialized tool definition. */
export function estimateToolTokens(tool: RawTool): number {
  const parts = [
    typeof tool.name === "string" ? tool.name : "",
    typeof tool.description === "string" ? tool.description : "",
    tool.inputSchema !== undefined ? safeStringify(tool.inputSchema) : "",
    tool.annotations !== undefined ? safeStringify(tool.annotations) : "",
  ];
  return Math.ceil(parts.join("").length / 4);
}

function safeStringify(v: unknown): string {
  try {
    return JSON.stringify(v) ?? "";
  } catch {
    return "";
  }
}
