import type {
  CorrelationNodeType,
  InvestigationRecord,
} from '../../shared/investigationSchema';

export interface CrossCaseEntity {
  key: string;
  type: CorrelationNodeType;
  label: string;
  riskFlagged: boolean;
  cases: {
    caseId: string;
    caseCode: string;
    caseTitle: string;
    riskScore: number;
    evidenceCount: number;
  }[];
  totalMentions: number;
}

export function buildCrossCaseEntityIndex(
  records: InvestigationRecord[]
): CrossCaseEntity[] {
  const map = new Map<string, CrossCaseEntity>();

  for (const record of records) {
    const seenInCase = new Set<string>();
    for (const node of record.correlationGraph.nodes) {
      if (node.type === 'message') continue;
      const key = `${node.type}:${node.label.trim().toLowerCase()}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          type: node.type,
          label: node.label,
          riskFlagged: node.riskFlagged,
          cases: [],
          totalMentions: 0,
        };
        map.set(key, entry);
      }
      if (node.riskFlagged) entry.riskFlagged = true;
      entry.totalMentions += Math.max(1, node.evidenceIds.length);

      if (!seenInCase.has(key)) {
        seenInCase.add(key);
        entry.cases.push({
          caseId: record.id,
          caseCode: record.caseCode,
          caseTitle: record.caseTitle,
          riskScore: record.analysis.riskIntelligence.riskScore,
          evidenceCount: node.evidenceIds.length,
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.cases.length !== a.cases.length) return b.cases.length - a.cases.length;
    if (b.totalMentions !== a.totalMentions) return b.totalMentions - a.totalMentions;
    return a.label.localeCompare(b.label);
  });
}
