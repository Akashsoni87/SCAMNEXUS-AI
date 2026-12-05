import type {
  AgentExecutionReport,
  AgentFinding,
  ConflictingConclusion,
  ExplainableIndicatorScore,
  ExplainableRiskCalculation,
  ModuleRiskLevel,
  SpecialistAgentId,
} from '../shared/investigationSchema.ts';

const SEVERITY_ORDER: Record<'low' | 'medium' | 'high' | 'critical', number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const BASE_POINTS: Record<'low' | 'medium' | 'high' | 'critical', number> = {
  low: 4,
  medium: 8,
  high: 15,
  critical: 24,
};

const AGENT_CATEGORY_MAP: Record<SpecialistAgentId, { category: string; maxPoints: number }> = {
  message_analysis: { category: 'Message & Social Engineering', maxPoints: 28 },
  url_analysis: { category: 'Phishing & URL Infrastructure', maxPoints: 28 },
  identity_verification: { category: 'Identity & Impersonation', maxPoints: 24 },
  financial_analysis: { category: 'Financial & OTP Threat', maxPoints: 32 },
  evidence_correlation: { category: 'Cross-Channel Correlation', maxPoints: 20 },
  risk_assessment: { category: 'Risk Synthesis', maxPoints: 15 },
  protection_recommendation: { category: 'Protection Advisory', maxPoints: 0 },
};

function tokenizeTitle(text: string): Set<string> {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'detected', 'suspicious']);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stopWords.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface DeduplicatedFindingWithOrigin {
  finding: AgentFinding;
  primaryAgentId: SpecialistAgentId;
  contributingAgents: SpecialistAgentId[];
}

export function deduplicateAgentFindings(
  agentReports: AgentExecutionReport[],
  validEvidenceIds: Set<string>
): {
  items: DeduplicatedFindingWithOrigin[];
  rawFindingsCount: number;
  deduplicatedFindingsCount: number;
  duplicatesMergedCount: number;
} {
  const rawEntries: { finding: AgentFinding; agentId: SpecialistAgentId; tokens: Set<string> }[] = [];

  for (const report of agentReports) {
    if (report.agentId === 'risk_assessment' || report.agentId === 'protection_recommendation') {
      continue;
    }
    for (const f of report.findings) {
      const sanitizedRefs = f.evidenceReferences.filter((id) => validEvidenceIds.has(id));
      rawEntries.push({
        agentId: report.agentId,
        finding: {
          ...f,
          evidenceReferences: sanitizedRefs,
          corroboratedByAgents: [report.agentId],
        },
        tokens: tokenizeTitle(f.title),
      });
    }
  }

  const merged: {
    finding: AgentFinding;
    primaryAgentId: SpecialistAgentId;
    contributingAgents: SpecialistAgentId[];
    tokens: Set<string>;
  }[] = [];

  for (const entry of rawEntries) {
    let matchedIndex = -1;
    for (let i = 0; i < merged.length; i++) {
      const existing = merged[i];
      const sim = jaccardSimilarity(entry.tokens, existing.tokens);
      const exactNorm =
        entry.finding.title.trim().toLowerCase() === existing.finding.title.trim().toLowerCase();
      if (exactNorm || sim >= 0.6) {
        matchedIndex = i;
        break;
      }
    }

    if (matchedIndex === -1) {
      merged.push({
        finding: entry.finding,
        primaryAgentId: entry.agentId,
        contributingAgents: [entry.agentId],
        tokens: entry.tokens,
      });
    } else {
      const target = merged[matchedIndex];
      if (!target.contributingAgents.includes(entry.agentId)) {
        target.contributingAgents.push(entry.agentId);
      }
      if (SEVERITY_ORDER[entry.finding.severity] > SEVERITY_ORDER[target.finding.severity]) {
        target.finding.severity = entry.finding.severity;
      }
      if (entry.finding.classification === 'observed_fact') {
        target.finding.classification = 'observed_fact';
      }
      for (const ref of entry.finding.evidenceReferences) {
        if (!target.finding.evidenceReferences.includes(ref)) {
          target.finding.evidenceReferences.push(ref);
        }
      }
      if (entry.finding.description.length > target.finding.description.length) {
        target.finding.description = entry.finding.description;
      }
      target.finding.corroboratedByAgents = [...target.contributingAgents];
    }
  }

  return {
    items: merged.map((m, idx) => ({
      finding: {
        ...m.finding,
        id: `ind_${idx + 1}`,
        corroboratedByAgents: m.contributingAgents,
      },
      primaryAgentId: m.primaryAgentId,
      contributingAgents: m.contributingAgents,
    })),
    rawFindingsCount: rawEntries.length,
    deduplicatedFindingsCount: merged.length,
    duplicatesMergedCount: Math.max(0, rawEntries.length - merged.length),
  };
}

export function detectConflictingConclusions(
  agentReports: AgentExecutionReport[],
  aiReportedConflicts: ConflictingConclusion[]
): ConflictingConclusion[] {
  const conflicts: ConflictingConclusion[] = [...aiReportedConflicts];

  const completed = agentReports.filter(
    (r) =>
      r.status === 'completed' &&
      r.agentId !== 'risk_assessment' &&
      r.agentId !== 'protection_recommendation'
  );

  const highAgents = completed.filter((r) =>
    r.findings.some((f) => f.severity === 'critical' || f.severity === 'high')
  );
  const lowAgents = completed.filter(
    (r) =>
      r.findings.length === 0 ||
      r.findings.every((f) => f.severity === 'low')
  );

  for (const hi of highAgents) {
    for (const lo of lowAgents) {
      const overlap = hi.assignedEvidenceIds.filter((id) =>
        lo.assignedEvidenceIds.includes(id)
      );
      if (overlap.length > 0 && conflicts.length < 6) {
        const alreadyCovered = conflicts.some(
          (c) =>
            (c.agentA === hi.agentName && c.agentB === lo.agentName) ||
            (c.agentA === lo.agentName && c.agentB === hi.agentName)
        );
        if (!alreadyCovered) {
          conflicts.push({
            topic: `Divergent threat signal on shared evidence (${overlap.join(', ')})`,
            agentA: hi.agentName,
            positionA: `Flagged high/critical indicators (${hi.findings[0]?.title || 'Elevated threat'})`,
            agentB: lo.agentName,
            positionB:
              lo.findings.length === 0
                ? 'No significant indicators detected in domain scope'
                : 'Only low-severity indicators found',
            resolutionNote:
              'Different threat dimensions carry different signal strengths; high-severity domain flags are retained while zero-signal domains contribute to uncertainty scoring.',
          });
        }
      }
    }
  }

  return conflicts;
}

export function calculateExplainableRisk(
  deduplicatedItems: DeduplicatedFindingWithOrigin[],
  agentReports: AgentExecutionReport[],
  conflicts: ConflictingConclusion[],
  evidenceCount: number
): ExplainableRiskCalculation {
  const categoryTotalsMap = new Map<string, { points: number; maxPoints: number }>();

  for (const val of Object.values(AGENT_CATEGORY_MAP)) {
    if (val.maxPoints > 0 && !categoryTotalsMap.has(val.category)) {
      categoryTotalsMap.set(val.category, { points: 0, maxPoints: val.maxPoints });
    }
  }

  const indicators: ExplainableIndicatorScore[] = [];
  let rawUncappedPoints = 0;

  for (const item of deduplicatedItems) {
    const { finding, primaryAgentId, contributingAgents } = item;
    const catMeta = AGENT_CATEGORY_MAP[primaryAgentId] ?? {
      category: 'General Threat Signal',
      maxPoints: 20,
    };

    const base = BASE_POINTS[finding.severity];
    const classificationWeight = finding.classification === 'observed_fact' ? 1.0 : 0.65;
    const multiEvidenceOrAgent =
      finding.evidenceReferences.length >= 2 || contributingAgents.length >= 2;
    const corroborationBonus = multiEvidenceOrAgent ? 3 : 0;
    const applied = Math.round(base * classificationWeight) + corroborationBonus;

    rawUncappedPoints += applied;

    const catBucket = categoryTotalsMap.get(catMeta.category) ?? {
      points: 0,
      maxPoints: catMeta.maxPoints,
    };
    catBucket.points = Math.min(catBucket.maxPoints, catBucket.points + applied);
    categoryTotalsMap.set(catMeta.category, catBucket);

    const factLabel =
      finding.classification === 'observed_fact'
        ? 'Observed fact (1.0× weight)'
        : 'Inferred hypothesis (0.65× weight)';

    indicators.push({
      indicatorId: finding.id,
      title: finding.title,
      category: catMeta.category,
      severity: finding.severity,
      classification: finding.classification,
      supportingEvidenceIds: finding.evidenceReferences,
      contributingAgents: contributingAgents.map(
        (id) => agentReports.find((r) => r.agentId === id)?.agentName ?? id
      ),
      basePoints: base,
      corroborationBonus,
      appliedPoints: applied,
      rationale: `${factLabel}; base ${base} pts${
        corroborationBonus > 0 ? ` + ${corroborationBonus} corroboration bonus` : ''
      }. ${finding.description}`,
    });
  }

  const categoryTotals = Array.from(categoryTotalsMap.entries())
    .map(([category, data]) => ({
      category,
      points: data.points,
      maxCategoryContribution: data.maxPoints,
    }))
    .filter((c) => c.points > 0);

  const summedCapped = categoryTotals.reduce((sum, c) => sum + c.points, 0);
  const overallScore = Math.min(100, Math.max(0, summedCapped));

  const severity: ModuleRiskLevel =
    overallScore >= 80
      ? 'Critical'
      : overallScore >= 55
      ? 'High'
      : overallScore >= 25
      ? 'Medium'
      : 'Low';

  const riskCategoryLabel =
    severity === 'Critical'
      ? 'Critical Threat'
      : severity === 'High'
      ? 'High Threat'
      : severity === 'Medium'
      ? 'Elevated Threat'
      : 'Low Threat';

  let uncertaintyMargin = 4;
  const uncertaintyDrivers: string[] = [];

  const failedOrSkipped = agentReports.filter(
    (r) => r.status === 'failed' || r.status === 'skipped'
  );
  if (failedOrSkipped.length > 0) {
    uncertaintyMargin += Math.min(15, failedOrSkipped.length * 4);
    uncertaintyDrivers.push(
      `${failedOrSkipped.length} specialist module(s) had limited or skipped evidence (${failedOrSkipped
        .map((r) => r.agentName)
        .join(', ')})`
    );
  }

  const inferredCount = indicators.filter(
    (i) => i.classification === 'inferred_hypothesis'
  ).length;
  if (indicators.length > 0 && inferredCount / indicators.length > 0.35) {
    uncertaintyMargin += 5;
    uncertaintyDrivers.push(
      `${inferredCount} of ${indicators.length} indicators are inferred hypotheses rather than directly observed artifacts`
    );
  }

  if (conflicts.length > 0) {
    uncertaintyMargin += 4;
    uncertaintyDrivers.push(
      `${conflicts.length} inter-agent analytical divergence(s) detected`
    );
  }

  if (evidenceCount < 2) {
    uncertaintyMargin += 5;
    uncertaintyDrivers.push('Single-artifact submission limits cross-channel corroboration');
  }

  uncertaintyDrivers.push(
    'External live verification (DNS/WHOIS, carrier CDR, bank registry ownership) was not performed'
  );

  uncertaintyMargin = Math.min(35, Math.max(4, uncertaintyMargin));

  const confidence: 'Low' | 'Medium' | 'High' =
    uncertaintyMargin <= 10 ? 'High' : uncertaintyMargin <= 19 ? 'Medium' : 'Low';

  const missingSet = new Set<string>();
  for (const r of agentReports) {
    for (const m of r.missingInformation) {
      if (m.trim()) missingSet.add(m.trim());
    }
  }

  const formulaDescription = `Composite Threat Index (${overallScore}/100 — not a probability of fraud) = Sum of category-capped deterministic indicator weights (${categoryTotals
    .map((c) => `${c.category}: ${c.points}/${c.maxCategoryContribution}`)
    .join(' + ') || '0'}), bounded to 0–100. Observed facts carry 1.0× base weight; AI-inferred hypotheses carry 0.65× weight; multi-source indicators add +3 corroboration points.`;

  return {
    overallScore,
    rawUncappedPoints,
    severity,
    riskCategoryLabel,
    confidence,
    uncertaintyMargin,
    uncertaintyDrivers,
    missingInformation: Array.from(missingSet).slice(0, 12),
    formulaDescription,
    categoryTotals,
    indicators,
  };
}
