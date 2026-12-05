import { useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  Building2,
  Globe,
  Link2,
  Mail,
  MessageSquare,
  Phone,
  RotateCcw,
  Wallet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CorrelationGraph,
  CorrelationNode,
  CorrelationNodeType,
  EvidenceItem,
  RelationshipLabel,
} from '../../shared/investigationSchema';

interface CorrelationGraphViewProps {
  graph: CorrelationGraph;
  evidence: EvidenceItem[];
}

const NODE_TYPE_META: Record<
  CorrelationNodeType,
  { label: string; color: string; stroke: string; fill: string; column: number }
> = {
  message: {
    label: 'Evidence / Messages',
    color: '#e2e8f0',
    stroke: '#94a3b8',
    fill: '#0f172a',
    column: 0,
  },
  phone: {
    label: 'Phone Numbers',
    color: '#67e8f9',
    stroke: '#22d3ee',
    fill: '#082f49',
    column: 1,
  },
  email: {
    label: 'Email Addresses',
    color: '#5eead4',
    stroke: '#14b8a6',
    fill: '#042f2e',
    column: 1,
  },
  url: {
    label: 'URLs',
    color: '#fcd34d',
    stroke: '#f59e0b',
    fill: '#451a03',
    column: 2,
  },
  domain: {
    label: 'Domains',
    color: '#fdba74',
    stroke: '#f97316',
    fill: '#431407',
    column: 2,
  },
  organization: {
    label: 'Claimed Organizations',
    color: '#c4b5fd',
    stroke: '#8b5cf6',
    fill: '#2e1065',
    column: 3,
  },
  payment: {
    label: 'Payment Details',
    color: '#fda4af',
    stroke: '#f43f5e',
    fill: '#4c0519',
    column: 3,
  },
};

function getEdgeStyle(relType: RelationshipLabel | undefined) {
  if (relType === 'Independently verified') {
    return { stroke: '#34d399', dash: undefined, labelColor: 'text-emerald-300' };
  }
  if (relType === 'AI-inferred') {
    return { stroke: '#c084fc', dash: '6 4', labelColor: 'text-purple-300' };
  }
  return { stroke: '#22d3ee', dash: undefined, labelColor: 'text-cyan-300' };
}

function getTypeIcon(type: CorrelationNodeType) {
  switch (type) {
    case 'phone':
      return Phone;
    case 'email':
      return Mail;
    case 'url':
    case 'domain':
      return Globe;
    case 'organization':
      return Building2;
    case 'payment':
      return Wallet;
    case 'message':
    default:
      return MessageSquare;
  }
}

interface PositionedNode extends CorrelationNode {
  x: number;
  y: number;
}

export function CorrelationGraphView({ graph, evidence }: CorrelationGraphViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    graph.nodes[0]?.id ?? null
  );
  const [typeFilter, setTypeFilter] = useState<'all' | CorrelationNodeType>('all');
  const [relFilter, setRelFilter] = useState<'all' | RelationshipLabel>('all');

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const filteredNodes = useMemo(() => {
    if (typeFilter === 'all') return graph.nodes;
    return graph.nodes.filter((n) => n.type === typeFilter);
  }, [graph.nodes, typeFilter]);

  const layout = useMemo(() => {
    const colX = [125, 385, 655, 925];
    const colBuckets: CorrelationNode[][] = [[], [], [], []];

    for (const node of filteredNodes) {
      const colIdx = NODE_TYPE_META[node.type]?.column ?? 0;
      colBuckets[colIdx].push(node);
    }

    const maxRows = Math.max(1, ...colBuckets.map((b) => b.length));
    const rowHeight = 86;
    const svgHeight = Math.max(380, maxRows * rowHeight + 90);
    const svgWidth = 1080;

    const positioned: PositionedNode[] = [];
    const posMap = new Map<string, PositionedNode>();

    colBuckets.forEach((bucket, colIdx) => {
      const totalHeight = bucket.length * rowHeight;
      const startY = (svgHeight - totalHeight) / 2 + rowHeight / 2 + 12;
      bucket.forEach((node, idx) => {
        const pn: PositionedNode = {
          ...node,
          x: colX[colIdx],
          y: startY + idx * rowHeight,
        };
        positioned.push(pn);
        posMap.set(node.id, pn);
      });
    });

    const visibleEdges = graph.edges.filter((e) => {
      if (!posMap.has(e.source) || !posMap.has(e.target)) return false;
      if (relFilter !== 'all' && (e.relationshipType ?? 'Observed') !== relFilter) return false;
      return true;
    });

    return { positioned, posMap, visibleEdges, svgHeight, svgWidth };
  }, [filteredNodes, graph.edges, relFilter]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  );

  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return graph.edges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id
    );
  }, [graph.edges, selectedNode]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode.id);
    for (const e of connectedEdges) {
      set.add(e.source);
      set.add(e.target);
    }
    return set;
  }, [connectedEdges, selectedNode]);

  const nodeLabelById = useMemo(() => {
    const map = new Map<string, CorrelationNode>();
    for (const n of graph.nodes) map.set(n.id, n);
    return map;
  }, [graph.nodes]);

  const evidenceById = useMemo(() => {
    const map = new Map<string, EvidenceItem>();
    for (const ev of evidence) map.set(ev.id, ev);
    return map;
  }, [evidence]);

  const observedCount =
    graph.summary.observedLinksCount ??
    graph.edges.filter((e) => (e.relationshipType ?? 'Observed') === 'Observed').length;
  const inferredCount =
    graph.summary.inferredLinksCount ??
    graph.edges.filter((e) => e.relationshipType === 'AI-inferred').length;
  const verifiedCount =
    graph.summary.verifiedLinksCount ??
    graph.edges.filter((e) => e.relationshipType === 'Independently verified').length;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-graph-node="true"]')) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.min(2.4, Math.max(0.55, Number((z + delta).toFixed(2)))));
  };

  const filterButtons: { id: 'all' | CorrelationNodeType; label: string }[] = [
    { id: 'all', label: `All (${graph.nodes.length})` },
    { id: 'message', label: 'Messages' },
    { id: 'phone', label: 'Phones' },
    { id: 'email', label: 'Emails' },
    { id: 'url', label: 'URLs' },
    { id: 'domain', label: 'Domains' },
    { id: 'organization', label: 'Organizations' },
    { id: 'payment', label: 'Payments' },
  ];

  return (
    <div className="space-y-5">
      {/* Summary & Legend */}
      <div className="cyber-glass rounded-xl p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 tabular-nums">
          <span>
            <strong className="font-semibold text-slate-50">{graph.summary.totalEntities}</strong>{' '}
            nodes
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-cyan-300">{observedCount}</strong> Observed
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-purple-300">{inferredCount}</strong> AI-inferred
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-emerald-300">{verifiedCount}</strong> Independently verified
          </span>
        </div>

        {/* Relationship Type Legend & Filter */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: 'all', label: 'All Links' },
              { id: 'Observed', label: 'Observed (Solid Cyan)' },
              { id: 'AI-inferred', label: 'AI-inferred (Dashed Purple)' },
              { id: 'Independently verified', label: 'Independently verified (Green)' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRelFilter(r.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                relFilter === r.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'bg-slate-950/60 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Node Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-950/80 border border-slate-800 p-1">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setTypeFilter(btn.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === btn.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/80 border border-slate-800 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-cyan-300"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 text-xs font-mono tabular-nums text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-cyan-300"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-cyan-300"
            aria-label="Reset zoom and pan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Graph Canvas + Node Inspector */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8 cyber-glass rounded-xl overflow-hidden flex flex-col">
          <div className="border-b border-cyan-500/20 bg-slate-950/60 px-4 py-2.5 grid grid-cols-4 text-[11px] font-semibold text-cyan-300/80">
            <span>Evidence Artifacts</span>
            <span>Contacts (Phone / Email)</span>
            <span>Infrastructure (URL / Domain)</span>
            <span>Targets & Payment Rails</span>
          </div>

          {layout.positioned.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No entities match the selected filter.
            </div>
          ) : (
            <div
              className={`relative overflow-hidden select-none ${
                isPanning ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{ minHeight: '380px' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onWheel={handleWheel}
            >
              <div className="absolute bottom-2.5 right-3 z-10 text-[10px] font-mono text-slate-500 pointer-events-none">
                Drag background to pan · Scroll to zoom · Click any node to inspect
              </div>

              <svg
                viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
                className="w-full h-auto block bg-slate-950/40"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: isPanning ? 'none' : 'transform 120ms ease-out',
                }}
                role="img"
                aria-label="Interactive threat correlation network graph"
              >
                {/* Column dividers */}
                {[255, 520, 790].map((xLine) => (
                  <line
                    key={xLine}
                    x1={xLine}
                    y1={12}
                    x2={xLine}
                    y2={layout.svgHeight - 12}
                    stroke="rgba(34, 211, 238, 0.08)"
                    strokeWidth={1}
                  />
                ))}

                {/* Edges */}
                {layout.visibleEdges.map((edge) => {
                  const src = layout.posMap.get(edge.source);
                  const tgt = layout.posMap.get(edge.target);
                  if (!src || !tgt) return null;

                  const isHighlighted =
                    selectedNode &&
                    (edge.source === selectedNode.id || edge.target === selectedNode.id);
                  const dimmed = Boolean(selectedNode && !isHighlighted);
                  const style = getEdgeStyle(edge.relationshipType);

                  const dx = (tgt.x - src.x) * 0.5;
                  const pathD =
                    Math.abs(src.x - tgt.x) < 10
                      ? `M ${src.x} ${src.y} C ${src.x + 70} ${src.y}, ${tgt.x + 70} ${tgt.y}, ${tgt.x} ${tgt.y}`
                      : `M ${src.x} ${src.y} C ${src.x + dx} ${src.y}, ${tgt.x - dx} ${tgt.y}, ${tgt.x} ${tgt.y}`;

                  return (
                    <path
                      key={edge.id}
                      d={pathD}
                      fill="none"
                      stroke={style.stroke}
                      strokeDasharray={style.dash}
                      strokeWidth={isHighlighted ? 2.4 : 1.35}
                      strokeOpacity={dimmed ? 0.16 : isHighlighted ? 0.98 : 0.65}
                    />
                  );
                })}

                {/* Nodes */}
                {layout.positioned.map((node) => {
                  const meta = NODE_TYPE_META[node.type];
                  const isSelected = selectedNode?.id === node.id;
                  const isConnected = connectedNodeIds.has(node.id);
                  const dimmed = Boolean(selectedNode && !isConnected);
                  const shortLabel =
                    node.label.length > 25 ? `${node.label.slice(0, 23)}…` : node.label;
                  const boxW = 208;
                  const boxH = 56;

                  return (
                    <g
                      key={node.id}
                      data-graph-node="true"
                      transform={`translate(${node.x - boxW / 2}, ${node.y - boxH / 2})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                      }}
                      className="cursor-pointer"
                      style={{ opacity: dimmed ? 0.28 : 1 }}
                    >
                      <rect
                        width={boxW}
                        height={boxH}
                        rx={8}
                        fill={isSelected ? meta.fill : '#091124'}
                        stroke={
                          isSelected
                            ? meta.stroke
                            : node.riskFlagged
                            ? 'rgba(244, 63, 94, 0.55)'
                            : 'rgba(148, 163, 184, 0.25)'
                        }
                        strokeWidth={isSelected ? 2.2 : 1.1}
                      />
                      <text
                        x={12}
                        y={20}
                        fontSize={10}
                        fontWeight={600}
                        fill={meta.color}
                      >
                        {node.type.toUpperCase()}
                        {node.evidenceIds.length > 1 ? ` · ${node.evidenceIds.length} LINKS` : ''}
                      </text>
                      <text
                        x={12}
                        y={40}
                        fontSize={12}
                        fontWeight={500}
                        fill="#f8fafc"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Selected Node & Relationship Explanation Inspector */}
        <div className="xl:col-span-4 cyber-glass rounded-xl p-5 space-y-4">
          {selectedNode ? (
            <>
              <div className="flex items-start gap-3 border-b border-slate-800 pb-4">
                {(() => {
                  const Icon = getTypeIcon(selectedNode.type);
                  return (
                    <div className="rounded-md bg-cyan-500/15 border border-cyan-400/30 p-2 text-cyan-300 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                  );
                })()}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-400">
                    {NODE_TYPE_META[selectedNode.type].label}
                    {selectedNode.sublabel ? ` · ${selectedNode.sublabel}` : ''}
                  </p>
                  <p className="text-sm font-semibold font-mono text-slate-50 break-all mt-0.5">
                    {selectedNode.label}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-200 mb-2">
                  Connected Relationships & Explanations ({connectedEdges.length})
                </h4>
                {connectedEdges.length === 0 ? (
                  <p className="text-xs text-slate-400">No direct edges on this node.</p>
                ) : (
                  <ul className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {connectedEdges.map((edge) => {
                      const isOutgoing = edge.source === selectedNode.id;
                      const otherId = isOutgoing ? edge.target : edge.source;
                      const otherNode = nodeLabelById.get(otherId);
                      const edgeStyle = getEdgeStyle(edge.relationshipType);
                      return (
                        <li
                          key={edge.id}
                          className="cyber-glass-subtle rounded-md px-3 py-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-cyan-300">
                              {edge.relation}
                            </span>
                            <span className={`text-[11px] font-semibold ${edgeStyle.labelColor}`}>
                              {edge.relationshipType ?? 'Observed'}
                            </span>
                          </div>
                          {otherNode && (
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(otherNode.id)}
                              className="text-left font-medium font-mono text-slate-100 hover:text-cyan-300 break-all"
                            >
                              {otherNode.label}
                            </button>
                          )}
                          {edge.explanation && (
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {edge.explanation}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-200 mb-2">
                  Supporting Evidence Artifacts ({selectedNode.evidenceIds.length})
                </h4>
                <ul className="space-y-1.5">
                  {selectedNode.evidenceIds.map((evId) => {
                    const ev = evidenceById.get(evId);
                    return (
                      <li
                        key={evId}
                        className="text-xs text-slate-300 flex items-center gap-2"
                      >
                        <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="truncate">
                          <span className="font-mono text-cyan-300">{evId}</span> · {ev ? ev.label : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-400">
              Click any node in the Threat Graph to inspect its connected relationships and explanations.
            </p>
          )}
        </div>
      </div>

      {/* Relationship Explanation Matrix */}
      <div className="cyber-glass rounded-xl overflow-hidden">
        <div className="border-b border-cyan-500/20 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-100">
            Entity Relationship Ledger & Explanations
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold">Relation</th>
                <th className="py-2.5 px-4 font-semibold">Target</th>
                <th className="py-2.5 px-4 font-semibold">Classification</th>
                <th className="py-2.5 px-4 font-semibold">Why This Connection Exists</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {layout.visibleEdges.map((edge) => {
                const src = nodeLabelById.get(edge.source);
                const tgt = nodeLabelById.get(edge.target);
                const edgeStyle = getEdgeStyle(edge.relationshipType);
                return (
                  <tr key={edge.id} className="hover:bg-cyan-500/5">
                    <td className="py-2.5 px-4 font-mono text-slate-100">
                      {src?.label ?? edge.source}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-medium text-cyan-300 whitespace-nowrap">
                      {edge.relation}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-100">
                      {tgt?.label ?? edge.target}
                    </td>
                    <td className={`py-2.5 px-4 font-semibold whitespace-nowrap ${edgeStyle.labelColor}`}>
                      {edge.relationshipType ?? 'Observed'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 max-w-md">
                      {edge.explanation || `Supported by evidence: ${edge.evidenceIds.join(', ')}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
