import { useState, useRef } from 'react';
import { Maximize2, Monitor, X, Play, Square, Eye } from 'lucide-react';
import AnatomicalBody3D from './AnatomicalBody3D';
import EcgWaveformCanvas from './EcgWaveformCanvas';
import RadiologyCtSlices from './RadiologyCtSlices';
import VideoPlayer, { type VideoPlayerHandle } from './VideoPlayer';
import TelemetryPanel from './TelemetryPanel';
import type { ProcedureKnowledge } from '../data/types';
import type { TelemetrySnapshot } from '../hooks/useTelemetry';

interface Props {
  procedure: ProcedureKnowledge | null;
  videoUrl: string | null;
  videoSource?: 'file' | 'youtube' | null;
  youtubeVideoId?: string;
  isAnalyzing: boolean;
  telemetry: TelemetrySnapshot;
  onClose?: () => void;
  onToggleAnalysis?: () => void;
}

export default function SurgicalSuiteHUD({
  procedure,
  videoUrl,
  videoSource,
  youtubeVideoId,
  isAnalyzing,
  telemetry,
  onClose,
  onToggleAnalysis,
}: Props) {
  const videoPlayerRef = useRef<VideoPlayerHandle>(null);
  const [fullscreenMonitor, setFullscreenMonitor] = useState(false);
  const [orBackgroundActive, setOrBackgroundActive] = useState(true);

  return (
    <div
      className={`relative w-full min-h-screen text-slate-100 font-sans transition-all duration-500 overflow-x-hidden ${
        fullscreenMonitor ? 'fixed inset-0 z-[100] bg-black p-2 md:p-6' : 'p-2 md:p-4'
      }`}
    >
      {/* Operating Room Atmospheric Blurred Background (Mirrors photo backdrop) */}
      {orBackgroundActive && (
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center filter blur-lg scale-105 opacity-25 transition-opacity duration-700"
            style={{
              backgroundImage:
                'url("https://images.unsplash.com/photo-1551076805-e1869033e561?auto=format&fit=crop&w=1920&q=80")',
            }}
          />
          {/* OR Overhead Surgical Scialytic Lamp Radial Glows */}
          <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-cyan-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute top-1/3 left-10 w-[500px] h-[500px] bg-teal-500/10 rounded-full blur-3xl" />
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" />
        </div>
      )}

      {/* Main Workstation Container / Sleek Wide Screen Monitor Frame */}
      <div className="relative z-10 max-w-[1920px] mx-auto hud-panel rounded-xl border border-teal-500/30 shadow-[0_0_50px_rgba(20,184,166,0.15)] overflow-hidden bg-slate-950/90 flex flex-col">
        {/* Tactical Monitor Header Status Bar */}
        <header className="px-4 py-2.5 bg-slate-950/95 border-b border-teal-500/30 flex flex-wrap items-center justify-between gap-4">
          {/* Left Logo & Workstation Identifier */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-teal-500/10 border border-teal-500/40 flex items-center justify-center relative shadow-[0_0_10px_rgba(20,184,166,0.3)]">
              <Monitor className="w-4 h-4 text-teal-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold tracking-widest text-teal-200 uppercase">
                  MEDICAST OR-WORKSTATION HUD-X1
                </span>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/40">
                  SYSTEM READY
                </span>
              </div>
              <p className="text-[10px] font-mono text-slate-400">
                SURGICAL INTELLIGENCE · PROCEDURE:{' '}
                <span className="text-pink-400 font-bold">
                  {procedure?.name || 'LAPAROSCOPIC CHOLECYSTECTOMY'}
                </span>
              </p>
            </div>
          </div>

          {/* Center Operational Status Controls */}
          <div className="flex items-center gap-3">
            {onToggleAnalysis && (
              <button
                onClick={onToggleAnalysis}
                className={`flex items-center gap-2 px-3 py-1.5 rounded font-mono text-xs font-bold tracking-wider transition-all shadow-md cursor-pointer ${
                  isAnalyzing
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50 hover:bg-rose-500/30'
                    : 'bg-teal-500/20 text-teal-300 border border-teal-500/50 hover:bg-teal-500/30'
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <Square className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                    <span>STOP AI HUD STREAM</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-teal-400 fill-teal-400" />
                    <span>START AI HUD STREAM</span>
                  </>
                )}
              </button>
            )}

            <div className="hidden lg:flex items-center gap-4 px-3 py-1 bg-slate-900 border border-teal-500/20 rounded text-[10px] font-mono">
              <span className="text-slate-400">LATENCY:</span>
              <span className="text-teal-300 font-bold">{telemetry.inferenceLatencyMs.toFixed(0)}ms</span>
              <span className="w-px h-3 bg-teal-500/20" />
              <span className="text-slate-400">FPS:</span>
              <span className="text-teal-300 font-bold">{telemetry.framesPerSecond.toFixed(1)}</span>
              <span className="w-px h-3 bg-teal-500/20" />
              <span className="text-slate-400">GPU VRAM:</span>
              <span className="text-teal-300 font-bold">
                {(telemetry.gpuMemoryUsed / 1024).toFixed(1)}GB
              </span>
            </div>
          </div>

          {/* Right Header Options */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOrBackgroundActive((prev) => !prev)}
              className="px-2.5 py-1 rounded bg-slate-900 border border-teal-500/20 text-[10px] font-mono text-teal-300 hover:border-teal-500/40 cursor-pointer"
            >
              {orBackgroundActive ? 'OR AMBIENCE: ON' : 'OR AMBIENCE: OFF'}
            </button>
            <button
              onClick={() => setFullscreenMonitor((prev) => !prev)}
              className="p-1.5 rounded bg-slate-900 border border-teal-500/20 text-teal-300 hover:border-teal-500/40 cursor-pointer"
              title="Toggle Fullscreen Monitor Mode"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1.5 rounded bg-slate-900 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                title="Return to Standard Dashboard"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* ================================================================
            MAIN MONITOR 4-QUADRANT GRID LAYOUT (Exact layout of reference image)
            ================================================================ */}
        <div className="p-3 md:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
          {/* -------------------------------------------------------------
              LEFT PANEL (Cols 1-3): Biometric Telemetry & Waveform Dashboard
              ------------------------------------------------------------- */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            {/* ECG Waveform Canvas #1 */}
            <div className="hud-panel p-3 rounded">
              <EcgWaveformCanvas bpm={74} height={95} label="LEAD II — CARDIAC ECG" color="#14b8a6" />
            </div>

            {/* Respiratory Waveform Canvas #2 */}
            <div className="hud-panel p-3 rounded">
              <EcgWaveformCanvas bpm={18} height={70} label="PLETH — SPO2 RESPIRATORY" color="#06b6d4" />
            </div>

            {/* Vital Signs Numerical Callout Grid */}
            <div className="hud-panel p-3 rounded space-y-2 text-[11px] font-mono">
              <div className="text-[10px] font-bold text-teal-300 tracking-wider uppercase border-b border-teal-500/20 pb-1 flex justify-between">
                <span>INTRAOPERATIVE VITALS</span>
                <span className="text-emerald-400 animate-pulse">STABLE</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-black/40 border border-teal-500/20 p-2 rounded">
                  <div className="text-[9px] text-slate-400">ART BP (mmHg)</div>
                  <div className="text-base font-bold text-teal-300">118 / 76</div>
                  <div className="text-[8px] text-teal-400">MAP: 90 mmHg</div>
                </div>
                <div className="bg-black/40 border border-teal-500/20 p-2 rounded">
                  <div className="text-[9px] text-slate-400">SPO2 (%)</div>
                  <div className="text-base font-bold text-cyan-300">99.2 %</div>
                  <div className="text-[8px] text-cyan-400">FIO2: 40%</div>
                </div>
                <div className="bg-black/40 border border-teal-500/20 p-2 rounded">
                  <div className="text-[9px] text-slate-400">ETCO2 (mmHg)</div>
                  <div className="text-base font-bold text-pink-300">36.5</div>
                  <div className="text-[8px] text-pink-400">RR: 14 bpm</div>
                </div>
                <div className="bg-black/40 border border-teal-500/20 p-2 rounded">
                  <div className="text-[9px] text-slate-400">CORE TEMP</div>
                  <div className="text-base font-bold text-amber-300">36.8 °C</div>
                  <div className="text-[8px] text-amber-400">NORMOTHERMIC</div>
                </div>
              </div>
            </div>

            {/* Hardware Telemetry Card */}
            <TelemetryPanel current={telemetry} isActive={isAnalyzing} />
          </div>

          {/* -------------------------------------------------------------
              CENTER PANEL (Cols 4-7): 3D Holographic Anatomical Body Visualizer
              ------------------------------------------------------------- */}
          <div className="lg:col-span-4 flex flex-col">
            <AnatomicalBody3D activeProcedureName={procedure?.name} />
          </div>

          {/* -------------------------------------------------------------
              RIGHT SIDE (Cols 8-12): Live Endoscopic Video & CT Radiology Slices
              ------------------------------------------------------------- */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* TOP RIGHT: Live Endoscopic Camera Feed with AI Overlays */}
            <div className="hud-panel p-3 rounded flex flex-col">
              <div className="flex items-center justify-between border-b border-teal-500/20 pb-2 mb-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-cyan-400 animate-pulse" />
                  <span className="text-xs font-mono font-bold text-cyan-300 tracking-wider uppercase">
                    LIVE INTRAOPERATIVE ENDOSCOPIC STREAM
                  </span>
                </div>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">
                  AI HUD OVERLAY ACTIVE
                </span>
              </div>

              <div className="relative rounded overflow-hidden border border-teal-500/30">
                <VideoPlayer
                  ref={videoPlayerRef}
                  isActive={isAnalyzing}
                  currentFrame={0}
                  totalFrames={1000}
                  videoUrl={videoUrl}
                  videoSource={videoSource || undefined}
                  youtubeVideoId={youtubeVideoId}
                  procedureName={procedure?.name}
                  hudOverlay={true}
                />
              </div>
            </div>

            {/* BOTTOM RIGHT: Radiology Intraoperative CT/MRI Cross-Sections */}
            <div className="flex-1">
              <RadiologyCtSlices />
            </div>
          </div>
        </div>

        {/* Tactical Footer Navigation Bar */}
        <footer className="px-4 py-2 bg-slate-950 border-t border-teal-500/30 flex items-center justify-between text-[10px] font-mono text-slate-400">
          <div className="flex items-center gap-4">
            <span className="text-teal-400 font-bold">MEDICAST VISION SUITE v2.4</span>
            <span className="hidden sm:inline">CRITICAL SAFETY ZONE (CVS): VERIFIED</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-pink-400 font-bold">ARBITER VERDICT: SAFE TO DISSECT</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          </div>
        </footer>
      </div>
    </div>
  );
}
