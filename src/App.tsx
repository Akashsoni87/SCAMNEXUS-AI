import { useEffect, useState } from 'react';
import {
  FileSearch,
  GitBranch,
  LayoutDashboard,
  Menu,
  Network,
  Plus,
  Shield,
  X,
} from 'lucide-react';
import type { InvestigationRecord } from '../shared/investigationSchema';
import type { SampleScenario } from './data/sampleInvestigations';
import { loadInvestigations, saveInvestigations } from './utils/storage';
import { CyberBackground } from './components/CyberBackground';
import { CaseArchiveView } from './components/CaseArchiveView';
import { NewInvestigationView } from './components/NewInvestigationView';
import { InvestigationReportView } from './components/InvestigationReportView';
import { CrossCaseCorrelationView } from './components/CrossCaseCorrelationView';
import { AttackReconstructionView } from './components/AttackReconstructionView';

type WorkspaceRoute = 'archive' | 'new' | 'report' | 'reconstruction' | 'correlation';

export default function App() {
  const [records, setRecords] = useState<InvestigationRecord[]>(() =>
    loadInvestigations()
  );
  const [route, setRoute] = useState<WorkspaceRoute>('archive');
  const [activeCaseId, setActiveCaseId] = useState<string | null>(() => {
    const initial = loadInvestigations();
    return initial[0]?.id ?? null;
  });
  const [pendingScenario, setPendingScenario] = useState<SampleScenario | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    saveInvestigations(records);
  }, [records]);

  const activeRecord =
    records.find((r) => r.id === activeCaseId) ?? records[0] ?? null;

  const handleInvestigationComplete = (newRecord: InvestigationRecord) => {
    setRecords((prev) => [newRecord, ...prev]);
    setActiveCaseId(newRecord.id);
    setRoute('report');
    setMobileMenuOpen(false);
  };

  const handleOpenCase = (id: string) => {
    setActiveCaseId(id);
    setRoute('report');
    setMobileMenuOpen(false);
  };

  const handleDeleteCase = (id: string) => {
    setRecords((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (activeCaseId === id) {
        setActiveCaseId(next[0]?.id ?? null);
        if (next.length === 0 && (route === 'report' || route === 'reconstruction')) {
          setRoute('archive');
        }
      }
      return next;
    });
  };

  const handleLoadDemoScenario = (scenario: SampleScenario) => {
    setPendingScenario(scenario);
    setRoute('new');
    setMobileMenuOpen(false);
  };

  const navItems: {
    id: WorkspaceRoute;
    label: string;
    icon: typeof LayoutDashboard;
    disabled?: boolean;
  }[] = [
    { id: 'archive', label: 'Command Center', icon: LayoutDashboard },
    { id: 'new', label: 'New Investigation', icon: Plus },
    {
      id: 'report',
      label: 'Active Dossier',
      icon: FileSearch,
      disabled: !activeRecord,
    },
    {
      id: 'reconstruction',
      label: 'Attack Reconstruction',
      icon: GitBranch,
    },
    { id: 'correlation', label: 'Entity Correlation', icon: Network },
  ];

  const breadcrumbLabel =
    route === 'archive'
      ? 'SCAMNEXUS AI / Command Center'
      : route === 'new'
      ? 'SCAMNEXUS AI / New Investigation'
      : route === 'reconstruction'
      ? activeRecord
        ? `SCAMNEXUS AI / Attack Reconstruction / ${activeRecord.caseCode}`
        : 'SCAMNEXUS AI / Attack Reconstruction'
      : route === 'correlation'
      ? 'SCAMNEXUS AI / Entity Correlation'
      : activeRecord
      ? `SCAMNEXUS AI / Dossiers / ${activeRecord.caseCode}`
      : 'SCAMNEXUS AI / Active Dossier';

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex relative overflow-x-hidden">
      <CyberBackground />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 border-r border-cyan-500/20 bg-slate-950/75 backdrop-blur-xl">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-cyan-500/20">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shrink-0 shadow-[0_0_16px_-3px_rgba(34,211,238,0.45)]">
            <Shield className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap">
            SCAMNEXUS AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => setRoute(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/35 shadow-[0_0_18px_-6px_rgba(34,211,238,0.35)]'
                    : item.disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : 'text-slate-300 hover:bg-slate-900/70 hover:text-cyan-200 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'archive' && records.length > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    {records.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-cyan-500/20 p-4 text-xs text-slate-400 space-y-1.5">
          <p className="font-semibold text-cyan-300">Orchestration Scope</p>
          <p className="leading-relaxed">
            7 specialist Gemini prompts (`gemini-4-hydrogen`), deterministic threat scoring, and static artifact correlation.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-full bg-slate-950/95 border-r border-cyan-500/25 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-cyan-500/20">
              <span className="font-display text-base font-bold tracking-tight text-slate-50">
                SCAMNEXUS AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-slate-400 hover:bg-slate-800"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => {
                      setRoute(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/35'
                        : item.disabled
                        ? 'text-slate-600 cursor-not-allowed'
                        : 'text-slate-300 hover:bg-slate-900 hover:text-cyan-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 relative z-10">
        <header className="h-16 border-b border-cyan-500/20 bg-slate-950/65 backdrop-blur-xl px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-300 hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-mono font-medium text-slate-300 truncate">
              {breadcrumbLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRoute('new')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 shadow-[0_0_18px_-4px_rgba(34,211,238,0.5)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Investigation</span>
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">
          {route === 'archive' && (
            <CaseArchiveView
              records={records}
              onOpenCase={handleOpenCase}
              onDeleteCase={handleDeleteCase}
              onStartNew={() => setRoute('new')}
              onLoadDemoScenario={handleLoadDemoScenario}
              onOpenReconstruction={(id) => {
                if (id) setActiveCaseId(id);
                setRoute('reconstruction');
              }}
              onOpenCorrelation={() => setRoute('correlation')}
            />
          )}

          {route === 'new' && (
            <NewInvestigationView
              onInvestigationComplete={handleInvestigationComplete}
              initialScenario={pendingScenario}
              onScenarioConsumed={() => setPendingScenario(null)}
            />
          )}

          {route === 'report' && activeRecord && (
            <InvestigationReportView
              record={activeRecord}
              onStartNew={() => setRoute('new')}
              onOpenReconstruction={() => setRoute('reconstruction')}
            />
          )}

          {route === 'reconstruction' && (
            <AttackReconstructionView
              records={records}
              activeRecord={activeRecord}
              onSelectCase={(id) => setActiveCaseId(id)}
              onStartNew={() => setRoute('new')}
            />
          )}

          {route === 'correlation' && (
            <CrossCaseCorrelationView
              records={records}
              onOpenCase={handleOpenCase}
              onStartNew={() => setRoute('new')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
