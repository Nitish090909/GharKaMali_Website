// booking.gardener_notes is either a JSON string written on visit completion —
// {"tasks": [...checklist titles done...], "notes": "free text" | null} — or
// plain text (failed visits, older rows). Never render the raw value.
export type GardenerNotes = { tasks: string[]; notes: string | null };

const cleanTasks = (v: any): string[] =>
  Array.isArray(v) ? v.map((t) => String(t ?? '').trim()).filter(Boolean) : [];

const cleanText = (v: any): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
};

export function parseGardenerNotes(raw: any): GardenerNotes {
  if (raw == null || raw === '') return { tasks: [], notes: null };
  if (typeof raw === 'object') {
    return { tasks: cleanTasks(raw.tasks), notes: cleanText(raw.notes) };
  }
  const text = String(raw).trim();
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { tasks: cleanTasks(parsed.tasks), notes: cleanText(parsed.notes) };
      }
    } catch {
      /* not JSON — treat as plain text below */
    }
  }
  return { tasks: [], notes: cleanText(text) };
}

// Prefer server-parsed fields (gardener_note_text / completed_tasks) when the
// API supplies them; otherwise parse gardener_notes.
export function gardenerNotesOf(src: any): GardenerNotes {
  if (!src) return { tasks: [], notes: null };
  const parsed = parseGardenerNotes(src.gardener_notes);
  const hasText = src.gardener_note_text !== undefined;
  const hasTasks = Array.isArray(src.completed_tasks);
  return {
    tasks: hasTasks ? cleanTasks(src.completed_tasks) : parsed.tasks,
    notes: hasText ? cleanText(src.gardener_note_text) : parsed.notes,
  };
}
