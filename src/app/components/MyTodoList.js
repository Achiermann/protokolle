"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { useTodosStore } from "../stores/useTodosStore";
import "../../styles/todo-list.css";
import "../../styles/entry-list.css";
import "../../styles/filters.css";

// Sidebar › ToDo › Meine ToDos: the signed-in user's todos from every
// workspace they belong to (see /api/todos/mine). No "Für" column (they are
// all yours) and no Thema; a Workspace column instead. Rows only tick off;
// editing happens in the workspace's own ToDo list.

const getSortValue = (todo, column) => {
  if (column === "title") return (todo.title || "").toLowerCase();
  if (column === "workspace") return (todo.workspace_name || "").toLowerCase();
  // ISO date strings sort as dates; "~" pushes unscheduled ones to the end.
  if (column === "scheduled") return todo.scheduled || "~";
  return new Date(todo.date_created).getTime();
};

const formatDate = (dateString) =>
  new Date(dateString).toLocaleDateString("de-DE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

export default function MyTodoList() {
  // *** VARIABLES ***
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDone, setShowDone] = useState(false);
  const [filterSearch, setFilterSearch] = useState("");
  const [sortBy, setSortBy] = useState("date");
  const [sortDir, setSortDir] = useState("desc");

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    let cancelled = false;
    fetch("/api/todos/mine")
      .then((res) => {
        if (!res.ok) throw new Error("fetch failed");
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setTodos(data.items || []);
      })
      .catch(() => {
        if (!cancelled) toast.error("ToDos konnten nicht geladen werden");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDir(column === "date" ? "desc" : "asc");
    }
  };

  const sortIndicator = (column) => {
    if (sortBy !== column) return "";
    return sortDir === "asc" ? " ▲" : " ▼";
  };

  const handleToggleDone = async (todo) => {
    try {
      const res = await fetch("/api/todos/mine", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: todo.id, done: !todo.done }),
      });
      if (!res.ok) throw new Error("update failed");
      const { item } = await res.json();
      setTodos((list) =>
        list.map((t) => (t.id === item.id ? { ...t, ...item } : t)),
      );
      // The active workspace's ToDo cache may hold this row too.
      const store = useTodosStore.getState();
      if (store.loaded) store.fetchTodos({ silent: true });
    } catch (error) {
      toast.error("Aktualisierung fehlgeschlagen");
    }
  };

  const filteredAndSorted = useMemo(() => {
    let result = [...todos];
    const term = filterSearch.trim().toLowerCase();
    if (term) {
      result = result.filter((todo) =>
        `${todo.title} ${todo.workspace_name}`.toLowerCase().includes(term),
      );
    }
    result.sort((a, b) => {
      const valA = getSortValue(a, sortBy);
      const valB = getSortValue(b, sortBy);
      if (valA < valB) return sortDir === "asc" ? -1 : 1;
      if (valA > valB) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return result;
  }, [todos, filterSearch, sortBy, sortDir]);

  const openTodos = filteredAndSorted.filter((t) => !t.done);
  const doneTodos = filteredAndSorted.filter((t) => t.done);

  const renderTable = (list, variant) => (
    <table className="todo-list-table todo-list-table-mine">
      <thead>
        <tr>
          <th className="todo-list-table-th-check table-header-cell"></th>
          <th
            className="entry-list-table-th-sortable table-header-cell"
            onClick={() => handleSort("title")}
          >
            ToDo{sortIndicator("title")}
          </th>
          <th
            className="entry-list-table-th-sortable table-header-cell"
            onClick={() => handleSort("workspace")}
          >
            Workspace{sortIndicator("workspace")}
          </th>
          <th
            className="entry-list-table-th-sortable table-header-cell"
            onClick={() => handleSort("date")}
          >
            Datum{sortIndicator("date")}
          </th>
          <th
            className="entry-list-table-th-sortable table-header-cell"
            onClick={() => handleSort("scheduled")}
          >
            Geplant{sortIndicator("scheduled")}
          </th>
        </tr>
      </thead>
      <tbody>
        {list.map((todo) => (
          <tr key={todo.id} className="todo-list-table-row">
            <td className="todo-list-table-td-check">
              {variant === "done" ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => handleToggleDone(todo)}
                  title="Zurück zu offen"
                >
                  <RotateCcw size={16} />
                </button>
              ) : (
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => handleToggleDone(todo)}
                />
              )}
            </td>
            <td>
              <span className="todo-list-item-title todo-list-item-nowrap">
                {todo.title}
              </span>
            </td>
            <td>
              <div className="todo-list-item-title todo-list-item-nowrap">
                {todo.workspace_name}
              </div>
            </td>
            <td>
              <div className="todo-list-item-title todo-list-item-nowrap">
                {formatDate(todo.date_created)}
              </div>
            </td>
            <td>
              <div className="todo-list-item-title todo-list-item-nowrap">
                {todo.scheduled ? formatDate(todo.scheduled) : "-"}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div className="todo-list">
      <div className="entry-list-toolbar">
        <div className="todo-list-header">
          <h2 className="section-title">Meine ToDos</h2>
        </div>
        <div className="filters-container">
          <div className="filter-field">
            <label htmlFor="my-todo-filter-search">Suche</label>
            <input
              type="text"
              id="my-todo-filter-search"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder="Nach Begriff filtern..."
            />
          </div>
        </div>
      </div>

      {loading && <p>ToDos werden geladen...</p>}

      {!loading && todos.length === 0 && (
        <div className="todo-list-empty">
          <p>Keine ToDos für dich.</p>
        </div>
      )}

      {!loading && todos.length > 0 && filteredAndSorted.length === 0 && (
        <div className="todo-list-empty">
          <p>Keine ToDos entsprechen deinen Filtern.</p>
        </div>
      )}

      {!loading && openTodos.length > 0 && renderTable(openTodos, "open")}

      {!loading && doneTodos.length > 0 && (
        <>
          <div
            className="todo-list-header todo-list-header-done"
            onClick={() => setShowDone(!showDone)}
          >
            <h2 className="section-title">Erledigt ({doneTodos.length})</h2>
            {showDone ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
          {showDone && renderTable(doneTodos, "done")}
        </>
      )}
    </div>
  );
}
