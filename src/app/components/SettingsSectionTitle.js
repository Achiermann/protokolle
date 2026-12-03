"use client";

import "../../styles/entry-list.css";
import "../../styles/settings.css";

// Title of an Einstellungen section: an icon and the title on a coloured
// label — the pastel fills of the Themen / name labels
// (.entry-list-item-topic-c0 … c9 in entry-list.css), but with the normal
// text colour. Each section passes its own colour index.
export default function SettingsSectionTitle({ icon: Icon, color, children }) {
  return (
    <h3 className="settings-section-title">
      <span
        className={`settings-section-label entry-list-item-topic-c${color}`}
      >
        {Icon && <Icon size={16} aria-hidden="true" />}
        {children}
      </span>
    </h3>
  );
}
