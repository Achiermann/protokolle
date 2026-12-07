"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Trash } from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import { useWorkspacesStore } from "../../stores/useWorkspacesStore";
import { isAdminRole } from "../../stores/useAuthStore";
import { countryName, venueCountryCodes } from "@/lib/bookingFields";
import EditableField from "./EditableField";
import { formatDate } from "./bookingFormat";
import ConfirmDialog from "../ConfirmDialog";
import { useFinanceStore } from "../../stores/useFinanceStore";

// Intern only: project-level settings below the gig — its name, whether it
// is kept out of Finanzen › Projektbuchhaltung, which non-admin members
// may open it, and "Projekt löschen".
// Non-admin workspace members who may open this project (admins see all).
function ProjectAccess({ projectId }) {
  const members = useWorkspacesStore((state) => state.members);
  const fetchMembers = useWorkspacesStore((state) => state.fetchMembers);
  const projectMembers = useBookingStore((state) => state.projectMembers);
  const setProjectMember = useBookingStore((state) => state.setProjectMember);

  useEffect(() => {
    fetchMembers().catch(() => {});
  }, [fetchMembers]);

  const nonAdmins = members.filter((m) => !isAdminRole(m.role));
  const hasAccess = (userId) =>
    projectMembers.some(
      (m) => m.project_id === projectId && m.user_id === userId,
    );

  const handleToggle = async (userId) => {
    try {
      await setProjectMember(projectId, userId, !hasAccess(userId));
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <>
      <h3 className="booking-card-title">Zugriff</h3>
      <p className="booking-sheet-hint">
        Admins sehen alle Projekte. Mitglieder ohne Admin-Rechte sehen nur die
        Projekte, die hier angewählt sind (als Public-Ansicht).
      </p>
      {nonAdmins.length === 0 ? (
        <p className="booking-sheet-hint">
          Alle Mitglieder dieses Workspaces sind Admins.
        </p>
      ) : (
        <div className="member-toggle-group">
          {nonAdmins.map((m) => (
            <button
              key={m.user_id}
              type="button"
              aria-pressed={hasAccess(m.user_id)}
              className={`member-toggle ${hasAccess(m.user_id) ? "member-toggle-selected" : ""}`}
              onClick={() => handleToggle(m.user_id)}
            >
              {m.name || m.email}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export default function ProjectPanel({ project }) {
  const renameProject = useBookingStore((state) => state.renameProject);
  const updateProject = useBookingStore((state) => state.updateProject);
  const setProjectTerritories = useBookingStore(
    (state) => state.setProjectTerritories,
  );
  const deleteProject = useBookingStore((state) => state.deleteProject);
  const venues = useBookingStore((state) => state.venues);
  const shows = useBookingStore((state) => state.shows);
  const territories = project.territories ?? [];
  const showCount = shows.filter((s) => s.project_id === project.id).length;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const cancelDelete = useCallback(() => setConfirmDelete(false), []);

  // Booking falls back to the first project once this one is gone. Finanzen
  // reloads: its ledger project went too, or stays on its own when it has
  // Buchungen.
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteProject(project.id);
      const finance = useFinanceStore.getState();
      if (finance.loaded)
        finance.fetchFinance({ silent: true }).catch(() => {});
      toast.success("Projekt gelöscht");
    } catch (error) {
      toast.error(error.message);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  // Territorium: which countries' venues appear under Booking › Alle Clubs.
  const handleToggleCountry = async (code) => {
    const next = territories.includes(code)
      ? territories.filter((c) => c !== code)
      : [...territories, code];
    try {
      await setProjectTerritories(project.id, next);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // Zeitraum: with both dates set the project shows up as a bar on the
  // Protokolle timeline. A start after the end moves the end along.
  const handlePeriod = async (key, value) => {
    const updates = { [key]: value };
    if (
      key === "start_date" &&
      value &&
      project.end_date &&
      project.end_date < value
    )
      updates.end_date = value;
    if (
      key === "end_date" &&
      value &&
      project.start_date &&
      value < project.start_date
    ) {
      toast.error("Ende liegt vor dem Start");
      return;
    }
    try {
      await updateProject(project.id, updates);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleExcludeFromLedger = async (exclude_from_ledger) => {
    try {
      await updateProject(project.id, { exclude_from_ledger });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleRename = async (name) => {
    if (!name) {
      toast.error("Der Projektname darf nicht leer sein");
      return;
    }
    try {
      await renameProject(project.id, name);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <section className="booking-sheet booking-project-panel">
      <h3 className="booking-card-title">Projekt</h3>
      <dl className="booking-facts">
        <div className="booking-fact">
          <dt>Name</dt>
          <dd>
            <EditableField
              value={project.name}
              label="Projektname"
              onSave={handleRename}
            />
          </dd>
        </div>
        <div className="booking-fact">
          <dt>Zeitraum</dt>
          <dd className="booking-project-period">
            <EditableField
              value={project.start_date}
              type="date"
              label="Start"
              placeholder="Start"
              onSave={(value) => handlePeriod("start_date", value)}
            >
              {project.start_date ? formatDate(project.start_date) : null}
            </EditableField>
            <span aria-hidden="true">–</span>
            <EditableField
              value={project.end_date}
              type="date"
              label="Ende"
              placeholder="Ende"
              onSave={(value) => handlePeriod("end_date", value)}
            >
              {project.end_date ? formatDate(project.end_date) : null}
            </EditableField>
          </dd>
        </div>
        <div className="booking-fact">
          <dt>Buchhaltung</dt>
          <dd>
            {/* Every project also shows up in Finanzen › Projektbuchhaltung
                unless this is ticked. */}
            <label className="ledger-exclude-checkbox">
              <input
                type="checkbox"
                checked={Boolean(project.exclude_from_ledger)}
                onChange={(e) => handleExcludeFromLedger(e.target.checked)}
              />
              Nicht in Buchhaltung
            </label>
          </dd>
        </div>
        <div className="booking-fact">
          <dt>Territorium</dt>
          <dd>
            <div className="member-toggle-group">
              {venueCountryCodes(venues).map((code) => (
                <button
                  key={code}
                  type="button"
                  title={countryName(code)}
                  aria-pressed={territories.includes(code)}
                  className={`member-toggle ${territories.includes(code) ? "member-toggle-selected" : ""}`}
                  onClick={() => handleToggleCountry(code)}
                >
                  {code}
                </button>
              ))}
            </div>
          </dd>
        </div>
      </dl>
      <div className="booking-project-access">
        <ProjectAccess projectId={project.id} />
      </div>
      <div className="project-delete-row">
        <button
          type="button"
          className="secondary booking-add-button"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash size={14} strokeWidth={1.5} />
          Projekt löschen
        </button>
      </div>
      {confirmDelete && (
        <ConfirmDialog
          title="Projekt löschen?"
          message={`Bist du sicher, dass du «${project.name}»${showCount === 0 ? "" : showCount === 1 ? " mit einer Show" : ` mit allen ${showCount} Shows`} löschen möchtest? Auswahl und Mails des Projekts gehen mit. Buchungen in Finanzen bleiben erhalten. Das kann nicht rückgängig gemacht werden.`}
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={cancelDelete}
        />
      )}
    </section>
  );
}
