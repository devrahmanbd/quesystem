/*
 * Workspace shell context + hook. Non-component module: the Provider
 * stays in workspace-shell-context.tsx so that file only exports a
 * component.
 */
import { createContext, useContext } from "react";

export const WorkspaceShellContext = createContext(false);

export function useWorkspaceShell() {
  return useContext(WorkspaceShellContext);
}
