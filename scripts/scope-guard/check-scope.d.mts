// Type declarations for check-scope.mjs (the runtime module is plain JS;
// this file exists so TypeScript consumers — the unit tests — see its API).
export interface ScopeEntry {
  status: string;
  sourcePath?: string;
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

export interface ScopeEvaluateOptions {
  declarationPath?: string;
}

export function globToRegExp(glob: string): RegExp;
export function matchGlob(pattern: string, p: string): boolean;
export function evaluatePaths(
  config: unknown,
  declaration: ScopeDeclaration,
  entries: ScopeEntry[],
  options?: ScopeEvaluateOptions,
): ScopeEvaluation;

export const DEFAULT_DECLARATION_PATH: string;

export type DeclarationSelection =
  | { ok: true; explicit: boolean; relPath: string; absPath: string }
  | { ok: false; explicit: boolean; error: string };

export type DeclarationLoad =
  | {
      ok: true;
      explicit: boolean;
      relPath: string;
      absPath: string;
      declaration: ScopeDeclaration;
    }
  | { ok: false; explicit: boolean; relPath?: string; error: string };

export function resolveDeclarationSelection(
  root: string,
  envValue: string | undefined,
): DeclarationSelection;
export function validateDeclaration(config: unknown, declaration: unknown): string[];
export function loadDeclaration(
  root: string,
  config: unknown,
  envValue: string | undefined,
): DeclarationLoad;
export function resolveBase(
  env: { SCOPE_BASE?: string },
  declaration: ScopeDeclaration,
): string;
