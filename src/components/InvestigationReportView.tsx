import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  GitBranch,
  Globe,
  HelpCircle,
  Info,
  Link2,
  MessageSquare,
  ShieldCheck,
  SkipForward,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type {
  AgentExecutionReport,
  InvestigationRecord,
} from '../../shared/investigationSchema';
import { RiskIndicator } from './RiskBadge';
import { CorrelationGraphView } from './CorrelationGraphView';

interface InvestigationReportViewProps {
  record: InvestigationRecord;
  onStartNew: () => void;
  onOpenReconstruction: () => void;
}

type ReportTab =
  | 'overview'
  | 'agents'
  | 'message'
  | 'url'
  | 'identity'
  | 'financial'
  | 'correlation'
  | 'protection'
  | 'evidence';

const TABS: { id: ReportTab; label: string; icon: typeof ShieldCheck }[] = [
  { id: 'overview', label: 'Risk Intelligence', icon: ShieldCheck },
  { id: 'agents', label: '7 Specialist Agents', icon: Cpu },
  { id: 'message', label: 'Message Agent', icon: MessageSquare },
  { id: 'url', label: 'URL Agent', icon: Globe },
  { id: 'identity', label: 'Identity Agent', icon: UserCheck },
  { id: 'financial', label: 'Financial Agent', icon: Wallet },
  { id: 'correlation', label: 'Threat Graph', icon: Link2 },
  { id: 'protection', label: 'Protection Advisor', icon: AlertTriangle },
  { id: 'evidence', label: 'Evidence Locker', icon: FileText },
];

function AgentStatusBadge({ status }: { status: AgentExecutionReport['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 whitespace-nowrap">
        <SkipForward className="w-3.5 h-3.5 text-slate-500" />
        <span>Skipped</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
        <span>Failed</span>
      </span>
    );
  }
  return <span className="text-xs text-slate-400">{status}</span>;
}

export function InvestigationReportView({
  record,
  onStartNew,
  onOpenReconstruction,
}: InvestigationReportViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    record.orchestration?.agentReports[0]?.agentId ?? 'message_analysis'
  );

  const { analysis, correlationGraph, evidence, orchestration } = record;
  const risk = analysis.riskIntelligence;
  const explainable = orchestration?.explainableRisk;

  const scoreBarColor =
    risk.riskScore >= 80
      ? 'bg-rose-500'
      : risk.riskScore >= 55
      ? 'bg-orange-400'
      : risk.riskScore >= 30
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  const handleExportDossier = () => {
    const blob = new Blob([JSON.stringify(record, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.caseCode.toLowerCase()}-forensic-dossier.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const selectedAgentReport =
    orchestration?.agentReports.find((r) => r.agentId === selectedAgentId) ??
    orchestration?.agentReports[0] ??
    null;

  return (
    <div className="space-y-6">
      {/* Case Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between border-b border-cyan-500/20 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
            <span className="font-semibold text-cyan-300">{record.caseCode}</span>
            <span aria-hidden="true">·</span>
            <span>{new Date(record.createdAt).toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{evidence.length} evidence artifacts</span>
            {orchestration && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {(orchestration.totalDurationMs / 1000).toFixed(1)}s orchestration
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Confidence: {risk.confidence}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-50">
            {record.caseTitle}
          </h1>
          <p className="mt-1 text-sm font-medium text-cyan-300">
            Typology: {analysis.primaryFraudTypology}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenReconstruction}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-950/50 transition-colors whitespace-nowrap shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Attack Reconstruction</span>
          </button>
          <button
            type="button"
            onClick={handleExportDossier}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
          >
            <span>New Investigation</span>
          </button>
        </div>
      </div>

      {/* Explainable Composite Threat Index Hero */}
      <section className="cyber-glass rounded-xl p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-4 lg:border-r lg:border-slate-800 lg:pr-6">
            <p className="text-xs font-mono font-semibold text-cyan-300">
              COMPOSITE THREAT INDEX (0–100)
            </p>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-4xl font-bold font-mono tabular-nums text-slate-50">
                {risk.riskScore}
              </span>
              <span className="text-sm text-slate-400 font-mono">/ 100</span>
              <RiskIndicator level={risk.severity} />
            </div>
            <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
              {explainable?.riskCategoryLabel ?? `${risk.severity} Threat`} · Deterministic indicator index (not a probability of fraud)
            </p>
            {explainable && (
              <p className="mt-1 text-xs font-mono text-amber-300 tabular-nums">
                Uncertainty: ±{explainable.uncertaintyMargin} pts · {explainable.confidence} confidence
              </p>
            )}
            <div className="mt-3 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${scoreBarColor}`}
                style={{ width: `${Math.min(100, Math.max(0, risk.riskScore))}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
              {risk.scoreExplanation}
            </p>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Executive Investigation Summary
              </h2>
              <p className="mt-1 text-sm text-slate-300 leading-relaxed">
                {analysis.executiveSummary}
              </p>
              {orchestration?.executionDisclosure && (
                <p className="mt-2 text-[11px] font-mono text-slate-400">
                  Engine Transparency: {orchestration.executionDisclosure}
                </p>
              )}
            </div>

            <div className="pt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-slate-800">
              <div>
                <p className="text-[11px] text-slate-400">Message Agent</p>
                <div className="mt-1">
                  <RiskIndicator level={analysis.messageIntelligence.moduleRiskLevel} />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">URL Agent</p>
                <div className="mt-1">
                  <RiskIndicator level={analysis.urlIntelligence.moduleRiskLevel} />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Identity Agent</p>
                <div className="mt-1">
                  <RiskIndicator level={analysis.identityIntelligence.moduleRiskLevel} />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Financial Agent</p>
                <div className="mt-1">
                  <RiskIndicator
                    level={analysis.financialThreatIntelligence.moduleRiskLevel}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Module Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-950/80 border border-slate-800 p-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Explainable Risk Intelligence Dashboard */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {orchestration && (
            <section className="cyber-glass rounded-xl p-5 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Specialist Prompt Execution & Deduplication Status
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {orchestration.deduplicationStats.rawFindingsCount} raw findings →{' '}
                    {orchestration.deduplicationStats.deduplicatedFindingsCount} unique indicators (
                    {orchestration.deduplicationStats.duplicatesMergedCount} duplicates merged ·{' '}
                    {orchestration.conflictingConclusions.length} contradictions detected)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('agents')}
                  className="text-xs font-medium text-cyan-300 hover:text-cyan-200 hover:underline whitespace-nowrap shrink-0"
                >
                  Inspect All 7 Specialist Outputs →
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {orchestration.agentReports.map((rep) => (
                  <button
                    key={rep.agentId}
                    type="button"
                    onClick={() => {
                      setSelectedAgentId(rep.agentId);
                      setActiveTab('agents');
                    }}
                    className="text-left cyber-glass-subtle rounded-md hover:border-cyan-400/40 p-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <AgentStatusBadge status={rep.status} />
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {(rep.durationMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-100 truncate">
                      {rep.agentName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {rep.assignedEvidenceIds.length} artifacts · {rep.findings.length} findings · {rep.confidence} conf.
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 cyber-glass rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  Contributing Indicators & Deterministic Score Calculation
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {explainable
                    ? explainable.formulaDescription
                    : 'Point attribution for every threat indicator contributing to the Composite Threat Index.'}
                </p>
              </div>

              {explainable && explainable.categoryTotals.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 border-y border-slate-800 py-3">
                  {explainable.categoryTotals.map((cat) => (
                    <div key={cat.category} className="text-xs">
                      <p className="text-slate-400 truncate">{cat.category}</p>
                      <p className="font-mono font-semibold text-cyan-300 tabular-nums mt-0.5">
                        {cat.points} / {cat.maxCategoryContribution} pts
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-slate-800/80">
                {explainable ? (
                  explainable.indicators.map((ind) => (
                    <div key={ind.indicatorId} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-medium text-slate-300">{ind.category}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                ind.classification === 'observed_fact'
                                  ? 'font-semibold text-emerald-400'
                                  : 'font-semibold text-amber-300'
                              }
                            >
                              {ind.classification === 'observed_fact'
                                ? 'Observed Fact (1.0×)'
                                : 'AI-Inferred Hypothesis (0.65×)'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <RiskIndicator level={ind.severity} />
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-100">
                            {ind.title}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums shrink-0">
                          +{ind.appliedPoints} pts
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{ind.rationale}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 pt-0.5">
                        <span>
                          Evidence:{' '}
                          {ind.supportingEvidenceIds.length > 0
                            ? ind.supportingEvidenceIds.join(', ')
                            : 'General context'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Agents: {ind.contributingAgents.join(', ')}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  risk.scoreFactors.map((factor, idx) => (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-slate-100">
                            {factor.factor}
                          </p>
                          <p className="text-xs text-slate-400">{factor.category}</p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums shrink-0">
                          +{factor.impactPoints} pts
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-300">{factor.rationale}</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Right 5 Cols: Confidence, Missing Info, Contradictions, Recommendations */}
            <div className="lg:col-span-5 space-y-6">
              {explainable && (
                <section className="cyber-glass rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-100">
                      Confidence, Uncertainty & Missing Info
                    </h3>
                    <span className="text-xs font-mono font-semibold text-amber-300 tabular-nums">
                      ±{explainable.uncertaintyMargin} pts
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">
                      Uncertainty Drivers
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {explainable.uncertaintyDrivers.map((drv, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <HelpCircle className="w-3.5 h-3.5 text-amber-300 mt-0.5 shrink-0" />
                          <span>{drv}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {explainable.missingInformation.length > 0 && (
                    <div className="border-t border-slate-800 pt-3">
                      <h4 className="text-xs font-semibold text-slate-300 mb-2">
                        Missing Information
                      </h4>
                      <ul className="space-y-1 text-xs text-slate-400">
                        {explainable.missingInformation.map((m, i) => (
                          <li key={i}>• {m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {orchestration && orchestration.conflictingConclusions.length > 0 && (
                <section className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-amber-200">
                    Contradictory Findings Detected ({orchestration.conflictingConclusions.length})
                  </h3>
                  <div className="space-y-3">
                    {orchestration.conflictingConclusions.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-amber-500/25 bg-slate-950/70 p-3 text-xs space-y-1"
                      >
                        <p className="font-semibold text-slate-100">{c.topic}</p>
                        <p className="text-slate-300">
                          <strong className="text-cyan-300">{c.agentA}:</strong> {c.positionA}
                        </p>
                        <p className="text-slate-300">
                          <strong className="text-cyan-300">{c.agentB}:</strong> {c.positionB}
                        </p>
                        <p className="text-slate-400 pt-1">Resolution: {c.resolutionNote}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="cyber-glass rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-100">
                    Connected Entities & Protection
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('correlation')}
                    className="text-xs font-medium text-cyan-300 hover:underline"
                  >
                    Open Threat Graph →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center border border-slate-800 rounded-md p-3 bg-slate-950/60">
                  <div>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-50">
                      {correlationGraph.summary.totalEntities}
                    </p>
                    <p className="text-[11px] text-slate-400">Entities</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold font-mono tabular-nums text-cyan-300">
                      {correlationGraph.summary.totalLinks}
                    </p>
                    <p className="text-[11px] text-slate-400">Links</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold font-mono tabular-nums text-blue-300">
                      {correlationGraph.summary.sharedEntitiesCount}
                    </p>
                    <p className="text-[11px] text-slate-400">Cross-Linked</p>
                  </div>
                </div>
                <div className="border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold text-slate-300">
                      Priority Protection Actions
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveTab('protection')}
                      className="text-xs font-medium text-cyan-300 hover:underline"
                    >
                      All Actions →
                    </button>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    {analysis.protectionAdvisor.immediateActions.slice(0, 3).map((act, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono font-semibold text-rose-400 shrink-0">
                          [{act.priority}]
                        </span>
                        <span>{act.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 7 Specialist Agents Deep Dive */}
      {activeTab === 'agents' && (
        <div className="space-y-6">
          {!orchestration ? (
            <div className="cyber-glass rounded-xl p-8 text-center text-sm text-slate-400">
              This dossier was created before the 7-agent orchestrator telemetry upgrade. Run a new investigation to inspect per-agent facts, indicators, limitations, and recommendations.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-4 cyber-glass rounded-xl overflow-hidden divide-y divide-slate-800/80">
                <div className="p-4 bg-slate-950/60">
                  <h3 className="text-sm font-semibold text-slate-100">
                    7 Specialist Agent Prompts
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    3 execution stages · {(orchestration.totalDurationMs / 1000).toFixed(1)}s total
                  </p>
                </div>
                {orchestration.agentReports.map((rep) => {
                  const active = selectedAgentReport?.agentId === rep.agentId;
                  return (
                    <button
                      key={rep.agentId}
                      type="button"
                      onClick={() => setSelectedAgentId(rep.agentId)}
                      className={`w-full text-left p-4 transition-colors ${
                        active ? 'bg-cyan-500/15' : 'hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">
                          {rep.agentName}
                        </span>
                        <AgentStatusBadge status={rep.status} />
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                        <span>{rep.assignedEvidenceIds.length} artifacts</span>
                        <span aria-hidden="true">·</span>
                        <span>{(rep.durationMs / 1000).toFixed(2)}s</span>
                        <span aria-hidden="true">·</span>
                        <span>{rep.confidence} conf.</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8 cyber-glass rounded-xl p-6 space-y-6">
                {selectedAgentReport && (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <Bot className="w-4 h-4 text-cyan-400" />
                          <h3 className="text-base font-semibold text-slate-100">
                            {selectedAgentReport.agentName}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs font-mono text-slate-400">
                          Evidence References:{' '}
                          {selectedAgentReport.assignedEvidenceIds.length > 0
                            ? selectedAgentReport.assignedEvidenceIds.join(', ')
                            : 'None'}
                        </p>
                      </div>
                      <div className="text-right">
                        <AgentStatusBadge status={selectedAgentReport.status} />
                        <p className="mt-1 text-xs text-slate-400">
                          Confidence: <strong className="text-slate-200">{selectedAgentReport.confidence}</strong>
                        </p>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-cyan-300 mb-1">
                        Findings Summary & Confidence Rationale
                      </h4>
                      <p className="text-sm text-slate-200 leading-relaxed">
                        {selectedAgentReport.summary}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-400">
                        Confidence rationale: {selectedAgentReport.confidenceRationale}
                      </p>
                    </div>

                    {/* Suspicious Indicators & Recommendations */}
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      <div className="cyber-glass-subtle rounded-md p-4 space-y-2">
                        <h4 className="text-xs font-semibold text-rose-300">
                          Suspicious Indicators ({selectedAgentReport.suspiciousIndicators?.length ?? 0})
                        </h4>
                        {(selectedAgentReport.suspiciousIndicators?.length ?? 0) === 0 ? (
                          <p className="text-xs text-slate-500">None flagged.</p>
                        ) : (
                          <ul className="space-y-1.5 text-xs text-slate-200">
                            {selectedAgentReport.suspiciousIndicators?.map((ind, i) => (
                              <li key={i}>• {ind}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="cyber-glass-subtle rounded-md p-4 space-y-2">
                        <h4 className="text-xs font-semibold text-cyan-300">
                          Specialist Recommendations ({selectedAgentReport.recommendations?.length ?? 0})
                        </h4>
                        {(selectedAgentReport.recommendations?.length ?? 0) === 0 ? (
                          <p className="text-xs text-slate-500">None added.</p>
                        ) : (
                          <ul className="space-y-1.5 text-xs text-slate-200">
                            {selectedAgentReport.recommendations?.map((rec, i) => (
                              <li key={i}>• {rec}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Facts vs Assumptions */}
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      <div className="rounded-md border border-emerald-500/25 bg-emerald-950/20 p-4 space-y-2">
                        <h4 className="text-xs font-semibold text-emerald-300">
                          Observed Facts ({selectedAgentReport.observedFacts.length})
                        </h4>
                        {selectedAgentReport.observedFacts.length === 0 ? (
                          <p className="text-xs text-slate-500">No direct facts recorded.</p>
                        ) : (
                          <ul className="space-y-2 text-xs text-slate-200">
                            {selectedAgentReport.observedFacts.map((fact, idx) => (
                              <li key={idx}>
                                <p>{fact.statement}</p>
                                <p className="font-mono text-[11px] text-emerald-300/80 mt-0.5">
                                  Refs: {fact.evidenceIds.join(', ') || 'None'}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-md border border-amber-500/25 bg-amber-950/20 p-4 space-y-2">
                        <h4 className="text-xs font-semibold text-amber-300">
                          AI-Inferred Assumptions ({selectedAgentReport.inferredAssumptions.length})
                        </h4>
                        {selectedAgentReport.inferredAssumptions.length === 0 ? (
                          <p className="text-xs text-slate-500">No assumptions recorded.</p>
                        ) : (
                          <ul className="space-y-2 text-xs text-slate-200">
                            {selectedAgentReport.inferredAssumptions.map((asm, idx) => (
                              <li key={idx}>
                                <p className="font-medium">{asm.statement}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Basis: {asm.basis} · Uncertainty: {asm.uncertainty}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Limitations & Missing Info */}
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 border-t border-slate-800 pt-4">
                      <div>
                        <h4 className="text-xs font-semibold text-slate-300 mb-2">
                          Limitations
                        </h4>
                        <ul className="space-y-1 text-xs text-slate-400">
                          {selectedAgentReport.limitations.map((lim, i) => (
                            <li key={i}>• {lim}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-slate-300 mb-2">
                          Missing Information
                        </h4>
                        {selectedAgentReport.missingInformation.length === 0 ? (
                          <p className="text-xs text-slate-500">None flagged.</p>
                        ) : (
                          <ul className="space-y-1 text-xs text-slate-400">
                            {selectedAgentReport.missingInformation.map((mi, i) => (
                              <li key={i}>• {mi}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'message' && (
        <section className="cyber-glass rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Message Intelligence Agent
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Detects psychological urgency, coercion, impersonation cues, and linguistic manipulation across text artifacts.
              </p>
            </div>
            <RiskIndicator level={analysis.messageIntelligence.moduleRiskLevel} />
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">
            {analysis.messageIntelligence.findingsSummary}
          </p>

          <div>
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Detected Urgency & Pressure Phrases
            </h4>
            {analysis.messageIntelligence.urgencyIndicators.length === 0 ? (
              <p className="text-xs text-slate-500">
                No explicit urgency triggers extracted.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Quoted Phrase</th>
                      <th className="py-2.5 px-4 font-semibold">Manipulation Tactic</th>
                      <th className="py-2.5 px-4 font-semibold">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {analysis.messageIntelligence.urgencyIndicators.map((ind, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-mono text-slate-100">
                          “{ind.phrase}”
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{ind.tactic}</td>
                        <td className="py-2.5 px-4">
                          <RiskIndicator level={ind.severity} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 pt-2">
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Manipulation Tactics
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.messageIntelligence.manipulationTactics.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Impersonation Cues
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.messageIntelligence.impersonationCues.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Suspicious Language Flags
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.messageIntelligence.suspiciousLanguageFlags.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'url' && (
        <section className="cyber-glass rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                URL Intelligence Agent
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Examines URL structure, lookalike domains, suspicious TLDs, and phishing path indicators.
              </p>
            </div>
            <RiskIndicator level={analysis.urlIntelligence.moduleRiskLevel} />
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-cyan-500/30 bg-cyan-950/35 px-3.5 py-2.5 text-xs text-cyan-200">
            <Info className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
            <span>{analysis.urlIntelligence.verificationNotice}</span>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">
            {analysis.urlIntelligence.findingsSummary}
          </p>

          {analysis.urlIntelligence.analyzedUrls.length === 0 ? (
            <p className="text-xs text-slate-500">
              No URLs were found across the submitted evidence artifacts.
            </p>
          ) : (
            <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg">
              {analysis.urlIntelligence.analyzedUrls.map((u, idx) => (
                <div key={idx} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-amber-300 break-all">
                      {u.url}
                    </span>
                    <RiskIndicator level={u.structuralRisk} />
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                    <span>
                      Domain: <strong className="font-mono text-slate-200">{u.extractedDomain}</strong>
                    </span>
                    {u.looksLikeTyposquattingOf && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Imitates: <strong className="text-slate-200">{u.looksLikeTyposquattingOf}</strong>
                        </span>
                      </>
                    )}
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300 pt-1">
                    {u.indicators.map((ind, j) => (
                      <li key={j}>• {ind}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'identity' && (
        <section className="cyber-glass rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Identity Intelligence Agent
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Identifies impersonation claims, spoofed personas, and cross-artifact identity mismatches without assuming external verification.
              </p>
            </div>
            <RiskIndicator level={analysis.identityIntelligence.moduleRiskLevel} />
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">
            {analysis.identityIntelligence.findingsSummary}
          </p>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Claimed Organizations
              </h4>
              {analysis.identityIntelligence.claimedOrganizations.length === 0 ? (
                <p className="text-xs text-slate-500">None identified.</p>
              ) : (
                <ul className="space-y-1.5 text-sm text-slate-200">
                  {analysis.identityIntelligence.claimedOrganizations.map((org, i) => (
                    <li key={i} className="font-medium">
                      • {org}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Claimed Personas & Roles
              </h4>
              {analysis.identityIntelligence.claimedPersonas.length === 0 ? (
                <p className="text-xs text-slate-500">None identified.</p>
              ) : (
                <ul className="space-y-1.5 text-sm text-slate-200">
                  {analysis.identityIntelligence.claimedPersonas.map((p, i) => (
                    <li key={i}>• {p}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Detected Identity Inconsistencies
            </h4>
            {analysis.identityIntelligence.inconsistencies.length === 0 ? (
              <p className="text-xs text-slate-500">No explicit inconsistencies flagged.</p>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg">
                {analysis.identityIntelligence.inconsistencies.map((inc, idx) => (
                  <div key={idx} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm text-slate-200">{inc.description}</p>
                      <p className="mt-1 text-xs font-mono text-slate-400">
                        Conflicting artifacts: {inc.conflictingEvidenceIds.join(', ') || 'General'}
                      </p>
                    </div>
                    <RiskIndicator level={inc.severity} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'financial' && (
        <section className="cyber-glass rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Financial Threat Intelligence Agent
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Examines payment demands, mule accounts, irreversible rails, and OTP/PIN/credential harvesting.
              </p>
            </div>
            <RiskIndicator
              level={analysis.financialThreatIntelligence.moduleRiskLevel}
            />
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">
            {analysis.financialThreatIntelligence.findingsSummary}
          </p>

          <div className="rounded-md border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-200">
                OTP / PIN / Credential Harvesting Detected
              </span>
              <span
                className={`text-xs font-semibold ${
                  analysis.financialThreatIntelligence.otpOrCredentialHarvesting
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {analysis.financialThreatIntelligence.otpOrCredentialHarvesting
                  ? 'YES — Active Harvesting Signal'
                  : 'NO'}
              </span>
            </div>
            {analysis.financialThreatIntelligence.otpHarvestingDetails && (
              <p className="mt-2 text-xs text-slate-300">
                {analysis.financialThreatIntelligence.otpHarvestingDetails}
              </p>
            )}
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Extracted Payment Demands
            </h4>
            {analysis.financialThreatIntelligence.paymentDemands.length === 0 ? (
              <p className="text-xs text-slate-500">
                No direct monetary transfer demand identified.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Amount</th>
                      <th className="py-2.5 px-4 font-semibold">Rail / Method</th>
                      <th className="py-2.5 px-4 font-semibold">Target Account / Handle</th>
                      <th className="py-2.5 px-4 font-semibold">Threat Assessment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {analysis.financialThreatIntelligence.paymentDemands.map((pd, i) => (
                      <tr key={i}>
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-100 tabular-nums">
                          {pd.amountOrRange}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{pd.railOrMethod}</td>
                        <td className="py-2.5 px-4 font-mono text-rose-300">
                          {pd.targetAccountOrHandle}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{pd.riskReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {analysis.financialThreatIntelligence.suspiciousAccountDetails.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Suspicious Account & Rail Details
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.financialThreatIntelligence.suspiciousAccountDetails.map(
                  (detail, i) => (
                    <li key={i} className="font-mono">
                      • {detail}
                    </li>
                  )
                )}
              </ul>
            </div>
          )}
        </section>
      )}

      {activeTab === 'correlation' && (
        <div className="space-y-6">
          <section className="cyber-glass rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  Evidence Correlation Agent & Threat Graph
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Connects phone numbers, URLs, domains, claimed organizations, payment details, emails, and messages with Observed, AI-inferred, and Independently verified labels.
                </p>
              </div>
              <RiskIndicator level={analysis.evidenceCorrelation.moduleRiskLevel} />
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">
              {analysis.evidenceCorrelation.findingsSummary}
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-cyan-300">Attack Flow Narrative:</strong> {analysis.evidenceCorrelation.attackFlowNarrative}
            </p>

            {analysis.evidenceCorrelation.crossEvidenceLinks.length > 0 && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {analysis.evidenceCorrelation.crossEvidenceLinks.map((link, idx) => (
                  <div
                    key={idx}
                    className="cyber-glass-subtle rounded-md p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-2 font-mono font-semibold text-cyan-300">
                      <span>{link.sourceEvidenceId}</span>
                      <span aria-hidden="true">→</span>
                      <span>{link.targetEvidenceId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-purple-300">{link.connectionType} (AI-inferred)</span>
                    </div>
                    <p className="mt-1.5 text-slate-300">{link.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <CorrelationGraphView graph={correlationGraph} evidence={evidence} />
        </div>
      )}

      {activeTab === 'protection' && (
        <section className="cyber-glass rounded-xl p-6 space-y-6">
          <div className="border-b border-slate-800 pb-4">
            <h3 className="text-base font-semibold text-slate-100">
              Protection Advisor Agent
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Practical containment, escalation, and evidence preservation actions tailored to this investigation.
            </p>
          </div>

          <div className="space-y-3">
            {analysis.protectionAdvisor.immediateActions.map((action, idx) => (
              <div
                key={idx}
                className="cyber-glass-subtle rounded-lg p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-100">
                    {idx + 1}. {action.title}
                  </h4>
                  <span
                    className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                      action.priority === 'Immediate'
                        ? 'text-rose-400'
                        : action.priority === 'High'
                        ? 'text-amber-300'
                        : 'text-cyan-300'
                    }`}
                  >
                    {action.priority}
                  </span>
                </div>
                <p className="text-sm text-slate-200">{action.steps}</p>
                <p className="text-xs text-slate-400">Rationale: {action.rationale}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 pt-2">
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Recommended Reporting Channels
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.protectionAdvisor.reportingChannels.map((ch, i) => (
                  <li key={i}>• {ch}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-cyan-300 mb-2">
                Evidence Preservation Guidance
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {analysis.protectionAdvisor.evidencePreservationTips.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'evidence' && (
        <section className="cyber-glass rounded-xl divide-y divide-slate-800/80">
          {evidence.map((ev) => (
            <div key={ev.id} className="p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono font-semibold text-cyan-300">{ev.id}</span>
                <span>{ev.type.replace('_', ' ').toUpperCase()}</span>
              </div>
              <h4 className="text-sm font-semibold text-slate-100">{ev.label}</h4>
              <div className="rounded-md bg-slate-950/75 border border-slate-800 p-3 text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
                {ev.messageText ||
                  ev.url ||
                  [
                    ev.emailFrom ? `From: ${ev.emailFrom}` : '',
                    ev.emailReplyTo ? `Reply-To: ${ev.emailReplyTo}` : '',
                    ev.emailSubject ? `Subject: ${ev.emailSubject}` : '',
                    ev.emailBody || '',
                  ]
                    .filter(Boolean)
                    .join('\n') ||
                  ev.transcriptText ||
                  (ev.payeeIdentifier
                    ? `Amount: ${ev.paymentCurrency || ''} ${ev.paymentAmount || ''}\nMethod: ${ev.paymentMethod || ''}\nPayee: ${ev.payeeIdentifier}\nBeneficiary: ${ev.beneficiaryName || ''}\nOTP Requested: ${ev.otpRequested ? 'Yes' : 'No'}\nNotes: ${ev.paymentNotes || ''}`
                    : '') ||
                  ev.fileTextPreview ||
                  ev.fileNotes ||
                  ev.fileName}
              </div>
              {ev.type === 'file' &&
                ev.fileBase64 &&
                ev.fileMimeType?.startsWith('image/') && (
                  <img
                    src={`data:${ev.fileMimeType};base64,${ev.fileBase64}`}
                    alt={ev.label}
                    className="max-h-72 rounded border border-slate-700 object-contain"
                  />
                )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
