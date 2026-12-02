"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import toast from "react-hot-toast";
import { useTodosStore } from "../stores/useTodosStore";
import "../../styles/dashboard.css";

// App switcher › Dashboard: an overview across every workspace the user
// belongs to (see /api/dashboard) —
//   Meine ToDos         — own open todos, tick off right here
//   Neue Mitteilungen   — unread changelog comments and Booking replies
//   Aktuell             — todos, Ziele and Traktanden due in the next 7 days

const KIND_LABELS = { todo: "ToDo", ziel: "Ziel", traktandum: "Traktandum" };

const formatDate = (iso) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("de-CH", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString("de-CH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

// Dated todos first (soonest on top), then the rest, newest first.
const compareTodos = (a, b) => {
  if (a.scheduled && b.scheduled) return a.scheduled < b.scheduled ? -1 : 1;
  if (a.scheduled) return -1;
  if (b.scheduled) return 1;
  return a.date_created < b.date_created ? 1 : -1;
};

export default function Dashboard() {
  // *** VARIABLES ***
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const todos = [...(data?.todos || [])].sort(compareTodos);
  const changelog = data?.changelog || [];
  const replies = data?.replies || [];
  const upcoming = data?.upcoming || [];
  const messageCount = changelog.length + replies.length;

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard")
      .then((res) => {
        if (!res.ok) throw new Error("fetch failed");
        return res.json();
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) toast.error("Dashboard konnte nicht geladen werden");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  return (
    <div className="dashboard">
      <h2 className="section-title dashboard-title">Dashboard</h2>

      {loading && <p className="dashboard-muted">Wird geladen...</p>}

      {!loading && data && (
        <div className="dashboard-grid">
          {/* *** MEINE TODOS *** */}
          <section className="dashboard-card dashboard-card-wide">
            <h3 className="dashboard-card-title">
              Meine ToDos
              <span className="dashboard-count">{todos.length}</span>
            </h3>
            {todos.length === 0 && (
              <p className="dashboard-muted">Keine offenen ToDos.</p>
            )}
            {todos.length > 0 && (
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th className="dashboard-table-check table-header-cell"></th>
                    <th className="table-header-cell">Workspace</th>
                    <th className="table-header-cell">ToDo</th>
                    <th className="table-header-cell">Geplant</th>
                  </tr>
                </thead>
                <tbody>
                  {todos.map((todo) => (
                    <tr key={todo.id}>
                      <td className="dashboard-table-check">
                        <input
                          type="checkbox"
                          checked={false}
                          aria-label="Erledigt"
                          onChange={() => handleTodoDone(todo)}
                        />
                      </td>
                      <td className="dashboard-table-nowrap">
                        {todo.workspace_name}
                      </td>
                      <td>{todo.title}</td>
                      <td className="dashboard-table-nowrap">
                        {todo.scheduled ? formatDate(todo.scheduled) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* *** NEUE MITTEILUNGEN *** */}
          <section className="dashboard-card">
            <h3 className="dashboard-card-title">
              Neue Mitteilungen
              <span className="dashboard-count">{messageCount}</span>
            </h3>
            {messageCount === 0 && (
              <p className="dashboard-muted">Keine ungelesenen Mitteilungen.</p>
            )}

            {changelog.length > 0 && (
              <>
                <h4 className="dashboard-subtitle">Changelog</h4>
                <ul className="dashboard-list">
                  {changelog.map((comment) => (
                    <li key={comment.id} className="dashboard-item">
                      <div className="dashboard-item-main">
                        <span className="dashboard-item-meta">
                          {comment.workspace_name}
                          {comment.vorgang_name && ` · ${comment.vorgang_name}`}
                          {` · ${comment.created_by_name || "Unbekannt"}, ${formatDateTime(comment.created_at)}`}
                        </span>
                        <span className="dashboard-item-text">
                          {comment.body}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="secondary dashboard-read"
                        title="Als gelesen markieren"
                        aria-label="Als gelesen markieren"
                        onClick={() => handleCommentRead(comment)}
                      >
                        <Check size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {replies.length > 0 && (
              <>
                <h4 className="dashboard-subtitle">Booking-Antworten</h4>
                <ul className="dashboard-list">
                  {replies.map((reply) => (
                    <li key={replyKey(reply)} className="dashboard-item">
                      <div className="dashboard-item-main">
                        <span className="dashboard-item-title">
                          {reply.venue_name}
                          {reply.venue_city && ` (${reply.venue_city})`}
                        </span>
                        <span className="dashboard-item-meta">
                          {reply.workspace_name} · {reply.project_name} ·{" "}
                          {formatDateTime(reply.reply_at)}
                          {reply.reply_from && ` · ${reply.reply_from}`}
                        </span>
                        {reply.reply_subject && (
                          <span className="dashboard-item-subject">
                            {reply.reply_subject}
                          </span>
                        )}
                        {reply.reply_text && (
                          <span className="dashboard-item-text dashboard-item-clip">
                            {reply.reply_text}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="secondary dashboard-read"
                        title="Als gelesen markieren"
                        aria-label="Als gelesen markieren"
                        onClick={() => handleReplyRead(reply)}
                      >
                        <Check size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {/* *** AKTUELL *** */}
          <section className="dashboard-card">
            <h3 className="dashboard-card-title">
              Aktuell
              <span className="dashboard-card-hint">nächste 7 Tage</span>
            </h3>
            {upcoming.length === 0 && (
              <p className="dashboard-muted">
                In den nächsten 7 Tagen steht nichts an.
              </p>
            )}
            <ul className="dashboard-list">
              {upcoming.map((item) => (
                <li
                  key={`${item.kind}:${item.id}`}
                  className={`dashboard-item dashboard-upcoming ${item.date === data.today ? "dashboard-today" : ""}`}
                >
                  <span className="dashboard-date">
                    {item.date === data.today ? "Heute" : formatDate(item.date)}
                  </span>
                  <span
                    className={`dashboard-kind dashboard-kind-${item.kind}`}
                  >
                    {KIND_LABELS[item.kind]}
                  </span>
                  <div className="dashboard-item-main">
                    <span className="dashboard-item-title">{item.title}</span>
                    <span className="dashboard-item-meta">
                      {item.workspace_name}
                      {item.topic && ` · ${item.topic}`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
