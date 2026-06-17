// A small, structural JSON-Schema sanity checker — not a full validator, just
// enough to catch the mistakes that actually break MCP tool input schemas:
// non-object schemas, properties that aren't sub-schemas, required entries that
// don't exist, bad types. Pure.

const JSON_SCHEMA_TYPES = new Set(["string", "number", "integer", "boolean", "object", "array", "null"]);

export interface SchemaProblem {
  path: string;
  message: string;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Walk a JSON Schema and report structural problems. */
export function validateSchema(schema: unknown, path = "inputSchema"): SchemaProblem[] {
  const problems: SchemaProblem[] = [];
  walk(schema, path, problems, 0);
  return problems;
}

function walk(schema: unknown, path: string, out: SchemaProblem[], depth: number): void {
  if (depth > 12) return; // guard against pathological nesting / cycles-via-copies
  if (!isObject(schema)) {
    out.push({ path, message: "must be a JSON Schema object" });
    return;
  }

  const type = schema["type"];
  if (type !== undefined) {
    const types = Array.isArray(type) ? type : [type];
    for (const t of types) {
      if (typeof t !== "string" || !JSON_SCHEMA_TYPES.has(t)) {
        out.push({ path: `${path}.type`, message: `unknown JSON Schema type ${JSON.stringify(t)}` });
      }
    }
  }

  const properties = schema["properties"];
  if (properties !== undefined) {
    if (!isObject(properties)) {
      out.push({ path: `${path}.properties`, message: "must be an object mapping names to schemas" });
    } else {
      for (const [key, sub] of Object.entries(properties)) {
        walk(sub, `${path}.properties.${key}`, out, depth + 1);
      }
    }
  }

  const required = schema["required"];
  if (required !== undefined) {
    if (!Array.isArray(required) || !required.every((r) => typeof r === "string")) {
      out.push({ path: `${path}.required`, message: "must be an array of property-name strings" });
    } else if (isObject(properties)) {
      for (const r of required) {
        if (!(r in (properties as Record<string, unknown>))) {
          out.push({ path: `${path}.required`, message: `requires "${r}", which is not in properties` });
        }
      }
    } else if (required.length > 0 && properties === undefined) {
      out.push({ path: `${path}.required`, message: `requires ${JSON.stringify(required)} but defines no properties` });
    }
  }

  if (schema["items"] !== undefined) walk(schema["items"], `${path}.items`, out, depth + 1);
  for (const key of ["oneOf", "anyOf", "allOf"]) {
    const v = schema[key];
    if (Array.isArray(v)) v.forEach((s, i) => walk(s, `${path}.${key}[${i}]`, out, depth + 1));
  }

  const en = schema["enum"];
  if (en !== undefined && (!Array.isArray(en) || en.length === 0)) {
    out.push({ path: `${path}.enum`, message: "must be a non-empty array" });
  }
}
