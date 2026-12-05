import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FolderOpen,
  GitBranch,
  Network,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  EvidenceType,
  InvestigationRecord,
  ModuleRiskLevel,
} from '../../shared/investigationSchema';
import { RiskIndicator } from './RiskBadge';
import { SAMPLE_SCENARIOS, type SampleScenario } from '../data/sampleInvestigations';

interface CaseArchiveViewProps {
  records: InvestigationRecord[];
  onOpenCase: (id: string) => void;
  onDeleteCase: (id: string) => void;
  onStartNew: () => void;
  onLoadDemoScenario: (scenario: SampleScenario) => void;
  onOpenReconstruction: (caseId?: string) => void;
  onOpenCorrelation: () => void;
}

const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  sms_whatsapp: 'SMS / WhatsApp',
  url: 'Suspicious URLs',
  email: 'Emails',
  call_transcript: 'Call Transcripts',
  payment_request: 'Payment Requests',
  file: 'Screenshots & Files',
};

const SYNTHETIC_DEMO_BASELINE = {
  note: 'Synthetic Demo Baseline (Sample Telemetry Preview — not live investigations)',
  severityCounts: { Critical: 2, High: 3, Medium: 1, Low: 1 },
  channelCounts: [
    { label: 'SMS / WhatsApp', count: 5 },
    { label: 'Suspicious URLs', count: 4 },
    { label: 'Emails', count: 3 },
    { label: 'Call Transcripts', count: 2 },
    { label: 'Payment Requests', count: 4 },
    { label: 'Screenshots & Files', count: 2 },
  ],
};

export function CaseArchiveView({
  records,
  onOpenCase,
  onDeleteCase,
  onStartNew,
  onLoadDemoScenario,
  onOpenReconstruction,
  onOpenCorrelation,
}: CaseArchiveViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | ModuleRiskLevel>('ALL');
  const [showSyntheticBaseline, setShowSyntheticBaseline] = useState(false);

  const isShowingSyntheticPreview = records.length === 0 && showSyntheticBaseline;

  const metrics = useMemo(() => {
    const totalCases = records.length;
    const highRiskCases = records.filter(
      (r) =>
        r.analysis.riskIntelligence.severity === 'High' ||
        r.analysis.riskIntelligence.severity === 'Critical'
    );
    const totalEvidence = records.reduce((acc, r) => acc + r.evidence.length, 0);
    const totalEntities = records.reduce(
      (acc, r) => acc + r.correlationGraph.summary.totalEntities,
      0
    );
    const avgScore =
      totalCases > 0
        ? Math.round(
            records.reduce((acc, r) => acc + r.analysis.riskIntelligence.riskScore, 0) /
              totalCases
          )
        : 0;

    const severityCounts: Record<ModuleRiskLevel, number> = {
      Critical: 0,
      High: 0,
      Medium: 0,
      Low: 0,
    };
    const channelMap = new Map<EvidenceType, number>([
      ['sms_whatsapp', 0],
      ['url', 0],
      ['email', 0],
      ['call_transcript', 0],
      ['payment_request', 0],
      ['file', 0],
    ]);

    for (const r of records) {
      severityCounts[r.analysis.riskIntelligence.severity]++;
      for (const ev of r.evidence) {
        channelMap.set(ev.type, (channelMap.get(ev.type) ?? 0) + 1);
      }
    }

    const channelCounts = Array.from(channelMap.entries()).map(([type, count]) => ({
      label: EVIDENCE_TYPE_LABELS[type],
      count,
    }));

    return {
      totalCases,
      highRiskCount: highRiskCases.length,
      highRiskCases,
      totalEvidence,
      totalEntities,
      avgScore,
      severityCounts,
      channelCounts,
    };
  }, [records]);

  const activeSeverityCounts = isShowingSyntheticPreview
    ? SYNTHETIC_DEMO_BASELINE.severityCounts
    : metrics.severityCounts;

  const activeChannelCounts = isShowingSyntheticPreview
    ? SYNTHETIC_DEMO_BASELINE.channelCounts
    : metrics.channelCounts;

  const maxChannelCount = Math.max(1, ...activeChannelCounts.map((c) => c.count));
  const totalSeverityCount = Math.max(
    1,
    activeSeverityCounts.Critical +
      activeSeverityCounts.High +
      activeSeverityCounts.Medium +
      activeSeverityCounts.Low
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (
        severityFilter !== 'ALL' &&
        rec.analysis.riskIntelligence.severity !== severityFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.caseTitle.toLowerCase().includes(q) ||
        rec.caseCode.toLowerCase().includes(q) ||
        rec.analysis.primaryFraudTypology.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, severityFilter]);

  return (
    <div className="space-y-6">
      {/* Command Center Top Header & Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-cyan-500/20 pb-5">
        <div>
          <p className="text-xs font-mono font-medium text-cyan-400">
            SECURITY OPERATIONS COMMAND CENTER
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            Fraud & Cyber Threat Operations
          </h1>
          <p className="mt-1 text-sm text-slate-300 max-w-2xl">
            Monitor multi-evidence investigations, high-risk case indicators, artifact processing telemetry, and cross-case threat patterns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenReconstruction()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-950/50 hover:border-cyan-400/50 transition-colors whitespace-nowrap shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Attack Reconstruction</span>
          </button>
          <button
            type="button"
            onClick={onOpenCorrelation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-950/50 hover:border-cyan-400/50 transition-colors whitespace-nowrap shrink-0"
          >
            <Network className="w-3.5 h-3.5" />
            <span>Entity Directory</span>
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 shadow-[0_0_20px_-4px_rgba(34,211,238,0.55)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Investigation</span>
          </button>
        </div>
      </div>

      {/* Central Panel: THREAT INTELLIGENCE OVERVIEW */}
      <section className="cyber-glass rounded-xl p-6 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-cyan-500/20 pb-4">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-bold tracking-wide text-slate-50">
                THREAT INTELLIGENCE OVERVIEW
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {records.length > 0
                  ? `Live operational telemetry computed from ${records.length} saved investigation dossier(s).`
                  : isShowingSyntheticPreview
                  ? SYNTHETIC_DEMO_BASELINE.note
                  : 'Actual workspace telemetry (0 saved investigations). Load a demo case or toggle synthetic baseline preview.'}
              </p>
            </div>
          </div>

          {records.length === 0 && (
            <button
              type="button"
              onClick={() => setShowSyntheticBaseline((v) => !v)}
              className="rounded-md border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              {showSyntheticBaseline
                ? 'Hide Synthetic Demo Stats'
                : 'Preview Synthetic Demo Stats'}
            </button>
          )}
        </div>

        {/* 4 Key Stat Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="cyber-glass-subtle rounded-lg p-4">
            <p className="text-xs font-medium text-slate-400">Saved Investigations</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-50">
              {isShowingSyntheticPreview ? '7 (Demo)' : metrics.totalCases}
            </p>
            <p className="mt-1 text-[11px] text-cyan-300/80 font-mono">
              {isShowingSyntheticPreview
                ? 'Synthetic sample telemetry'
                : `Mean Threat Index: ${metrics.avgScore}/100`}
            </p>
          </div>

          <div className="cyber-glass-subtle rounded-lg p-4">
            <p className="text-xs font-medium text-slate-400">High / Critical Cases</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-400">
              {isShowingSyntheticPreview ? '5 (Demo)' : metrics.highRiskCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 font-mono">
              Index ≥ 55 threshold
            </p>
          </div>

          <div className="cyber-glass-subtle rounded-lg p-4">
            <p className="text-xs font-medium text-slate-400">Evidence Artifacts</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-cyan-300">
              {isShowingSyntheticPreview ? '20 (Demo)' : metrics.totalEvidence}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 font-mono">
              Processed across 7 agents
            </p>
          </div>

          <div className="cyber-glass-subtle rounded-lg p-4">
            <p className="text-xs font-medium text-slate-400">Correlated Entities</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-300">
              {isShowingSyntheticPreview ? '34 (Demo)' : metrics.totalEntities}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 font-mono">
              Phones, URLs, Orgs, Rails
            </p>
          </div>
        </div>

        {/* Threat Distribution Charts & Activity Timeline */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chart 1: Threat Severity Distribution */}
          <div className="lg:col-span-4 cyber-glass-subtle rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">
                Threat Severity Distribution
              </h3>
              {isShowingSyntheticPreview && (
                <span className="text-[10px] font-mono text-amber-300">SYNTHETIC DEMO</span>
              )}
            </div>

            <div className="space-y-3">
              {(
                [
                  { label: 'Critical', count: activeSeverityCounts.Critical, bar: 'bg-rose-500' },
                  { label: 'High', count: activeSeverityCounts.High, bar: 'bg-orange-400' },
                  { label: 'Medium', count: activeSeverityCounts.Medium, bar: 'bg-amber-400' },
                  { label: 'Low', count: activeSeverityCounts.Low, bar: 'bg-emerald-400' },
                ] as const
              ).map((row) => {
                const pct =
                  records.length === 0 && !isShowingSyntheticPreview
                    ? 0
                    : Math.round((row.count / totalSeverityCount) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{row.label}</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.bar} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Evidence Processing Status by Vector */}
          <div className="lg:col-span-4 cyber-glass-subtle rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">
                Evidence Processing by Vector
              </h3>
              {isShowingSyntheticPreview && (
                <span className="text-[10px] font-mono text-amber-300">SYNTHETIC DEMO</span>
              )}
            </div>

            <div className="space-y-2.5">
              {activeChannelCounts.map((item) => {
                const pct =
                  records.length === 0 && !isShowingSyntheticPreview
                    ? 0
                    : Math.round((item.count / maxChannelCount) * 100);
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 truncate">{item.label}</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Activity Timeline & High-Risk Indicators */}
          <div className="lg:col-span-4 cyber-glass-subtle rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">
                Investigation Activity Timeline
              </h3>
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
            </div>

            {records.length === 0 ? (
              <div className="py-4 text-xs text-slate-400 space-y-2">
                <p>No investigation events recorded yet.</p>
                <p className="text-slate-500">
                  Run a synthetic demo scenario below or submit your own multi-evidence case to populate live activity.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {records.slice(0, 6).map((rec) => (
                  <li key={rec.id} className="text-xs border-b border-slate-800/80 pb-2 last:border-0">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenCase(rec.id)}
                        className="font-mono font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
                      >
                        {rec.caseCode}
                      </button>
                      <RiskIndicator
                        level={rec.analysis.riskIntelligence.severity}
                        score={rec.analysis.riskIntelligence.riskScore}
                      />
                    </div>
                    <p className="text-slate-200 truncate mt-0.5">{rec.caseTitle}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {new Date(rec.createdAt).toLocaleString()} · {rec.evidence.length} artifacts
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* High-Risk Spotlight & Quick Synthetic Demo Launcher */}
        {metrics.highRiskCases.length > 0 ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/25 p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-rose-300">
                  HIGH-RISK CASE INDICATOR ({metrics.highRiskCases.length} ACTIVE)
                </p>
                <p className="text-sm font-medium text-slate-100 mt-0.5">
                  Latest Priority Case: {metrics.highRiskCases[0].caseCode} — {metrics.highRiskCases[0].caseTitle} (Index {metrics.highRiskCases[0].analysis.riskIntelligence.riskScore}/100)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenCase(metrics.highRiskCases[0].id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Inspect Priority Dossier</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-lg border border-cyan-500/20 bg-slate-950/50 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold text-cyan-300">
                QUICK LAUNCH SYNTHETIC DEMO INVESTIGATIONS
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Load a realistic multi-evidence demo scenario directly into the investigation builder to evaluate all 7 Gemini specialist prompts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onLoadDemoScenario(sc)}
                  className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0"
                >
                  {sc.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recent Investigations Table */}
      {records.length === 0 ? (
        <div className="cyber-glass rounded-xl p-10 text-center">
          <FolderOpen className="w-10 h-10 text-cyan-400/60 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-100">
            No saved investigations yet
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">
            Start a new investigation to collect SMS, WhatsApp, URLs, emails, call transcripts, payment demands, or screenshots and generate a full dossier.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Investigation</span>
          </button>
        </div>
      ) : (
        <div className="cyber-glass rounded-xl overflow-hidden">
          <div className="border-b border-cyan-500/20 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Recent Investigations Archive
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search case ID, title, typology..."
                  className="w-full rounded-md border border-slate-700 bg-slate-950/70 pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-950/80 border border-slate-800 p-1">
                {(['ALL', 'Critical', 'High', 'Medium', 'Low'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverityFilter(lvl)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      severityFilter === lvl
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lvl === 'ALL' ? 'All' : lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Case ID</th>
                  <th className="py-3 px-4 font-semibold">Investigation Title & Typology</th>
                  <th className="py-3 px-4 font-semibold">Threat Index</th>
                  <th className="py-3 px-4 font-semibold text-right">Artifacts</th>
                  <th className="py-3 px-4 font-semibold text-right">Entities</th>
                  <th className="py-3 px-4 font-semibold text-right">Created</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-cyan-500/5 transition-colors cursor-pointer"
                    onClick={() => onOpenCase(rec.id)}
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-cyan-300 whitespace-nowrap">
                      {rec.caseCode}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <p className="font-medium text-slate-100 truncate">{rec.caseTitle}</p>
                      <p className="text-slate-400 truncate mt-0.5">
                        {rec.analysis.primaryFraudTypology}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <RiskIndicator
                        level={rec.analysis.riskIntelligence.severity}
                        score={rec.analysis.riskIntelligence.riskScore}
                      />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {rec.evidence.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {rec.correlationGraph.summary.totalEntities}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {new Date(rec.createdAt).toLocaleDateString()}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onDeleteCase(rec.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                        aria-label={`Delete ${rec.caseTitle}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
