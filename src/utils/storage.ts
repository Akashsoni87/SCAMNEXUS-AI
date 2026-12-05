import {
  InvestigationRecordSchema,
  type InvestigationRecord,
} from '../../shared/investigationSchema';

const STORAGE_KEY = 'scamnexus_investigations_v1';

export function loadInvestigations(): InvestigationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: InvestigationRecord[] = [];
    for (const item of parsed) {
      const check = InvestigationRecordSchema.safeParse(item);
      if (check.success) {
        valid.push(check.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveInvestigations(records: InvestigationRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // If localStorage quota is exceeded due to large base64 screenshots, strip binary fileBase64 from older records while keeping metadata & analysis
    try {
      const compacted = records.map((rec, idx) =>
        idx === 0
          ? rec
          : {
              ...rec,
              evidence: rec.evidence.map((ev) =>
                ev.fileBase64 ? { ...ev, fileBase64: undefined } : ev
              ),
            }
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Best-effort persistence
    }
  }
}
