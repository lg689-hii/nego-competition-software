// Keep unsent scores in this tab only. Session storage survives a reload or an
// interrupted meeting without leaving confidential scores on a shared device.
export function scoreDraft(event, match, judge, submitted) {
  const key = ["scores", event.id, match, judge].join(".");
  // Fields follow the rubric order, so ignore a draft started on another rubric
  // or before a later version of the sheet was submitted.
  const base = JSON.stringify([event.rubric, submitted ?? null]);
  return {
    read() {
      try {
        const row = JSON.parse(sessionStorage.getItem(key));
        return row?.base === base ? row.values : null;
      } catch {
        return null;
      }
    },
    save(form) {
      const values = Object.fromEntries(new FormData(form));
      this.write(values);
      return values;
    },
    write(values) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ base, values }));
      } catch {}
    },
    clear() {
      try {
        sessionStorage.removeItem(key);
      } catch {}
    },
  };
}
