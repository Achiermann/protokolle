// Display text for a member's name label (the coloured chips in the ToDo
// table and the timeline): every word capitalised, and any surname cut to its
// initial — "kevin schneeberger" → "Kevin S.". A single name stays as it is.
// The label itself has a fixed width (.member-label in entry-list.css).
// Colour class of a member's name label: the same pastel for the same name
// everywhere (hash of the lower-cased name onto .entry-list-item-topic-c0…9).
export const memberColorClass = (name) => {
  const key = (name || "").trim().toLowerCase();
  if (!key) return "";
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return `entry-list-item-topic-c${Math.abs(hash) % 10}`;
};

export const formatMemberLabel = (name) => {
  const words = (name || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  if (words.length < 2) return words.join("");
  return `${words[0]} ${words[words.length - 1].charAt(0)}.`;
};
