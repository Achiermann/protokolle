"use client";

import { useEffect, useState } from "react";
import { Building2, CalendarDays, Palette, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { isAdminRole, useAuthStore } from "../stores/useAuthStore";
import { useWorkspacesStore } from "../stores/useWorkspacesStore";
import { useFinanceStore } from "../stores/useFinanceStore";
import { getStoredTheme, setStoredTheme } from "@/lib/theme";
import { TERRITORIES, TERRITORY_LABELS } from "@/lib/foerderung";
import MembersList from "./MembersList";
import TopicsList from "./TopicsList";
import CalendarFeed from "./CalendarFeed";
import MailAccount from "./booking/MailAccount";
import BackupSection from "./BackupSection";
import SettingsSectionTitle from "./SettingsSectionTitle";
import "../../styles/settings.css";

const THEMES = [
  { value: "light", label: "Hell" },
  { value: "dark", label: "Dunkel" },
  { value: "system", label: "System" },
];

// app: the app the settings were opened from (p / f / b).
export default function Settings({ app }) {
  // *** VARIABLES ***
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const workspace = useAuthStore((state) => state.workspace);
  const setWorkspace = useAuthStore((state) => state.setWorkspace);
  const renameWorkspace = useWorkspacesStore((state) => state.renameWorkspace);
  // Territorien Schweiz: the workspace's cantons (finance_settings, admins).
  const territories = useFinanceStore((state) => state.territories);
  const setTerritories = useFinanceStore((state) => state.setTerritories);
  const isAdmin = isAdminRole(role);

  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  // Read from localStorage after mount (not during render) so the server
  // render and hydration agree.
  const [theme, setTheme] = useState(null);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    setName(user?.name || "");
  }, [user?.name]);

  useEffect(() => {
    setWorkspaceName(workspace?.name || "");
  }, [workspace?.name]);

  useEffect(() => {
    setTheme(getStoredTheme());
  }, []);

  useEffect(() => {
    if (isAdmin && workspace) useFinanceStore.getState().ensureFinance();
  }, [isAdmin, workspace]);

  const handleToggleTerritory = async (territory) => {
    const next = territories.includes(territory)
      ? territories.filter((t) => t !== territory)
      : TERRITORIES.filter((t) => t === territory || territories.includes(t));
    try {
      await setTerritories(next);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleThemeChange = (value) => {
    setTheme(value);
    setStoredTheme(value);
  };

  const handleSaveWorkspaceName = async (e) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;

    setSavingWorkspace(true);
    try {
      const item = await renameWorkspace(workspaceName.trim());
      setWorkspace({ ...workspace, name: item.name });
      toast.success("Workspace umbenannt");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    try {
      await updateProfile(name.trim());
      toast.success("Name aktualisiert");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings">
      <div className="settings-header">
        <h2 className="section-title">Einstellungen</h2>
      </div>

      <section className="settings-section">
        <SettingsSectionTitle icon={UserRound} color={3}>
          Mein Profil
        </SettingsSectionTitle>
        <form className="settings-name-form" onSubmit={handleSaveName}>
          <div className="settings-field">
            <label htmlFor="settings-name">Name</label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Vor- und Nachname"
              required
            />
          </div>
          <button
            type="submit"
            className="primary"
            disabled={
              saving || !name.trim() || name.trim() === (user?.name || "")
            }
          >
            {saving ? "Speichern..." : "Speichern"}
          </button>
        </form>
      </section>

      <section className="settings-section">
        <SettingsSectionTitle icon={Palette} color={1}>
          Darstellung
        </SettingsSectionTitle>
        <div className="settings-theme-options" role="radiogroup">
          {THEMES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={theme === value}
              className={
                "member-toggle" +
                (theme === value ? " member-toggle-selected" : "")
              }
              onClick={() => handleThemeChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {workspace && (
        <section className="settings-section">
          <SettingsSectionTitle icon={Building2} color={4}>
            Workspace
          </SettingsSectionTitle>
          {role !== "owner" && (
            <p className="settings-workspace-current">{workspace.name}</p>
          )}
          {role === "owner" && (
            <form
              className="settings-name-form"
              onSubmit={handleSaveWorkspaceName}
            >
              <div className="settings-field">
                <label htmlFor="settings-workspace-name">Name</label>
                <input
                  id="settings-workspace-name"
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Workspace-Name"
                  required
                />
              </div>
              <button
                type="submit"
                className="primary"
                disabled={
                  savingWorkspace ||
                  !workspaceName.trim() ||
                  workspaceName.trim() === workspace.name
                }
              >
                {savingWorkspace ? "Speichern..." : "Speichern"}
              </button>
            </form>
          )}
          {/* Finanzen › Förderbereiche / Eingabefristen show these cantons
              (plus the nationwide Förderstellen); none picked = all. */}
          {isAdmin && (
            <div className="settings-territories">
              <span className="settings-territories-label">
                Territorien Schweiz
              </span>
              <div
                className="settings-territory-options"
                role="group"
                aria-label="Territorien Schweiz"
              >
                {TERRITORIES.map((territory) => (
                  <button
                    key={territory}
                    type="button"
                    aria-pressed={territories.includes(territory)}
                    title={territory}
                    className={
                      "member-toggle" +
                      (territories.includes(territory)
                        ? " member-toggle-selected"
                        : "")
                    }
                    onClick={() => handleToggleTerritory(territory)}
                  >
                    {TERRITORY_LABELS[territory] || territory}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {workspace && (
        <section className="settings-section">
          <SettingsSectionTitle icon={CalendarDays} color={5}>
            Kalender-Abos
          </SettingsSectionTitle>
          <CalendarFeed key={`${workspace.id}-shows`} kind="shows" />
          <CalendarFeed key={`${workspace.id}-todos`} kind="todos" />
          <CalendarFeed key={`${workspace.id}-fristen`} kind="fristen" />
        </section>
      )}

      {/* Booking › Mailout sends from this mailbox (admins only). */}
      {app === "b" && isAdminRole(role) && <MailAccount />}

      {isAdmin && <MembersList />}

      {/* Themen belong to Protokolle, which only admins can see. */}
      {isAdmin && <TopicsList />}

      <BackupSection />
    </div>
  );
}
