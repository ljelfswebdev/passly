// A bounded field-level comparison for the first page of an import.
export function differences(oldPack, nextPack, limit = 40) {
  const changes = [];
  function walk(left, right, path) {
    if (left === right || changes.length >= limit) return;
    if (left && right && typeof left === "object" && typeof right === "object") {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        walk(
          left[key],
          right[key],
          path + (Array.isArray(right) ? "[" + key + "]" : (path ? "." : "") + key),
        );
      }
      return;
    }
    const snippet = (v) => (typeof v === "string" ? v : JSON.stringify(v) || "—").slice(0, 250);
    changes.push({ path, before: snippet(left), after: snippet(right) });
  }
  walk(oldPack, nextPack, "");
  return changes;
}
