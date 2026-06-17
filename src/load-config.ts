import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import type { Config } from "./types.js";
import { DEFAULT_CONFIG, CONFIG_FILENAMES, parseConfig, mergeConfig } from "./config.js";

export function loadConfig(startDir: string, explicit?: string): { config: Config; path: string | null } {
  let file: string | null = null;
  if (explicit) {
    const abs = resolve(startDir, explicit);
    if (!existsSync(abs)) throw new Error(`Config file not found: ${explicit}`);
    file = abs;
  } else {
    let dir = resolve(startDir);
    outer: while (true) {
      for (const name of CONFIG_FILENAMES) {
        const c = join(dir, name);
        if (existsSync(c)) {
          file = c;
          break outer;
        }
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  if (!file) return { config: DEFAULT_CONFIG, path: null };
  try {
    return { config: mergeConfig(DEFAULT_CONFIG, parseConfig(JSON.parse(readFileSync(file, "utf8")))), path: file };
  } catch (e) {
    throw new Error(`Could not parse config ${file}: ${(e as Error).message}`);
  }
}
