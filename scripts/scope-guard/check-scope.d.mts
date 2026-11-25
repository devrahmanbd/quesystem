// Type declarations for check-scope.mjs (the runtime module is plain JS;
// this file exists so TypeScript consumers — the unit tests — see its API).
export interface ScopeEntry {
  status: string;
  path: string;
}

export interface ScopeViolation {
  path: string;
  rule: string;
  detail: string;
}

export interface ScopeReview {
  path: string;
  rule: string;
  detail: string;
}

export interface ScopeEvaluation {
  violations: ScopeViolation[];
  reviews: ScopeReview[];
  inScope: string[];
}

export interface ScopeDeclaration {
  type: string;
  base?: string;
  ownerNote?: string;
}

export function globToRegExp(glob: string): RegExp;
export function matchGlob(pattern: string, p: string): boolean;
export function evaluatePaths(
  config: unknown,
  declaration: ScopeDeclaration,
  entries: ScopeEntry[],
): ScopeEvaluation;
