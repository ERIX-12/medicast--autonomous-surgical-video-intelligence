import { useState } from 'react';
import { Layers, Sliders } from 'lucide-react';

interface CtSlice {
  id: string;
  label: string;
  plane: 'AXIAL' | 'CORONAL' | 'SAGITTAL';
  sliceNum: number;
  maxSlices: number;
  region: string;
  notes: string;
}

const DEFAULT_SLICES: CtSlice[] = [
  {
    id: 'ct-axial-1',
    label: 'CT AXIAL — T8-T10',
    plane: 'AXIAL',
    sliceNum: 42,
    maxSlices: 120,
    region: 'Hepato-Biliary / Gallbladder Bed',
    notes: 'Calot Triangle & Cystic Duct Anatomy Visible',
  },
  {
    id: 'ct-coronal-1',
    label: 'CT CORONAL — ANTERIOR',
    plane: 'CORONAL',
    sliceNum: 68,
    maxSlices: 150,
    region: 'Abdominal Wall & Portal Vein',
    notes: 'No Free Intraperitoneal Air or Extravasation',
  },
  {
    id: 'ct-sagittal-1',
    label: 'CT SAGITTAL — MIDLINE',
    plane: 'SAGITTAL',
    sliceNum: 55,
    maxSlices: 100,
    region: 'Bile Duct & Pancreas Head',
    notes: 'Common Bile Duct Diameter: 4.8mm (Normal)',
  },
];

export default function RadiologyCtSlices() {
  const [slices, setSlices] = useState<CtSlice[]>(DEFAULT_SLICES);
  const [activeSliceId, setActiveSliceId] = useState<string>(DEFAULT_SLICES[0].id);
  const [contrastLevel] = useState<number>(75);

  const activeSlice = slices.find((s) => s.id === activeSliceId) || slices[0];

  const handleSliceChange = (id: string, delta: number) => {
    setSlices((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          const next = Math.max(1, Math.min(s.maxSlices, s.sliceNum + delta));
          return { ...s, sliceNum: next };
        }
        return s;
      })
    );
  };

  return (
    <div className="relative w-full hud-panel flex flex-col justify-between p-4 overflow-hidden select-none">
      {/* Corner Brackets */}
      <div className="hud-corner-tl" />
      <div className="hud-corner-tr" />
      <div className="hud-corner-bl" />
      <div className="hud-corner-br" />

      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-teal-500/20 pb-2 mb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-teal-400" />
          <span className="text-xs font-mono font-bold tracking-widest text-teal-300 uppercase">
            INTRAOPERATIVE RADIOLOGY / CT SCANS
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-teal-400/80">
            <Sliders className="w-3 h-3" />
            <span>CONTRAST: {contrastLevel}%</span>
          </div>
          <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/30">
            PACS STREAM: DICOM-3
          </span>
        </div>
      </div>

      {/* CT Slice Images Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1">
        {slices.map((slice) => {
          const isActive = slice.id === activeSliceId;
          return (
            <div
              key={slice.id}
              onClick={() => setActiveSliceId(slice.id)}
              className={`relative bg-black/80 border rounded p-2 transition-all cursor-pointer group ${
                isActive
                  ? 'border-teal-400 shadow-[0_0_15px_rgba(20,184,166,0.3)]'
                  : 'border-teal-500/20 hover:border-teal-500/40'
              }`}
            >
              {/* Slice Label & Control */}
              <div className="flex items-center justify-between text-[10px] font-mono text-teal-300 mb-1.5">
                <span className="font-bold tracking-wider truncate">{slice.label}</span>
                <span className="text-teal-400 font-bold bg-teal-950 px-1.5 py-0.5 border border-teal-500/30 rounded">
                  {slice.sliceNum}/{slice.maxSlices}
                </span>
              </div>

              {/* Simulated CT Scan Image Container with Crosshairs */}
              <div className="relative aspect-square w-full bg-slate-950 rounded overflow-hidden flex items-center justify-center border border-teal-500/20">
                {/* Simulated DICOM Cross-sectional Scan Texture */}
                <div
                  className="absolute inset-0 bg-gradient-radial from-slate-700/40 via-slate-900 to-black transition-opacity"
                  style={{ opacity: contrastLevel / 100 }}
                />
                
                {/* Anatomical Cross-Section Ring Graphic */}
                <svg viewBox="0 0 100 100" className="w-4/5 h-4/5 text-teal-500/40">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 2" />
                  <ellipse cx="50" cy="48" rx="28" ry="22" fill="rgba(20, 184, 166, 0.1)" stroke="currentColor" strokeWidth="1" />
                  <ellipse cx="44" cy="46" rx="12" ry="10" fill="rgba(236, 72, 153, 0.2)" stroke="#ec4899" strokeWidth="1.5" />
                  <circle cx="50" cy="30" r="4" fill="none" stroke="currentColor" strokeWidth="1" />
                </svg>

                {/* Tactical Target Crosshair */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-full h-px bg-teal-500/30" />
                  <div className="h-full w-px bg-teal-500/30 absolute" />
                  <div className="w-8 h-8 rounded-full border border-teal-400/60 absolute animate-ping" />
                  <div className="w-2 h-2 rounded-full bg-teal-400 absolute" />
                </div>

                {/* Slice Stepper Buttons */}
                <div className="absolute bottom-2 right-2 flex items-center gap-1 z-10 opacity-80 group-hover:opacity-100">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSliceChange(slice.id, -1);
                    }}
                    className="w-5 h-5 bg-teal-950 border border-teal-500/50 rounded flex items-center justify-center text-teal-300 text-[10px] hover:bg-teal-800"
                  >
                    -
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSliceChange(slice.id, 1);
                    }}
                    className="w-5 h-5 bg-teal-950 border border-teal-500/50 rounded flex items-center justify-center text-teal-300 text-[10px] hover:bg-teal-800"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Slice Notes */}
              <div className="mt-2 text-[10px] font-mono text-slate-400 truncate">
                {slice.region}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Details */}
      <div className="mt-3 pt-2 border-t border-teal-500/20 flex items-center justify-between text-[10px] font-mono text-slate-400">
        <span className="text-teal-400 font-bold">ACTIVE SCAN: {activeSlice.region}</span>
        <span>{activeSlice.notes}</span>
      </div>
    </div>
  );
}
