// A show's time span from its schedule (Ablauf): from the first timed line
// to the last one plus an hour, read in list order; a time earlier than the
// one before it counts as after midnight. Without any time: 20:00–21:00.
// Floating local times (no TZ). Shared by the iCal feed and the shows export.

const DEFAULT_SHOW_MINUTES = 20 * 60;

// { start, end } as "YYYY-MM-DDTHH:MM:SS" (local, may roll past midnight),
// plus the schedule as text lines ("19:00 Soundcheck").
export function showTimes(show) {
  const items = Array.isArray(show.schedule_items) ? show.schedule_items : [];
  const lines = items
    .filter((item) => item?.time || item?.text)
    .map((item) =>
      [item.time, (item.text || "").trim()].filter(Boolean).join(" "),
    );
  const minutes = [];
  let offset = 0;
  for (const item of items) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(item?.time || "");
    if (!match) continue;
    let value = Number(match[1]) * 60 + Number(match[2]) + offset;
    if (minutes.length && value < minutes[minutes.length - 1]) {
      offset += 24 * 60;
      value += 24 * 60;
    }
    minutes.push(value);
  }
  const first = minutes.length ? minutes[0] : DEFAULT_SHOW_MINUTES;
  const last = minutes.length ? minutes[minutes.length - 1] : first;
  return {
    start: localDateTime(show.show_date, first),
    end: localDateTime(show.show_date, last + 60),
    lines,
  };
}

// "YYYY-MM-DDTHH:MM:SS" for a date plus minutes from its midnight.
function localDateTime(isoDate, minutesFromMidnight) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCMinutes(minutesFromMidnight);
  return d.toISOString().slice(0, 19);
}
