import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeServer } from "../src/client.js";

// A minimal fake MCP server that speaks the protocol over stdio.
const FAKE = `
let buf='';
process.stdin.on('data', d => {
  buf += d; let nl;
  while ((nl = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, nl).trim(); buf = buf.slice(nl+1);
    if (!line) continue;
    const m = JSON.parse(line);
    if (m.method === 'initialize')
      process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:m.id, result:{protocolVersion:'2025-06-18', serverInfo:{name:'fake', version:'1.2.3'}, capabilities:{tools:{}}}})+'\\n');
    else if (m.method === 'tools/list')
      process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:m.id, result:{tools:[{name:'do_thing', description:'Does the thing.', inputSchema:{type:'object'}}]}})+'\\n');
  }
});
console.error('a non-JSON log line that must be ignored');
`;

let dir: string;
let server: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "omm-"));
  server = join(dir, "fake.mjs");
  writeFileSync(server, FAKE);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("probeServer — live MCP handshake over stdio", () => {
  it("completes initialize → tools/list and returns tools + server info", async () => {
    const res = await probeServer(process.execPath, [server], { timeoutMs: 8000 });
    expect(res.server).toEqual({ name: "fake", version: "1.2.3", protocolVersion: "2025-06-18" });
    expect(res.tools).toHaveLength(1);
    expect((res.tools[0] as { name: string }).name).toBe("do_thing");
    expect(res.findings).toEqual([]); // a well-behaved server has no protocol findings
  });

  it("reports a missing command clearly", async () => {
    await expect(probeServer("definitely-not-a-real-binary-xyz", [])).rejects.toThrow(/not installed|not on your PATH/);
  });

  it("times out a silent server instead of hanging", async () => {
    const silent = join(dir, "silent.mjs");
    writeFileSync(silent, "setInterval(()=>{}, 1000);"); // never responds
    await expect(probeServer(process.execPath, [silent], { timeoutMs: 400 })).rejects.toThrow(/within 400 ms/);
  });
});
