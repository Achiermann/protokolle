// PostgREST hands out at most 1000 rows per request (Supabase max_rows).
// Reads every row of a query: the first page with the total count, then
// all further pages at once (not one after the other), in order.
//   build: () => a fresh query builder with select(…, { count: "exact" }
//   added here) and a stable order (end it on a unique column, e.g. id).
// Returns { data, error } like a single query.
export const PAGE_SIZE = 1000;

export async function fetchAll(build) {
  const first = await build().range(0, PAGE_SIZE - 1);
  if (first.error) return { data: null, error: first.error };
  const rows = first.data || [];
  const total = first.count ?? rows.length;
  if (rows.length >= total || rows.length < PAGE_SIZE) {
    return { data: rows, error: null };
  }
  const starts = [];
  for (let from = PAGE_SIZE; from < total; from += PAGE_SIZE) {
    starts.push(from);
  }
  const pages = await Promise.all(
    starts.map((from) => build().range(from, from + PAGE_SIZE - 1)),
  );
  const failed = pages.find((page) => page.error);
  if (failed) return { data: null, error: failed.error };
  return {
    data: rows.concat(...pages.map((page) => page.data || [])),
    error: null,
  };
}
