import type { Finding } from "./types.js";

const PENALTY: Record<Finding["severity"], number> = { error: 12, warning: 5, info: 1 };

/** 0–100, starting from 100 and subtracting weighted penalties. */
export function scoreFindings(findings: Finding[]): number {
  let total = 0;
  for (const f of findings) total += PENALTY[f.severity];
  return Math.max(0, 100 - total);
}

export function gradeFor(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}
