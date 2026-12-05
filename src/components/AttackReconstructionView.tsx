import { ArrowDown, GitBranch, Plus, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { InvestigationRecord } from '../../shared/investigationSchema';
import { RiskIndicator } from './RiskBadge';

interface AttackReconstructionViewProps {
  records: InvestigationRecord[];
  activeRecord: InvestigationRecord | null;
  onSelectCase: (id: string) => void;
  onStartNew: () => void;
}

export function AttackReconstructionView({
  records,
  activeRecord,
  onSelectCase,
  onStartNew,
}: AttackReconstructionViewProps) {
  if (!activeRecord) {
    return (
      <div className="space-y-6">
        <div className="border-b border-cyan-500/20 pb-5">
          <p className="text-xs font-mono font-medium text-cyan-400">
            ADVERSARY SEQUENCE MODELING
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            Attack Reconstruction
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Step-by-step reconstruction of the likely scam lifecycle, separating observed evidence from AI-inferred steps.
          </p>
        </div>

        <div className="cyber-glass rounded-xl p-12 text-center">
          <GitBranch className="w-10 h-10 text-cyan-400/60 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-100">
            No investigation selected for reconstruction
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">
            Complete a new investigation or load a synthetic demo case to visualize the step-by-step attack sequence and disruption points.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Start New Investigation</span>
          </button>
        </div>
      </div>
    );
  }

  const reconstruction = activeRecord.attackReconstruction ?? {
    scamPatternName: activeRecord.analysis.primaryFraudTypology,
    overallNarrative: activeRecord.analysis.evidenceCorrelation.attackFlowNarrative,
    stages: activeRecord.evidence.map((ev, idx) => ({
      stageNumber: idx + 1,
      stageTitle: `Contact / Artifact Exposure: ${ev.label}`,
      classification: 'Observed' as const,
      description: `Target received or observed artifact ${ev.id} (${ev.type.replace('_', ' ')}).`,
      supportingEvidenceIds: [ev.id],
      attackerTactic: 'Multi-channel social engineering',
      disruptionPoint: 'Verify independently through official channels before acting.',
    })),
    preventiveLessons: activeRecord.analysis.protectionAdvisor.evidencePreservationTips,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-cyan-500/20 pb-5">
        <div>
          <p className="text-xs font-mono font-medium text-cyan-400">
            ADVERSARY SEQUENCE MODELING · {activeRecord.caseCode}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            Attack Reconstruction
          </h1>
          <p className="mt-1 text-sm text-slate-300 max-w-2xl">
            Reconstructs the likely scam pattern from initial contact to extraction attempt, distinguishing directly observed evidence from AI-inferred transitions.
          </p>
        </div>

        {records.length > 1 && (
          <div className="shrink-0">
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Active Investigation Case
            </label>
            <select
              value={activeRecord.id}
              onChange={(e) => onSelectCase(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.caseCode} — {r.caseTitle.slice(0, 48)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Pattern Summary Banner */}
      <section className="cyber-glass rounded-xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-cyan-300">RECONSTRUCTED SCAM PATTERN</p>
            <h2 className="text-lg font-semibold text-slate-50 mt-0.5">
              {reconstruction.scamPatternName}
            </h2>
          </div>
          <RiskIndicator
            level={activeRecord.analysis.riskIntelligence.severity}
            score={activeRecord.analysis.riskIntelligence.riskScore}
          />
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          {reconstruction.overallNarrative}
        </p>
      </section>

      {/* Step-by-Step Attack Kill-Chain */}
      <div className="space-y-3">
        {reconstruction.stages.map((stage, idx) => {
          const isObserved = stage.classification === 'Observed';
          return (
            <div key={stage.stageNumber} className="space-y-3">
              <div className="cyber-glass rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      0{stage.stageNumber}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-100">
                        {stage.stageTitle}
                      </h3>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        Tactic: {stage.attackerTactic}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-mono font-semibold whitespace-nowrap ${
                      isObserved ? 'text-cyan-300' : 'text-purple-300'
                    }`}
                  >
                    {stage.classification}
                  </span>
                </div>

                <p className="text-sm text-slate-200 leading-relaxed">
                  {stage.description}
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="flex items-start gap-2 text-slate-300">
                    <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-200">Supporting Evidence: </span>
                      <span className="font-mono text-cyan-300">
                        {stage.supportingEvidenceIds.length > 0
                          ? stage.supportingEvidenceIds.join(', ')
                          : 'AI-inferred transition (no direct artifact)'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-emerald-200">Disruption Control: </span>
                      <span className="text-slate-300">{stage.disruptionPoint}</span>
                    </div>
                  </div>
                </div>
              </div>

              {idx < reconstruction.stages.length - 1 && (
                <div className="flex justify-center">
                  <ArrowDown className="w-4 h-4 text-cyan-400/60" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Defensive Lessons */}
      {reconstruction.preventiveLessons.length > 0 && (
        <section className="cyber-glass rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-cyan-300">
            Preventive Safeguards & Pattern Takeaways
          </h3>
          <ul className="space-y-2 text-sm text-slate-300">
            {reconstruction.preventiveLessons.map((lesson, idx) => (
              <li key={idx}>• {lesson}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
