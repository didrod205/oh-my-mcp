# Changelog

All notable changes to oh-my-mcp are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] — 2026-06-17

### Added

- First public release.
- MCP tool-definition linter: function-call-safe names (`[a-zA-Z0-9_-]`, ≤64,
  no duplicates), description quality (missing/too-short/too-long), input-schema
  validity (a small structural JSON-Schema check: `required`↔`properties`, param
  descriptions and types, non-object top level), annotation/hint sanity
  (readOnly-vs-mutating-name), and a **context-budget** estimate for the whole
  toolset.
- A live mode: speak MCP over stdio to a server (`--cmd`), running the
  `initialize → tools/list` handshake and checking the protocol too; non-JSON log
  lines ignored; silent servers time out instead of hanging.
- Discover and lint every stdio server in an MCP client config (`--servers`).
- Per-tool and overall 0–100 score (A–F), console / Markdown / JSON reports, CI
  exit codes (`--min-score`).
- Pure, dependency-free, browser-safe lint core exported for library use. 13 tests
  including a real stdio handshake against a fake server.

[0.1.0]: https://github.com/didrod205/oh-my-mcp/releases/tag/v0.1.0
