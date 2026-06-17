import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { extractTools, estimateToolTokens } from "../src/parse.js";
import { validateSchema } from "../src/jsonschema.js";
import { checkTool, checkToolset } from "../src/checks.js";
import { analyze } from "../src/analyze.js";
import { DEFAULT_CONFIG } from "../src/config.js";
import type { RawTool } from "../src/types.js";

const rules = (fs: { rule: string }[]) => fs.map((f) => f.rule);

describe("extractTools", () => {
  it("handles every common shape", () => {
    expect(extractTools({ tools: [{ name: "a" }] })).toHaveLength(1);
    expect(extractTools({ result: { tools: [{ name: "a" }, { name: "b" }] } })).toHaveLength(2);
    expect(extractTools([{ name: "a" }])).toHaveLength(1);
    expect(extractTools({ name: "solo", inputSchema: {} })).toHaveLength(1);
    expect(extractTools("nope")).toEqual([]);
  });
});

describe("validateSchema", () => {
  it("flags non-objects, bad types, and required-without-property", () => {
    expect(validateSchema("string")[0]!.message).toMatch(/must be a JSON Schema object/);
    expect(validateSchema({ type: "objekt" })[0]!.message).toMatch(/unknown JSON Schema type/);
    const req = validateSchema({ type: "object", properties: { a: { type: "string" } }, required: ["b"] });
    expect(req[0]!.message).toMatch(/requires "b", which is not in properties/);
    expect(validateSchema({ type: "object", properties: { a: { type: "string" } }, required: ["a"] })).toEqual([]);
  });
});

describe("checkTool", () => {
  const c = (t: RawTool) => rules(checkTool(t, DEFAULT_CONFIG));
  it("flags names that break function-calling", () => {
    expect(c({ name: "get weather", description: "Gets the weather for a city.", inputSchema: { type: "object" } })).toContain("name-bad-chars");
    expect(c({ name: "x".repeat(70), description: "long name tool here", inputSchema: { type: "object" } })).toContain("name-too-long");
  });
  it("flags missing description and schema", () => {
    expect(c({ name: "do_it", inputSchema: { type: "object" } })).toContain("desc-missing");
    expect(c({ name: "do_it", description: "Does the thing well." })).toContain("schema-missing");
  });
  it("flags weak params and hint mismatches", () => {
    const r = c({ name: "search", description: "Search the catalog by query.", inputSchema: { type: "object", properties: { q: { type: "string" } } } });
    expect(r).toContain("param-no-desc");
    expect(c({ name: "deleteThing", description: "Deletes the thing permanently.", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } })).toContain("hint-mismatch");
  });
  it("leaves a well-formed tool alone", () => {
    expect(c({ name: "get_weather", description: "Get the current weather for a city.", inputSchema: { type: "object", properties: { city: { type: "string", description: "City name" } }, required: ["city"] } })).toEqual([]);
  });
});

describe("checkToolset", () => {
  it("catches duplicate names and a big context budget", () => {
    const tools = [{ name: "a" }, { name: "a" }] as RawTool[];
    expect(rules(checkToolset(tools, [10, 10], DEFAULT_CONFIG))).toContain("name-duplicate");
    expect(rules(checkToolset([{ name: "a" }] as RawTool[], [9999], DEFAULT_CONFIG))).toContain("context-budget");
    expect(checkToolset([], [], DEFAULT_CONFIG)[0]!.rule).toBe("no-tools");
  });
});

describe("integration: the messy fixture", () => {
  const tools = extractTools(JSON.parse(readFileSync(new URL("../examples/messy-server.tools.json", import.meta.url), "utf8")));
  const report = analyze(tools, DEFAULT_CONFIG, { label: "messy", mode: "file" });

  it("produces the expected scorecard", () => {
    expect(report.totals.tools).toBe(6);
    expect(report.totals.errors).toBe(4);
    expect(report.totals.warnings).toBe(4);
    expect(report.score).toBe(30);
    expect(report.grade).toBe("F");
  });
  it("a clean tool scores 100 and an estimate is attached", () => {
    const clean = report.tools.find((t) => t.findings.length === 0)!;
    expect(clean.score).toBe(100);
    expect(estimateToolTokens(tools[0]!)).toBeGreaterThan(0);
  });
  it("honors ignore config", () => {
    const r2 = analyze(tools, { ...DEFAULT_CONFIG, ignore: ["name-bad-chars", "name-duplicate"] }, { label: "x", mode: "file" });
    expect(r2.global.some((f) => f.rule === "name-duplicate")).toBe(false);
    expect(r2.tools.flatMap((t) => t.findings).some((f) => f.rule === "name-bad-chars")).toBe(false);
  });
});
