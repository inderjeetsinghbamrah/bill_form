export interface LocalSavedRef {
  reference_no: string;
  claimant_name: string;
  exam_held_in: string;
  total_amount: number;
  saved_at: string;
}

const STORAGE_KEY = "psbte_saved_bill_refs_v1";
const MAX_LOCAL_REFS = 50;

export function getLocalSavedRefs(): LocalSavedRef[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalSavedRef =>
        Boolean(item) &&
        typeof item.reference_no === "string" &&
        item.reference_no.trim().length > 0
    );
  } catch {
    return [];
  }
}

export function hasLocalSavedRef(referenceNo: string): boolean {
  const target = referenceNo.trim().toLowerCase();
  if (!target) return false;
  return getLocalSavedRefs().some(
    (item) => item.reference_no.trim().toLowerCase() === target
  );
}

export function saveLocalRef(entry: LocalSavedRef): LocalSavedRef[] {
  if (typeof window === "undefined") return [];
  const normalizedRef = entry.reference_no.trim();
  if (!normalizedRef) return getLocalSavedRefs();

  const existing = getLocalSavedRefs().filter(
    (item) => item.reference_no.trim().toLowerCase() !== normalizedRef.toLowerCase()
  );
  const next: LocalSavedRef[] = [
    {
      reference_no: normalizedRef,
      claimant_name: entry.claimant_name.trim(),
      exam_held_in: entry.exam_held_in.trim(),
      total_amount: Number.isFinite(entry.total_amount) ? entry.total_amount : 0,
      saved_at: entry.saved_at || new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_LOCAL_REFS);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("psbte-local-refs-change"));
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return next;
}

export function removeLocalRef(referenceNo: string): LocalSavedRef[] {
  if (typeof window === "undefined") return [];
  const target = referenceNo.trim().toLowerCase();
  const next = getLocalSavedRefs().filter(
    (item) => item.reference_no.trim().toLowerCase() !== target
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("psbte-local-refs-change"));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function subscribeLocalRefs(callback: () => void): () => void {
  window.addEventListener("psbte-local-refs-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("psbte-local-refs-change", callback);
    window.removeEventListener("storage", callback);
  };
}

export function getLocalRefsCountSnapshot(): number {
  return getLocalSavedRefs().length;
}

export function getServerLocalRefsCountSnapshot(): number {
  return 0;
}
