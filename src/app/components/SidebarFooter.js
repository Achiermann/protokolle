"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, LogOut, Settings } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "../stores/useAuthStore";
import { useWorkspacesStore } from "../stores/useWorkspacesStore";

// Workspace switcher · Einstellungen · Abmelden. At the bottom of the
// Sidebar, and under the Dashboard card (which has no sidebar) — there laid
// out as a row via `className`.
export default function SidebarFooter({
  activeView,
  onViewChange,
  className = "",
}) {
  // *** VARIABLES ***
  const workspace = useAuthStore((state) => state.workspace);
  const logout = useAuthStore((state) => state.logout);
  const workspaces = useWorkspacesStore((state) => state.workspaces);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  // *** FUNCTIONS/HANDLERS ***
  // Workspace switcher: the list opens in place above the button. Loaded
  // lazily on first open so the page doesn't fetch it on every load.
  const toggleSwitcher = () => {
    const opening = !switcherOpen;
    setSwitcherOpen(opening);
    if (opening && workspaces.length === 0) {
      useWorkspacesStore
        .getState()
        .fetchWorkspaces()
        .catch(() => toast.error("Workspaces konnten nicht geladen werden"));
    }
  };

  const handleSwitchWorkspace = async (workspaceId) => {
    if (workspaceId === workspace?.id) {
      setSwitcherOpen(false);
      return;
    }
    setSwitching(true);
    try {
      await useWorkspacesStore.getState().selectWorkspace(workspaceId);
      // Full reload: session, role and every per-workspace cache (changelog,
      // mailout, personas …) come back fresh for the new workspace.
      window.location.reload();
    } catch (error) {
      toast.error("Workspace konnte nicht ausgewählt werden");
      setSwitching(false);
    }
  };

  return (
    <div className={`sidebar-footer ${className}`.trim()}>
      {switcherOpen && (
        <div className="sidebar-workspace-list">
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              className={`sidebar-button sidebar-subbutton ${ws.id === workspace?.id ? "active" : ""}`}
              onClick={() => handleSwitchWorkspace(ws.id)}
              disabled={switching}
            >
              {ws.name}
              {ws.id === workspace?.id && (
                <Check size={16} className="sidebar-workspace-check" />
              )}
            </button>
          ))}
        </div>
      )}

      <button
        className={`sidebar-button ${switcherOpen ? "active" : ""}`}
        onClick={toggleSwitcher}
        aria-expanded={switcherOpen}
      >
        <ChevronsUpDown size={20} />
        <span className="sidebar-workspace-label">
          {workspace?.name || "Workspace"}
        </span>
      </button>

      <button
        className={`sidebar-button ${activeView === "members" ? "active" : ""}`}
        onClick={() => onViewChange("members")}
      >
        <Settings size={20} />
        Einstellungen
      </button>

      <button className="sidebar-button sidebar-logout" onClick={logout}>
        <LogOut size={20} />
        Abmelden
      </button>
    </div>
  );
}
