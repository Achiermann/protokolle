"use client";

import { LayoutDashboard } from "lucide-react";
import "../../styles/app-switcher.css";

// `className`: the Dashboard places it above its card instead of fixed in
// the top-right corner of the window.
export default function AppSwitcher({
  activeApp = "p",
  onAppChange,
  className = "",
}) {
  // *** VARIABLES ***
  const apps = [
    { key: "p", label: "p", title: "Protokoll" },
    { key: "f", label: "f", title: "Finanzen" },
    { key: "b", label: "b", title: "Booking" },
    { key: "d", label: <LayoutDashboard size={18} />, title: "Dashboard" },
  ];

  // *** FUNCTIONS/HANDLERS ***
  const handleClick = (key) => {
    if (onAppChange) onAppChange(key);
  };

  return (
    <div className={`app-switcher ${className}`.trim()}>
      {apps.map((app) => (
        <button
          key={app.key}
          type="button"
          title={app.title}
          aria-label={app.title}
          className={`app-switcher-button ${activeApp === app.key ? "active" : ""}`}
          onClick={() => handleClick(app.key)}
        >
          {app.label}
        </button>
      ))}
    </div>
  );
}
