const FLOATING_NODES = [
  { x: 110, y: 140, r: 2.5, delay: '0s', color: '#22d3ee' },
  { x: 310, y: 90, r: 2, delay: '1.2s', color: '#3b82f6' },
  { x: 520, y: 210, r: 3, delay: '2.1s', color: '#22d3ee' },
  { x: 760, y: 120, r: 2.2, delay: '0.8s', color: '#60a5fa' },
  { x: 980, y: 240, r: 2.8, delay: '1.7s', color: '#22d3ee' },
  { x: 1240, y: 150, r: 2.4, delay: '2.9s', color: '#38bdf8' },
  { x: 180, y: 470, r: 2.5, delay: '1.5s', color: '#3b82f6' },
  { x: 430, y: 590, r: 2.2, delay: '0.4s', color: '#22d3ee' },
  { x: 690, y: 440, r: 2.8, delay: '2.4s', color: '#60a5fa' },
  { x: 910, y: 630, r: 2.4, delay: '1.1s', color: '#22d3ee' },
  { x: 1180, y: 520, r: 3, delay: '3.1s', color: '#3b82f6' },
  { x: 1350, y: 740, r: 2.2, delay: '0.6s', color: '#22d3ee' },
];

export function CyberBackground() {
  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* 1. Deep navy & black gradient foundation */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 15% 10%, rgba(14, 116, 144, 0.22) 0%, transparent 60%), radial-gradient(ellipse 75% 60% at 88% 85%, rgba(29, 78, 216, 0.24) 0%, transparent 60%), radial-gradient(ellipse 60% 50% at 50% 45%, rgba(6, 182, 212, 0.08) 0%, transparent 70%), linear-gradient(160deg, #020617 0%, #061026 48%, #020510 100%)',
        }}
      />

      {/* 2. Animated digital grid */}
      <div
        className="absolute inset-0 cyber-grid-layer opacity-80"
        style={{
          maskImage:
            'radial-gradient(ellipse 90% 85% at 50% 45%, rgba(0,0,0,0.95) 30%, rgba(0,0,0,0.35) 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 90% 85% at 50% 45%, rgba(0,0,0,0.95) 30%, rgba(0,0,0,0.35) 100%)',
        }}
      />

      {/* 3. SVG Circuit-board traces, network connections, and floating glowing nodes */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id="cyberGlowCyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(34, 211, 238, 0.38)" />
            <stop offset="100%" stopColor="rgba(34, 211, 238, 0)" />
          </radialGradient>
          <radialGradient id="cyberGlowBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(59, 130, 246, 0.32)" />
            <stop offset="100%" stopColor="rgba(59, 130, 246, 0)" />
          </radialGradient>
        </defs>

        {/* Ambient radial node halos */}
        <circle cx="240" cy="180" r="240" fill="url(#cyberGlowCyan)" opacity="0.22" />
        <circle cx="1160" cy="690" r="280" fill="url(#cyberGlowBlue)" opacity="0.24" />

        {/* Circuit-board orthogonal traces (top-left & bottom-right) */}
        <g stroke="rgba(34, 211, 238, 0.14)" strokeWidth="1.2" fill="none">
          <path d="M 0 120 H 140 L 180 160 H 340 L 380 120 H 540" />
          <path d="M 0 165 H 95 L 135 205 H 270" />
          <path d="M 1440 720 H 1260 L 1210 670 H 1030 L 990 710 H 820" />
          <path d="M 1440 770 H 1300 L 1250 820 H 1090" />
          <path d="M 1440 180 H 1290 L 1240 230 H 1110" />
          <path d="M 0 740 H 170 L 220 690 H 390" />
        </g>

        {/* Animated energy trace pulses */}
        <g stroke="rgba(56, 189, 248, 0.28)" strokeWidth="1.5" fill="none" className="cyber-trace-animated">
          <path d="M 0 120 H 140 L 180 160 H 340 L 380 120 H 540" />
          <path d="M 1440 720 H 1260 L 1210 670 H 1030 L 990 710 H 820" />
          <path d="M 110 140 L 310 90 L 520 210 L 760 120 L 980 240 L 1240 150" />
        </g>

        {/* Network mesh connection lines */}
        <g stroke="rgba(59, 130, 246, 0.13)" strokeWidth="1" fill="none">
          <line x1="110" y1="140" x2="180" y2="470" />
          <line x1="310" y1="90" x2="520" y2="210" />
          <line x1="520" y1="210" x2="430" y2="590" />
          <line x1="520" y1="210" x2="690" y2="440" />
          <line x1="760" y1="120" x2="690" y2="440" />
          <line x1="980" y1="240" x2="910" y2="630" />
          <line x1="980" y1="240" x2="1180" y2="520" />
          <line x1="1240" y1="150" x2="1180" y2="520" />
          <line x1="180" y1="470" x2="430" y2="590" />
          <line x1="430" y1="590" x2="690" y2="440" />
          <line x1="690" y1="440" x2="910" y2="630" />
          <line x1="910" y1="630" x2="1350" y2="740" />
          <line x1="1180" y1="520" x2="1350" y2="740" />
        </g>

        {/* Circuit junction pads */}
        <g fill="rgba(34, 211, 238, 0.25)">
          <circle cx="140" cy="120" r="3" />
          <circle cx="340" cy="160" r="3" />
          <circle cx="540" cy="120" r="3" />
          <circle cx="1260" cy="720" r="3" />
          <circle cx="1030" cy="670" r="3" />
          <circle cx="820" cy="710" r="3" />
        </g>

        {/* Floating glowing nodes */}
        {FLOATING_NODES.map((node, idx) => (
          <g key={idx}>
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r * 5.5}
              fill={node.color}
              opacity="0.08"
            />
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill={node.color}
              className="cyber-particle"
              style={{
                animationDelay: node.delay,
                transformOrigin: `${node.x}px ${node.y}px`,
              }}
            />
          </g>
        ))}
      </svg>

      {/* 4. Subtle scanning light effect */}
      <div className="absolute inset-x-0 h-44 cyber-scan-beam" />
    </div>
  );
}
