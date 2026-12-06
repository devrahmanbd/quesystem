/*
 * Signal Atlas workspace context — a structural boundary, not a visual layer.
 * Dashboard pages can detect the canonical TeamShell and must contribute only
 * page content there, preventing legacy route shells from mounting a second
 * header, navigation, and full-screen canvas inside the workspace main area.
 */
import type { ReactNode } from "react";

import { WorkspaceShellContext } from "./workspace-shell";

export function WorkspaceShellProvider({ children }: { children: ReactNode }) {
  return <WorkspaceShellContext.Provider value>{children}</WorkspaceShellContext.Provider>;
}
