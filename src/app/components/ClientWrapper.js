"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { peekJump, setJump, takeJump } from "@/lib/jump";
import { useWorkspacesStore } from "../stores/useWorkspacesStore";
import dynamic from "next/dynamic";
import { BOOKING_PATH } from "@/lib/returnTo";
import { isAdminRole, useAuthStore } from "../stores/useAuthStore";
import { useEntriesStore } from "../stores/useEntriesStore";
import { useBookingStore } from "../stores/useBookingStore";
import Sidebar from "./Sidebar";
import AppSwitcher from "./AppSwitcher";
import SidebarFooter from "./SidebarFooter";
import MobileTabBar from "./MobileTabBar";

// Each view is its own chunk, loaded only when it is shown: the phone
// downloads and parses the code of the open view instead of all of them.
// The shell around it (sidebar, tab bar) renders on the server, so the page
// shows up at once; views render on the client only (ssr: false) because
// they depend on client data, dates in the local timezone and localStorage.
const viewLoading = () => <p className="view-loading">Wird geladen...</p>;
const EntryList = dynamic(() => import("./EntryList"), {
  ssr: false,
  loading: viewLoading,
});
const GroupedList = dynamic(() => import("./GroupedList"), {
  ssr: false,
  loading: viewLoading,
});
const TodoList = dynamic(() => import("./TodoList"), {
  ssr: false,
  loading: viewLoading,
});
const MyTodoList = dynamic(() => import("./MyTodoList"), {
  ssr: false,
  loading: viewLoading,
});
const Timeline = dynamic(() => import("./Timeline"), {
  ssr: false,
  loading: viewLoading,
});
const Settings = dynamic(() => import("./Settings"), {
  ssr: false,
  loading: viewLoading,
});
const Changelog = dynamic(() => import("./Changelog"), {
  ssr: false,
  loading: viewLoading,
});
const Forderbereiche = dynamic(() => import("./stiftungen/Forderbereiche"), {
  ssr: false,
  loading: viewLoading,
});
const Eingabefristen = dynamic(() => import("./stiftungen/Eingabefristen"), {
  ssr: false,
  loading: viewLoading,
});
const Projektbuchhaltung = dynamic(
  () => import("./finanzen/Projektbuchhaltung"),
  { ssr: false, loading: viewLoading },
);
const BookingProjects = dynamic(() => import("./booking/BookingProjects"), {
  ssr: false,
  loading: viewLoading,
});
const BookingVenues = dynamic(() => import("./booking/BookingVenues"), {
  ssr: false,
  loading: viewLoading,
});

const BookingPersonas = dynamic(() => import("./booking/BookingPersonas"), {
  ssr: false,
  loading: viewLoading,
});

const MailTemplates = dynamic(() => import("./booking/MailTemplates"), {
  ssr: false,
  loading: viewLoading,
});

const Dashboard = dynamic(() => import("./Dashboard"), {
  ssr: false,
  loading: viewLoading,
});

const DEFAULT_VIEW = {
  p: "list",
  f: "projektbuchhaltung",
  // Admins start in Venues / Festivals; members fall back to Projekte.
  b: "venues",
  d: "dashboard",
};

// Non-admins only ever see Booking › Projekte and their settings.
const MEMBER_VIEWS = ["projekte", "vergangen", "members"];

// The URL reflects the app: `/` = Protokolle, `/?app=f` = Finanzen,
// `/?app=d` = Dashboard, `/booking` = Booking (also the start page of the
// Booking PWA).
const appUrl = (app) =>
  app === "b" ? BOOKING_PATH : app === "p" ? "/" : `/?app=${app}`;

export default function ClientWrapper({
  initialApp = "p",
  initialSession,
  initialEntries,
  initialBooking,
}) {
  // *** VARIABLES ***
  const [activeApp, setActiveApp] = useState(initialApp);
  const [activeView, setActiveView] = useState(DEFAULT_VIEW[initialApp]);
  // One-shot deep link: the entry whose row the target view should open and
  // scroll to (set by the ToDo list's "Zum Traktandum" jump).
  const [focusEntryId, setFocusEntryId] = useState(null);
  // Mobile sidebar overlay, opened from the burger in MobileTabBar.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // The page loaded the session on the server (see page.js); seed the store
  // with it once, on the client only — the server-side store is a module
  // singleton shared by all requests and must never hold a user. During
  // hydration zustand serves its initial state, so server and client markup
  // match; the seeded values arrive in the render right after.
  // Entries / booking data rendered into the page are seeded the same way,
  // marked fresh so the views don't refetch them right away.
  useState(() => {
    if (typeof window === "undefined") return;
    if (initialSession)
      useAuthStore.setState({ ...initialSession, loading: false });
    if (initialEntries) useEntriesStore.getState().seedEntries(initialEntries);
    if (initialBooking) useBookingStore.getState().seedBooking(initialBooking);
  });
  // The prop covers the server render and hydration; afterwards the store
  // is the source of truth.
  const role = useAuthStore((state) => state.role) ?? initialSession?.role;
  const isAdmin = isAdminRole(role);

  // *** FUNCTIONS/HANDLERS ***

  const handleViewChange = (view) => {
    setFocusEntryId(null);
    setActiveView(view);
  };

  const handleAppChange = (app) => {
    // Booking lives on its own route; switching to or from it is a full page
    // load, so the browser reads that route's manifest from the start. After
    // a client-side switch, Safari/Chrome keep the manifest of the first page
    // and "Add to Home Screen" would install Protokolle instead of Booking.
    if ((app === "b") !== (initialApp === "b")) {
      window.location.assign(appUrl(app));
      return;
    }
    // p ↔ f ↔ d stay on `/`: just update the URL so a reload keeps the app.
    window.history.replaceState(null, "", appUrl(app));
    setFocusEntryId(null);
    setActiveApp(app);
    setActiveView(DEFAULT_VIEW[app]);
  };

  // A Dashboard jump that needed a page load (other workspace, Booking):
  // open the view it targets; the view itself finds the spot (lib/jump).
  // After mount on purpose: sessionStorage doesn't exist on the server, and
  // the hydration render must match the server's markup.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    const viewJump =
      (peekJump("view")?.app || "p") === initialApp ? takeJump("view") : null;
    if (viewJump) {
      setActiveView(viewJump.view);
      setFocusEntryId(viewJump.entryId ?? null);
    } else if (initialApp === "p" && peekJump("changelog")) {
      setActiveView("changelog");
    } else if (initialApp === "b" && peekJump("booking")?.past) {
      setActiveView("vergangen");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialApp]);

  // Dashboard › Neue Mitteilungen: go to where the message lives. Another
  // workspace is selected first; Booking is its own route (full load).
  const handleOpenMessage = async (target, workspaceId) => {
    setJump(target);
    const current = useAuthStore.getState().workspace?.id;
    // A view jump may lead into Finanzen (Eingabefristen) instead of
    // Protokolle.
    const targetApp = target.kind === "view" ? target.app || "p" : "p";
    const url = target.kind === "booking" ? BOOKING_PATH : appUrl(targetApp);
    if (workspaceId && workspaceId !== current) {
      try {
        await useWorkspacesStore.getState().selectWorkspace(workspaceId);
      } catch (error) {
        toast.error("Workspace konnte nicht gewechselt werden");
        return;
      }
      window.location.assign(url);
      return;
    }
    if (target.kind === "booking") {
      window.location.assign(url);
      return;
    }
    window.history.replaceState(null, "", url);
    setActiveApp(targetApp);
    if (target.kind === "view") {
      // Same workspace: no reload, so nobody else picks the jump up.
      takeJump("view");
      setFocusEntryId(target.entryId ?? null);
      setActiveView(target.view);
      return;
    }
    setFocusEntryId(null);
    setActiveView("changelog");
  };

  // Jump to wherever the entry is actually listed: archived ones live in the
  // Archiv, entries with notes in Alle Traktanden, and the rest (a scheduled
  // traktandum that has no notes yet) in Offene Traktanden.
  const handleOpenEntry = (entry) => {
    setFocusEntryId(entry.id);
    if (entry.archived) setActiveView("archiv");
    else if (entry.content) setActiveView("list");
    else setActiveView("unbearbeitet");
  };

  const app = isAdmin ? activeApp : "b";
  const view =
    isAdmin || MEMBER_VIEWS.includes(activeView) ? activeView : "projekte";

  // Dashboard: no sidebar (desktop) — a centred card instead, with the app
  // switcher above its top-right corner and the workspace / Einstellungen /
  // Abmelden row under its bottom-left. Phones keep the usual shell.
  const isDashboard = app === "d";

  const mainContent = (
    <main className={`main-content ${isDashboard ? "dashboard-panel" : ""}`}>
      {/* No sidebar here: its title moves into the card. */}
      {isDashboard && (
        <h1 className="sidebar-title dashboard-panel-title">dashboard</h1>
      )}
      {app === "p" && view === "unbearbeitet" && (
        <EntryList
          contentFilter="without"
          title="Offene Traktanden"
          focusEntryId={focusEntryId}
        />
      )}
      {app === "p" && view === "list" && (
        <EntryList
          contentFilter="with"
          title="Alle Traktanden"
          focusEntryId={focusEntryId}
        />
      )}
      {app === "p" && view === "themen" && (
        <GroupedList
          field="topic"
          title="Themen"
          emptyLabel="Noch keine Themen."
        />
      )}
      {app === "p" && view === "todo" && (
        <TodoList onOpenEntry={handleOpenEntry} />
      )}
      {app === "p" && view === "todo-mine" && <MyTodoList />}
      {app === "p" && view === "timeline" && (
        <Timeline onOpenEntry={handleOpenEntry} />
      )}
      {app === "p" && view === "changelog" && <Changelog />}
      {app === "p" && view === "archiv" && (
        <EntryList archived title="Archiv" focusEntryId={focusEntryId} />
      )}

      {app === "d" && view === "dashboard" && (
        <Dashboard onOpenMessage={handleOpenMessage} />
      )}

      {app === "f" && view === "projektbuchhaltung" && <Projektbuchhaltung />}
      {app === "f" && view === "forderbereiche" && <Forderbereiche />}
      {app === "f" && view === "eingabefristen" && <Eingabefristen />}

      {/* Same layout for everyone; admins can click any value to edit it
          and also see the admin-only fields (pickers, checklists, …). */}
      {app === "b" && view === "projekte" && (
        <BookingProjects
          key="current"
          mode={isAdmin ? "intern" : "public"}
          onOpenMailout={() => handleViewChange("mailout")}
          onOpenSettings={() => handleViewChange("members")}
        />
      )}
      {/* Projects whose Zeitraum has ended (Sidebar › Projekte › Vergangen). */}
      {app === "b" && view === "vergangen" && (
        <BookingProjects
          key="past"
          scope="past"
          mode={isAdmin ? "intern" : "public"}
        />
      )}
      {app === "b" && view === "venues" && <BookingVenues />}
      {app === "b" && view === "personas" && <BookingPersonas />}
      {app === "b" && view === "mailout" && <MailTemplates />}

      {view === "members" && <Settings app={app} />}
    </main>
  );

  return (
    <div
      className={`layout-container ${isDashboard ? "layout-dashboard" : ""}`}
    >
      {/* Fixed in the window's top-right corner — in the Dashboard too, so
          p f b ⊞ never move when switching. */}
      {(isAdmin || isDashboard) && (
        <AppSwitcher
          className={isDashboard ? "app-switcher-dashboard" : ""}
          activeApp={app}
          onAppChange={handleAppChange}
        />
      )}
      <Sidebar
        activeApp={app}
        activeView={view}
        isAdmin={isAdmin}
        onViewChange={handleViewChange}
        isOpen={sidebarOpen}
        onOpenChange={setSidebarOpen}
      />
      <MobileTabBar
        activeApp={app}
        isAdmin={isAdmin}
        settingsActive={view === "members" && !sidebarOpen}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onOpenSettings={() => {
          setSidebarOpen(false);
          handleViewChange("members");
        }}
        onAppChange={(next) => {
          setSidebarOpen(false);
          handleAppChange(next);
        }}
      />
      {isDashboard ? (
        <div className="dashboard-stage">
          <div className="dashboard-frame">
            {mainContent}
            <SidebarFooter
              className="dashboard-frame-footer"
              activeView={view}
              onViewChange={handleViewChange}
            />
          </div>
        </div>
      ) : (
        mainContent
      )}
    </div>
  );
}
