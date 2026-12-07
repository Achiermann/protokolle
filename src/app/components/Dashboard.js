"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  CalendarClock,
  Check,
  ChartGantt,
  ListTodo,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useTodosStore } from "../stores/useTodosStore";
import { useAuthStore } from "../stores/useAuthStore";
import { useDashboardStore } from "../stores/useDashboardStore";
import DateInput from "./DateInput";
import Timeline from "./Timeline";
import "../../styles/dashboard.css";

// App switcher › Dashboard: an overview across every workspace the user
// belongs to (see /api/dashboard) —
//   Meine ToDos         — own open todos: tick off, rename, (re)plan here
//   Neue Mitteilungen   — unread changelog comments and Booking replies;
//                         a click opens the spot (onOpenMessage, lib/jump)
//   Aktuell             — todos, Ziele and Traktanden due in the next 7 days,
//                         and Eingabefristen a project of the workspace fits
//                         (Art "–"; opens Finanzen › Eingabefristen)
// Under them, "Gesamte Timeline einblenden" opens the Protokolle Timeline
// across every workspace (/api/dashboard/timeline) full screen: each title
// ends in "(Workspace)", a click opens it in its workspace; X or Esc closes.
// Every row opens its spot: a ToDo → Meine ToDos, a Ziel → Timeline, a
// Traktandum → its row (Alle / Offene Traktanden), in the row's workspace.

const KIND_LABELS = {
  todo: "ToDo",
  ziel: "Ziel",
  traktandum: "Traktandum",
  eingabefrist: "–",
};

// Where an Aktuell row leads (see lib/jump, kind "view").
const upcomingTarget = (item) => {
  if (item.kind === "eingabefrist")
    return { kind: "view", app: "f", view: "eingabefristen" };
  if (item.kind === "ziel") return { kind: "view", view: "timeline" };
  if (item.kind === "traktandum")
    return {
      kind: "view",
      view: item.has_content ? "list" : "unbearbeitet",
      entryId: item.id,
    };
  return { kind: "view", view: "todo-mine" };
};

// Row clicks navigate, except on the row's own controls (checkbox, title
// button, text field, date) and inside the date picker, which React portals
// but still bubbles here.
const isRowClick = (e) =>
  e.currentTarget.contains(e.target) &&
  !e.target.closest("input, button, a, select, textarea");

const formatDate = (iso) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("de-CH", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

// Dated todos first (soonest on top), then the rest, newest first.
const compareTodos = (a, b) => {
  if (a.scheduled && b.scheduled) return a.scheduled < b.scheduled ? -1 : 1;
  if (a.scheduled) return -1;
  if (b.scheduled) return 1;
  return a.date_created < b.date_created ? 1 : -1;
};

export default function Dashboard({ onOpenMessage }) {
  // *** VARIABLES ***
  // Cached across visits (useDashboardStore): shown at once, refreshed in
  // the background.
  const data = useDashboardStore((state) => state.data);
  const setData = useDashboardStore((state) => state.setData);
  const timeline = useDashboardStore((state) => state.timeline);
  const userId = useAuthStore((state) => state.user?.id);
  // { id, title } while a ToDo title is being edited.
  const [editing, setEditing] = useState(null);
  // The full-screen Timeline (all workspaces) is open.
  const [showTimeline, setShowTimeline] = useState(false);

  const todos = [...(data?.todos || [])].sort(compareTodos);
  const changelog = data?.changelog || [];
  const replies = data?.replies || [];
  const upcoming = data?.upcoming || [];

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    useDashboardStore
      .getState()
      .ensureDashboard(userId)
      .catch(() => toast.error("Dashboard konnte nicht geladen werden"));
    useDashboardStore
      .getState()
      .ensureTimeline(userId)
      .catch(() => toast.error("Timeline konnte nicht geladen werden"));
  }, [userId]);

  // Esc closes the full-screen Timeline.
  useEffect(() => {
    if (!showTimeline) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setShowTimeline(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showTimeline]);

  const handleTodoDone = async (todo) => {
    setData((d) => ({
      ...d,
      todos: d.todos.filter((t) => t.id !== todo.id),
      upcoming: d.upcoming.filter(
        (u) => !(u.kind === "todo" && u.id === todo.id),
      ),
    }));
    try {
      const res = await fetch("/api/todos/mine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: todo.id, done: true }),
      });
      if (!res.ok) throw new Error("update failed");
      // The active workspace's ToDo cache may hold this row too.
      const store = useTodosStore.getState();
      if (store.loaded) store.fetchTodos({ silent: true });
    } catch (error) {
      toast.error("Aktualisierung fehlgeschlagen");
      setData((d) => ({ ...d, todos: [...d.todos, todo] }));
    }
  };

  // Rename / (re)plan a todo in its own workspace. Aktuell follows along:
  // the todo enters or leaves it when its date moves in or out of range.
  const saveTodo = async (todo, updates) => {
    try {
      const res = await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...updates, workspace_id: todo.workspace_id }),
      });
      if (!res.ok) throw new Error("update failed");
      const { item } = await res.json();
      const next = { ...todo, title: item.title, scheduled: item.scheduled };
      setData((d) => {
        const inRange =
          next.scheduled &&
          next.scheduled >= d.today &&
          next.scheduled <= d.until;
        const upcoming = d.upcoming.filter(
          (u) => !(u.kind === "todo" && u.id === todo.id),
        );
        if (inRange) {
          upcoming.push({
            kind: "todo",
            id: next.id,
            title: next.title,
            date: next.scheduled,
            workspace_id: next.workspace_id,
            workspace_name: next.workspace_name,
          });
          upcoming.sort((a, b) =>
            a.date === b.date ? 0 : a.date < b.date ? -1 : 1,
          );
        }
        return {
          ...d,
          todos: d.todos.map((t) => (t.id === todo.id ? next : t)),
          upcoming,
        };
      });
      const store = useTodosStore.getState();
      if (store.loaded) store.fetchTodos({ silent: true });
    } catch (error) {
      toast.error("ToDo konnte nicht gespeichert werden");
    }
  };

  const commitTitle = (todo) => {
    const title = editing?.title.trim();
    setEditing(null);
    if (!title || title === todo.title) return;
    saveTodo(todo, { title });
  };

  const markRead = async (payload, remove, restore) => {
    setData(remove);
    try {
      const res = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("update failed");
    } catch (error) {
      toast.error("Konnte nicht als gelesen markiert werden");
      setData(restore);
    }
  };

  const handleCommentRead = (comment) =>
    markRead(
      { kind: "changelog", id: comment.id, workspace_id: comment.workspace_id },
      (d) => ({
        ...d,
        changelog: d.changelog.filter((c) => c.id !== comment.id),
      }),
      (d) => ({ ...d, changelog: [comment, ...d.changelog] }),
    );

  const replyKey = (r) => `${r.project_id}:${r.venue_id}`;
  const handleReplyRead = (reply) =>
    markRead(
      { kind: "reply", project_id: reply.project_id, venue_id: reply.venue_id },
      (d) => ({
        ...d,
        replies: d.replies.filter((r) => replyKey(r) !== replyKey(reply)),
      }),
      (d) => ({ ...d, replies: [reply, ...d.replies] }),
    );

  // Changelog comments and Booking replies in one list, newest first. The
  // text is one line (clipped with … in the table; full text on hover).
  const messages = [
    ...changelog.map((comment) => ({
      key: `c:${comment.id}`,
      at: comment.created_at,
      workspace_name: comment.workspace_name,
      kind: "Changelog",
      text: `${[comment.vorgang_name, comment.created_by_name]
        .filter(Boolean)
        .join(" · ")}: ${comment.body}`.replace(/\s+/g, " "),
      onRead: () => handleCommentRead(comment),
      onOpen: () =>
        onOpenMessage?.(
          {
            kind: "changelog",
            vorgangId: comment.vorgang_id,
            commentId: comment.id,
          },
          comment.workspace_id,
        ),
    })),
    ...replies.map((reply) => ({
      key: `r:${replyKey(reply)}`,
      at: reply.reply_at,
      workspace_name: reply.workspace_name,
      kind: "Booking-Antwort",
      text: `${reply.venue_name}${reply.venue_city ? ` ${reply.venue_city}` : ""}: ${
        reply.reply_text || reply.reply_subject || ""
      }`.replace(/\s+/g, " "),
      onRead: () => handleReplyRead(reply),
      // Opening the reply reads it: mark it first, then go to the venue.
      onOpen: async () => {
        await fetch("/api/dashboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "reply",
            project_id: reply.project_id,
            venue_id: reply.venue_id,
          }),
        }).catch(() => {});
        onOpenMessage?.(
          {
            kind: "booking",
            projectId: reply.project_id,
            venueId: reply.venue_id,
            past: reply.project_past,
          },
          reply.workspace_id,
        );
      },
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  return (
    <div className="dashboard">
      {!data && <p className="dashboard-muted">Wird geladen...</p>}

      {data && (
        <div className="dashboard-grid">
          {/* *** AKTUELL *** */}
          <section className="dashboard-card dashboard-card-aktuell">
            <h3 className="dashboard-card-title">
              <CalendarClock size={18} className="dashboard-card-icon" />
              Aktuell
              <span className="dashboard-card-hint">nächste 7 Tage</span>
            </h3>
            {upcoming.length === 0 && (
              <p className="dashboard-muted">
                In den nächsten 7 Tagen steht nichts an.
              </p>
            )}
            {upcoming.length > 0 && (
              <table className="dashboard-table dashboard-table-aktuell">
                <thead>
                  <tr>
                    <th className="dashboard-table-workspace table-header-cell">
                      Workspace
                    </th>
                    <th className="dashboard-table-workspace table-header-cell">
                      Art
                    </th>
                    <th className="dashboard-table-todo table-header-cell">
                      Inhalt
                    </th>
                    <th className="table-header-cell">Datum</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.map((item) => (
                    <tr
                      key={`${item.kind}:${item.id}`}
                      className={`dashboard-table-link ${
                        item.date === data.today ? "dashboard-today" : ""
                      }`}
                      onClick={() =>
                        onOpenMessage?.(upcomingTarget(item), item.workspace_id)
                      }
                    >
                      <td className="dashboard-table-workspace">
                        {item.workspace_name}
                      </td>
                      <td className="dashboard-table-workspace">
                        {KIND_LABELS[item.kind]}
                      </td>
                      <td className="dashboard-table-todo">{item.title}</td>
                      <td className="dashboard-table-nowrap dashboard-date">
                        {item.date === data.today
                          ? "Heute"
                          : formatDate(item.date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* *** MEINE TODOS *** */}
          <section className="dashboard-card dashboard-card-todos">
            <h3 className="dashboard-card-title">
              <ListTodo size={18} className="dashboard-card-icon" />
              Meine ToDos
              <span className="dashboard-count dashboard-count-todos">
                {todos.length}
              </span>
            </h3>
            {todos.length === 0 && (
              <p className="dashboard-muted">Keine offenen ToDos.</p>
            )}
            {todos.length > 0 && (
              <table className="dashboard-table dashboard-table-todos">
                <thead>
                  <tr>
                    <th className="dashboard-table-check table-header-cell"></th>
                    <th className="dashboard-table-workspace table-header-cell">
                      Workspace
                    </th>
                    <th className="dashboard-table-todo table-header-cell">
                      ToDo
                    </th>
                    <th className="dashboard-table-geplant table-header-cell">
                      Geplant
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {todos.map((todo) => (
                    <tr
                      key={todo.id}
                      className="dashboard-table-link"
                      onClick={(e) => {
                        if (!isRowClick(e)) return;
                        onOpenMessage?.(
                          { kind: "view", view: "todo-mine" },
                          todo.workspace_id,
                        );
                      }}
                    >
                      <td className="dashboard-table-check">
                        <input
                          type="checkbox"
                          checked={false}
                          aria-label="Erledigt"
                          onChange={() => handleTodoDone(todo)}
                        />
                      </td>
                      <td className="dashboard-table-workspace">
                        {todo.workspace_name}
                      </td>
                      <td className="dashboard-table-todo">
                        {editing?.id === todo.id ? (
                          <input
                            type="text"
                            className="dashboard-todo-input"
                            aria-label="ToDo umbenennen"
                            autoFocus
                            value={editing.title}
                            onChange={(e) =>
                              setEditing({ id: todo.id, title: e.target.value })
                            }
                            onBlur={() => commitTitle(todo)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") setEditing(null);
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            className="dashboard-todo-title"
                            title="Umbenennen"
                            onClick={() =>
                              setEditing({ id: todo.id, title: todo.title })
                            }
                          >
                            {todo.title}
                          </button>
                        )}
                      </td>
                      <td className="dashboard-table-nowrap">
                        <DateInput
                          className="dashboard-todo-date"
                          aria-label="Geplant"
                          placeholder="-"
                          value={todo.scheduled || ""}
                          clearable
                          onChange={(iso) =>
                            saveTodo(todo, { scheduled: iso || null })
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* *** NEUE MITTEILUNGEN *** */}
          <section className="dashboard-card dashboard-card-messages">
            <h3 className="dashboard-card-title">
              <Bell size={18} className="dashboard-card-icon" />
              Neue Mitteilungen
              <span className="dashboard-count dashboard-count-messages">
                {messages.length}
              </span>
            </h3>
            {messages.length === 0 && (
              <p className="dashboard-muted">Keine ungelesenen Mitteilungen.</p>
            )}
            {messages.length > 0 && (
              <table className="dashboard-table dashboard-table-messages">
                <thead>
                  <tr>
                    <th className="dashboard-table-workspace table-header-cell">
                      Workspace
                    </th>
                    <th className="dashboard-table-nowrap table-header-cell">
                      Art
                    </th>
                    <th className="table-header-cell">Mitteilung</th>
                    <th className="dashboard-table-check table-header-cell"></th>
                  </tr>
                </thead>
                <tbody>
                  {messages.map((message) => (
                    <tr
                      key={message.key}
                      className="dashboard-table-link"
                      onClick={message.onOpen}
                    >
                      <td className="dashboard-table-workspace">
                        {message.workspace_name}
                      </td>
                      <td className="dashboard-table-nowrap">{message.kind}</td>
                      <td
                        className="dashboard-table-ellipsis"
                        title={message.text}
                      >
                        {message.text}
                      </td>
                      <td className="dashboard-table-check">
                        <button
                          type="button"
                          className="secondary dashboard-read"
                          title="Als gelesen markieren"
                          aria-label="Als gelesen markieren"
                          onClick={(e) => {
                            e.stopPropagation();
                            message.onRead();
                          }}
                        >
                          <Check size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* *** TIMELINE (alle Workspaces) *** */}
          <div className="dashboard-timeline-open">
            <button
              type="button"
              className="secondary"
              onClick={() => setShowTimeline(true)}
            >
              <ChartGantt size={16} />
              Gesamte Timeline einblenden
            </button>
          </div>
        </div>
      )}

      {showTimeline && (
        <div
          className="dashboard-timeline-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Timeline – alle Workspaces"
        >
          <div className="dashboard-timeline-header">
            <h2 className="dashboard-timeline-title">
              Timeline
              <span className="dashboard-card-hint">alle Workspaces</span>
            </h2>
            <button
              type="button"
              className="secondary dashboard-timeline-close"
              title="Schliessen"
              aria-label="Schliessen"
              onClick={() => setShowTimeline(false)}
            >
              <X size={18} />
            </button>
          </div>
          <Timeline
            crossWorkspace
            data={timeline}
            onOpenTarget={onOpenMessage}
          />
        </div>
      )}
    </div>
  );
}
