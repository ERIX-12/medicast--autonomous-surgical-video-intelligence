import { useEffect, useRef } from 'react';

interface Props {
  bpm?: number;
  height?: number;
  color?: string;
  gridColor?: string;
  label?: string;
}

export default function EcgWaveformCanvas({
  bpm = 72,
  height = 90,
  color = '#14b8a6',
  gridColor = 'rgba(20, 184, 166, 0.1)',
  label = 'LEAD II — ECG TELEMETRY',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = canvas.parentElement?.clientWidth || 400);
    let h = (canvas.height = height);

    const handleResize = () => {
      if (canvas && canvas.parentElement) {
        width = canvas.width = canvas.parentElement.clientWidth;
        h = canvas.height = height;
      }
    };
    window.addEventListener('resize', handleResize);

    const dataPoints: number[] = new Array(Math.floor(width)).fill(h / 2);
    let index = 0;
    let phase = 0;

    // ECG wave generator function (P-Q-R-S-T sequence)
    const getEcgVal = (p: number) => {
      const cyclePos = p % 1.0;
      const mid = h / 2;

      // P wave
      if (cyclePos > 0.1 && cyclePos < 0.2) {
        return mid - Math.sin((cyclePos - 0.1) * Math.PI / 0.1) * (h * 0.12);
      }
      // Q wave
      if (cyclePos >= 0.25 && cyclePos < 0.28) {
        return mid + (h * 0.1);
      }
      // R wave (sharp spike)
      if (cyclePos >= 0.28 && cyclePos < 0.35) {
        const rPos = (cyclePos - 0.28) / 0.07;
        if (rPos < 0.5) {
          return mid - (rPos * 2) * (h * 0.42);
        } else {
          return mid - ((1 - rPos) * 2) * (h * 0.42);
        }
      }
      // S wave
      if (cyclePos >= 0.35 && cyclePos < 0.38) {
        return mid + (h * 0.18);
      }
      // T wave
      if (cyclePos > 0.48 && cyclePos < 0.65) {
        return mid - Math.sin((cyclePos - 0.48) * Math.PI / 0.17) * (h * 0.18);
      }

      // Flatline baseline noise
      return mid + (Math.sin(p * 20) * 1.5);
    };

    const render = () => {
      ctx.clearRect(0, 0, width, h);

      // Draw background grid lines
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      const gridSize = 16;

      ctx.beginPath();
      for (let x = 0; x < width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y < h; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Advance wave index
      const speed = (bpm / 60) * 0.035;
      phase += speed;
      const val = getEcgVal(phase);
      dataPoints[index] = val;
      index = (index + 1) % dataPoints.length;

      // Draw ECG trace line
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;

      let first = true;
      for (let i = 0; i < width; i++) {
        const ptIdx = (index + i) % dataPoints.length;
        const y = dataPoints[ptIdx];
        if (first) {
          ctx.moveTo(i, y);
          first = false;
        } else {
          ctx.lineTo(i, y);
        }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Draw scanning head blip
      const headX = (index - 1 + dataPoints.length) % dataPoints.length;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(headX, dataPoints[headX], 3, 0, Math.PI * 2);
      ctx.fill();

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [bpm, height, color, gridColor]);

  return (
    <div className="relative w-full overflow-hidden rounded bg-black/40 border border-teal-500/20 p-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-teal-400/80 mb-1 px-1">
        <span>{label}</span>
        <span className="font-bold text-teal-300 animate-pulse">{bpm} BPM</span>
      </div>
      <canvas ref={canvasRef} height={height} className="w-full block" />
    </div>
  );
}
