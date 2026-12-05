import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ModuleRiskLevel } from '../../shared/investigationSchema';

interface RiskIndicatorProps {
  level: ModuleRiskLevel | 'low' | 'medium' | 'high' | 'critical';
  score?: number;
}

export function RiskIndicator({ level, score }: RiskIndicatorProps) {
  const normalized = level.toLowerCase();

  if (normalized === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 whitespace-nowrap shrink-0">
        <AlertOctagon className="w-3.5 h-3.5 text-rose-400 shrink-0" />
        <span>Critical{typeof score === 'number' ? ` · ${score}/100` : ''}</span>
      </span>
    );
  }

  if (normalized === 'high') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
        <span>High{typeof score === 'number' ? ` · ${score}/100` : ''}</span>
      </span>
    );
  }

  if (normalized === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
        <Info className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span>Medium{typeof score === 'number' ? ` · ${score}/100` : ''}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span>Low{typeof score === 'number' ? ` · ${score}/100` : ''}</span>
    </span>
  );
}
