# Contributing to oh-my-mcp

Thanks for your interest! The most valuable contributions are a **new lint rule**
(a real MCP footgun, with a test) or support for another client config format.

## Getting started

```bash
git clone https://github.com/didrod205/oh-my-mcp.git
cd oh-my-mcp
npm install
npm test            # vitest (incl. a real stdio handshake against a fake server)
npm run typecheck
npm run build
npm run example     # lint the bundled messy fixture
```

## Project layout

```
src/
  parse.ts        # tools/list | array | single → RawTool[]  + token estimate (pure)
  jsonschema.ts   # small structural JSON-Schema checker (pure)
  checks.ts       # the lint rules — per-tool + whole-toolset (pure)
  score.ts        # weighted score + grade (pure)
  analyze.ts      # orchestrator: tools + config → Report (pure)
  client.ts       # node-only: stdio MCP JSON-RPC handshake
  discover.ts     # node-only: read servers out of an MCP client config
  config.ts / load-config.ts
  report/         # console / markdown / json
  cli.ts          # cac CLI
tests/            # corpus + a live handshake test
examples/         # a deliberately messy tools/list
```

## Adding a rule

Add it to `checkTool` (per tool) or `checkToolset` (server-wide) with a stable
`rule` id, a `severity` (`error` = breaks/contract, `warning` = degrades, `info`),
a `category`, a message, and a `fix` when there is one. Add a firing and a
non-firing test in `tests/core.test.ts`.

## Quality bar

- [ ] **No false positives on a well-formed server.** A clean tool must score 100.
- [ ] Every claim reflects the MCP spec / real client behavior (cite it in the PR).
- [ ] `npm run typecheck && npm test && npm run build` pass.
- [ ] The lint core imports no `node:*` — keep it browser-safe.
