"use client";

import { useState } from "react";
import { DatabaseBackup, Download } from "lucide-react";
import SettingsSectionTitle from "./SettingsSectionTitle";
import toast from "react-hot-toast";

// Settings › Backup: downloads all data of the user's workspaces as one
// compressed file (see /api/backup). Export only, no restore.
export default function BackupSection() {
  const [loading, setLoading] = useState(false);

  const handleBackup = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/backup");
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.error?.message || "Backup konnte nicht erstellt werden",
        );
      }
      const blob = await response.blob();
      const filename =
        response.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] || "protokolle-backup.json.gz";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Give the browser time to start the download before revoking.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);

      toast.success(`Backup erstellt (${formatSize(blob.size)})`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="settings-section">
      <SettingsSectionTitle icon={DatabaseBackup} color={8}>
        Backup
      </SettingsSectionTitle>
      <p className="settings-hint">
        Lädt alle Daten aller Workspaces, in denen du Mitglied bist, als
        komprimierte Datei herunter (.json.gz).
      </p>
      <button
        type="button"
        className="secondary settings-backup-button"
        onClick={handleBackup}
        disabled={loading}
      >
        <Download size={16} />
        {loading ? "Backup wird erstellt…" : "Backup erstellen"}
      </button>
    </section>
  );
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
