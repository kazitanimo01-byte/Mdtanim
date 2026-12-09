import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface JoystickPadProps {
  title: string;
  hint: string;
  speedKmh: number;
  isSpoofing: boolean;
  onMove: (bearingDeg: number, distanceMeters: number) => void;
  onClose: () => void;
}

export const JoystickPad: React.FC<JoystickPadProps> = ({
  title,
  hint,
  speedKmh,
  isSpoofing,
  onMove,
  onClose,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeVector, setActiveVector] = useState<{ bearing: number; intensity: number } | null>(
    null
  );
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const MAX_RADIUS = 44;

  const updateFromClientPos = useCallback((clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angleRad = Math.atan2(dy, dx);

    const kx = Math.cos(angleRad) * clamped;
    const ky = Math.sin(angleRad) * clamped;
    setKnobOffset({ x: kx, y: ky });

    if (clamped < 4) {
      setActiveVector(null);
      return;
    }

    // Screen coordinates: North is -Y (0 deg), East is +X (90 deg)
    const bearingDeg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    const intensity = clamped / MAX_RADIUS;
    setActiveVector({ bearing: bearingDeg, intensity });
  }, []);

  const resetStick = useCallback(() => {
    setKnobOffset({ x: 0, y: 0 });
    setActiveVector(null);
  }, []);

  // Continuous movement loop while joystick is held
  useEffect(() => {
    if (!activeVector) return;
    const tickMs = 200;
    const interval = window.setInterval(() => {
      const metersPerSec = (speedKmh * 1000) / 3600;
      const stepMeters = metersPerSec * (tickMs / 1000) * activeVector.intensity;
      onMoveRef.current(activeVector.bearing, Math.max(0.4, stepMeters));
    }, tickMs);
    return () => window.clearInterval(interval);
  }, [activeVector, speedKmh]);

  // Keyboard Arrow / WASD support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      let bearing: number | null = null;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') bearing = 0;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') bearing = 90;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') bearing = 180;
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') bearing = 270;

      if (bearing !== null) {
        e.preventDefault();
        const stepMeters = Math.max(2, ((speedKmh * 1000) / 3600) * 0.4);
        onMoveRef.current(bearing, stepMeters);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [speedKmh]);

  return (
    <div className="fixed bottom-24 right-4 z-30 w-[196px] rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.2)] backdrop-blur-md md:bottom-44 md:right-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-slate-800">{title}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close joystick"
          className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Circular Pad */}
      <div className="flex flex-col items-center">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientPos(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0) updateFromClientPos(e.clientX, e.clientY);
          }}
          onPointerUp={resetStick}
          onPointerCancel={resetStick}
          className="relative flex h-32 w-32 touch-none select-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 shadow-inner"
        >
          <span className="pointer-events-none absolute top-1.5 text-[10px] font-bold text-slate-400">
            N
          </span>
          <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-slate-400">
            E
          </span>
          <span className="pointer-events-none absolute bottom-1.5 text-[10px] font-bold text-slate-400">
            S
          </span>
          <span className="pointer-events-none absolute left-2 text-[10px] font-bold text-slate-400">
            W
          </span>

          {/* Crosshair */}
          <div className="pointer-events-none absolute h-full w-px bg-slate-200/70" />
          <div className="pointer-events-none absolute h-px w-full bg-slate-200/70" />

          {/* Thumb Knob */}
          <div
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
            className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full shadow-md transition-colors ${
              isSpoofing ? 'bg-[#1A73E8] text-white' : 'bg-slate-700 text-white'
            }`}
          >
            <div className="h-4 w-4 rounded-full border-2 border-white/80" />
          </div>
        </div>

        <div className="mt-2.5 flex w-full items-center justify-between text-[11px] text-slate-500">
          <span className="font-mono-tabular font-medium text-slate-700">{speedKmh} km/h</span>
          <span className="font-mono-tabular">
            {activeVector ? `${Math.round(activeVector.bearing)}°` : '0°'}
          </span>
        </div>
        <p className="mt-1 text-center text-[10px] leading-tight text-slate-400">{hint}</p>
      </div>
    </div>
  );
};
