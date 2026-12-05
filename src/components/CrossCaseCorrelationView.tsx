import { useMemo, useState } from 'react';
import { Link2, Search } from 'lucide-react';
import type {
  CorrelationNodeType,
  InvestigationRecord,
} from '../../shared/investigationSchema';
import { buildCrossCaseEntityIndex } from '../utils/crossCaseCorrelation';

interface CrossCaseCorrelationViewProps {
  records: InvestigationRecord[];
  onOpenCase: (caseId: string) => void;
  onStartNew: () => void;
}

export function CrossCaseCorrelationView({
  records,
  onOpenCase,
  onStartNew,
}: CrossCaseCorrelationViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CorrelationNodeType>('all');
  const [onlyShared, setOnlyShared] = useState(false);

  const entities = useMemo(() => buildCrossCaseEntityIndex(records), [records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entities.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (onlyShared && item.cases.length < 2) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.cases.some(
          (c) =>
            c.caseTitle.toLowerCase().includes(q) ||
            c.caseCode.toLowerCase().includes(q)
        )
      );
    });
  }, [entities, query, typeFilter, onlyShared]);

  const sharedCount = useMemo(
    () => entities.filter((e) => e.cases.length > 1).length,
    [entities]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-cyan-500/20 pb-5">
        <div>
          <p className="text-xs font-mono font-medium text-cyan-400">
            GLOBAL THREAT INDICATOR DIRECTORY
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            Cross-Case Entity Correlation
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Relationship directory linking phone numbers, URLs, domains, claimed organizations, payment handles, and email addresses across saved investigations.
          </p>
        </div>
        <div className="text-xs text-slate-400 tabular-nums shrink-0 font-mono">
          <span className="font-semibold text-slate-100">{entities.length}</span> indicators ·{' '}
          <span className="font-semibold text-cyan-300">{sharedCount}</span> multi-case links
        </div>
      </div>

      {records.length === 0 ? (
        <div className="cyber-glass rounded-xl p-12 text-center">
          <Link2 className="w-9 h-9 text-cyan-400/60 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-100">
            No correlated entities yet
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">
            Complete one or more investigations to populate the cross-case relationship directory.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            Start New Investigation
          </button>
        </div>
      ) : (
        <div className="cyber-glass rounded-xl overflow-hidden">
          <div className="border-b border-cyan-500/20 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter indicator, domain, phone, payment handle..."
                  className="w-full rounded-md border border-slate-700 bg-slate-950/75 pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyShared}
                  onChange={(e) => setOnlyShared(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-cyan-400"
                />
                <span>Multi-case matches only</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-950/80 border border-slate-800 p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'phone', label: 'Phones' },
                  { id: 'email', label: 'Emails' },
                  { id: 'url', label: 'URLs' },
                  { id: 'domain', label: 'Domains' },
                  { id: 'organization', label: 'Organizations' },
                  { id: 'payment', label: 'Payments' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === tab.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Indicator / Entity</th>
                  <th className="py-3 px-4 font-semibold text-right">Cases Linked</th>
                  <th className="py-3 px-4 font-semibold text-right">Mentions</th>
                  <th className="py-3 px-4 font-semibold">Investigations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((item) => (
                  <tr key={item.key} className="hover:bg-cyan-500/5">
                    <td className="py-3 px-4 font-mono text-cyan-300 uppercase">
                      {item.type}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-100 break-all max-w-xs">
                      {item.label}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-100">
                      {item.cases.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                      {item.totalMentions}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-2">
                        {item.cases.map((c) => (
                          <button
                            key={c.caseId}
                            type="button"
                            onClick={() => onOpenCase(c.caseId)}
                            className="text-xs font-medium text-cyan-300 hover:text-cyan-200 hover:underline font-mono"
                          >
                            {c.caseCode} ({c.riskScore}/100)
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No indicators match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
