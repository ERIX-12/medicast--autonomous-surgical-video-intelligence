import { useState, useEffect, useRef } from 'react';
import { Activity } from 'lucide-react';

export interface OrganTarget {
  id: string;
  name: string;
  system: string;
  status: 'OPTIMAL' | 'MONITORING' | 'TARGET';
  xPct: number; // 0..100 percentage inside body silhouette
  yPct: number;
  color: string;
  glowColor: string;
  details: string;
}

const DEFAULT_ORGANS: OrganTarget[] = [
  {
    id: 'liver',
    name: 'Liver & Gallbladder',
    system: 'Hepato-Biliary',
    status: 'TARGET',
    xPct: 44,
    yPct: 46,
    color: '#ec4899', // Neon Magenta matching image
    glowColor: 'rgba(236, 72, 153, 0.6)',
    details: 'Primary Surgical Target — Laparoscopic Resection Zone',
  },
  {
    id: 'heart',
    name: 'Cardiovascular System',
    system: 'Thoracic',
    status: 'OPTIMAL',
    xPct: 53,
    yPct: 32,
    color: '#14b8a6',
    glowColor: 'rgba(20, 184, 166, 0.6)',
    details: 'Normal Sinus Rhythm — HR 74 BPM · BP 118/76',
  },
  {
    id: 'lungs',
    name: 'Pulmonary System',
    system: 'Respiratory',
    status: 'OPTIMAL',
    xPct: 50,
    yPct: 26,
    color: '#06b6d4',
    glowColor: 'rgba(6, 182, 212, 0.6)',
    details: 'Ventilation Steady — SpO2 99% · Tidal Vol 480mL',
  },
  {
    id: 'stomach',
    name: 'Gastrointestinal',
    system: 'Digestive',
    status: 'MONITORING',
    xPct: 54,
    yPct: 42,
    color: '#f59e0b',
    glowColor: 'rgba(245, 158, 11, 0.6)',
    details: 'Duodenal Safety Boundary Clear — No Retraction Strain',
  },
  {
    id: 'vascular',
    name: 'Cystic Artery & Duct',
    system: 'Vascular Node',
    status: 'TARGET',
    xPct: 46,
    yPct: 48,
    color: '#ef4444',
    glowColor: 'rgba(239, 68, 68, 0.6)',
    details: 'Critical Structure Identified (CVS) — Hemoclip Target',
  },
];

export default function AnatomicalBody3D({
  activeProcedureName = 'Laparoscopic Cholecystectomy',
}: {
  activeProcedureName?: string;
}) {
  const [selectedOrgan, setSelectedOrgan] = useState<OrganTarget>(DEFAULT_ORGANS[0]);
  const [rotationAngle, setRotationAngle] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Rotate hologram continuously
  useEffect(() => {
    const timer = setInterval(() => {
      setRotationAngle((prev) => (prev + 0.5) % 360);
    }, 50);
    return () => clearInterval(timer);
  }, []);

  // Canvas render for glowing holographic body grid & spine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = canvas.parentElement?.clientWidth || 320);
    const h = (canvas.height = canvas.parentElement?.clientHeight || 480);

    ctx.clearRect(0, 0, w, h);

    // Draw central vertical laser alignment beam
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.15)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 10);
    ctx.lineTo(w / 2, h - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw horizontal rib/vertebral height grid lines
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.08)';
    for (let y = 40; y < h - 40; y += 30) {
      ctx.beginPath();
      ctx.moveTo(w / 2 - 80, y);
      ctx.lineTo(w / 2 + 80, y);
      ctx.stroke();
    }
  }, [rotationAngle]);

  return (
    <div className="relative w-full h-full min-h-[460px] hud-panel flex flex-col justify-between p-4 overflow-hidden select-none">
      {/* Corner Brackets */}
      <div className="hud-corner-tl" />
      <div className="hud-corner-tr" />
      <div className="hud-corner-bl" />
      <div className="hud-corner-br" />

      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-teal-500/20 pb-2 z-10">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-pink-500 animate-pulse" />
          <span className="text-xs font-mono font-bold tracking-widest text-teal-300 uppercase">
            3D ANATOMICAL SPATIAL MODEL
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-pink-500/10 text-pink-400 border border-pink-500/30">
          SURGICAL FOCUS: {activeProcedureName}
        </span>
      </div>

      {/* Background Canvas Grid */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-0" />

      {/* Body Hologram Silhouette & Interactive Overlay */}
      <div className="relative flex-1 flex items-center justify-center my-2 z-10">
        {/* Holographic Body SVG Silhouette (Futuristic wireframe human outline) */}
        <div className="relative w-64 h-full max-h-[380px] flex items-center justify-center">
          <svg
            viewBox="0 0 200 400"
            className="w-full h-full text-teal-400/20 drop-shadow-[0_0_15px_rgba(20,184,166,0.3)] transition-transform duration-500"
            style={{
              transform: `rotateY(${Math.sin((rotationAngle * Math.PI) / 180) * 8}deg)`,
            }}
          >
            {/* Outer Head & Neck Outline */}
            <path
              d="M100,15 C115,15 125,28 125,48 C125,62 115,70 100,72 C85,70 75,62 75,48 C75,28 85,15 100,15 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="3 1"
            />
            {/* Shoulders & Torso Outline */}
            <path
              d="M100,72 L100,85 M75,85 L40,98 L25,180 L40,185 L52,120 L60,115 L60,200 L70,230 L72,360 L85,385 L95,385 L92,240 L100,235 L108,240 L105,385 L115,385 L128,360 L130,230 L140,200 L140,115 L148,120 L160,185 L175,180 L160,98 L125,85 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            {/* Rib Cage Wireframe Lines */}
            <path
              d="M70,115 C85,110 115,110 130,115 M68,130 C85,123 115,123 132,130 M66,145 C85,138 115,138 134,145 M68,160 C85,155 115,155 132,160 M72,175 C85,172 115,172 128,175"
              fill="none"
              stroke="rgba(20, 184, 166, 0.4)"
              strokeWidth="1"
            />
            {/* Spine Column */}
            <line x1="100" y1="72" x2="100" y2="230" stroke="rgba(236, 72, 153, 0.4)" strokeWidth="2" strokeDasharray="4 2" />
            
            {/* Highlighted Glowing Liver / Biliary Target Polygon (Matching image magenta organ highlight) */}
            <path
              d="M82,165 C95,158 118,162 122,178 C124,192 108,202 86,196 C78,190 76,175 82,165 Z"
              fill="rgba(236, 72, 153, 0.35)"
              stroke="#ec4899"
              strokeWidth="2"
              className="animate-pulse"
            />

            {/* Heart Glowing Cyan Node */}
            <circle cx="106" cy="132" r="10" fill="rgba(20, 184, 166, 0.3)" stroke="#14b8a6" strokeWidth="1.5" />
            
            {/* Pulmonary Lung Silhouettes */}
            <ellipse cx="80" cy="130" rx="14" ry="22" fill="none" stroke="rgba(6, 182, 212, 0.5)" strokeWidth="1" />
            <ellipse cx="120" cy="130" rx="14" ry="22" fill="none" stroke="rgba(6, 182, 212, 0.5)" strokeWidth="1" />
          </svg>

          {/* Interactive Organ Hotspot Targets */}
          {DEFAULT_ORGANS.map((organ) => {
            const isSelected = selectedOrgan.id === organ.id;
            return (
              <button
                key={organ.id}
                onClick={() => setSelectedOrgan(organ)}
                style={{ top: `${organ.yPct}%`, left: `${organ.xPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer transition-all duration-300 z-20`}
              >
                {/* Target Pulsing Circle */}
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                    isSelected ? 'scale-125 ring-4' : 'hover:scale-110'
                  }`}
                  style={{
                    backgroundColor: organ.color,
                    boxShadow: `0 0 15px ${organ.glowColor}`,
                  }}
                >
                  <div className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                </div>

                {/* Tactical Target Connector Lines & Text */}
                <div className={`absolute left-6 top-1/2 -translate-y-1/2 whitespace-nowrap pointer-events-none transition-opacity ${isSelected ? 'opacity-100' : 'opacity-75 group-hover:opacity-100'}`}>
                  <div className="flex items-center gap-1.5 bg-slate-950/90 border border-teal-500/40 px-2 py-0.5 rounded shadow-lg backdrop-blur">
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: organ.color }} />
                    <span className="text-[10px] font-mono font-bold text-teal-200 tracking-wider">
                      {organ.name}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Selected Organ Telemetry Callout Box */}
      <div className="hud-panel-magenta rounded p-3 z-10">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: selectedOrgan.color }} />
            <span className="text-xs font-mono font-bold text-pink-300 uppercase tracking-wider">
              {selectedOrgan.name}
            </span>
          </div>
          <span
            className="text-[9px] font-mono font-bold px-2 py-0.5 rounded border"
            style={{
              borderColor: selectedOrgan.color,
              color: selectedOrgan.color,
              backgroundColor: `${selectedOrgan.color}15`,
            }}
          >
            {selectedOrgan.status}
          </span>
        </div>
        <p className="text-[11px] font-mono text-slate-300 leading-tight">
          {selectedOrgan.details}
        </p>
      </div>
    </div>
  );
}
