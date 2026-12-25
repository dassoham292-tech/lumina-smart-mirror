import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import type { MoodId } from "../types/mirror";
import { getBreathingPattern, getBreathingPhaseAtElapsed } from "../utils/mirrorLogic";

interface BreathingRingProps {
  mood: MoodId;
  accentHex: string;
  glowRgb: string;
  isOpen: boolean;
  onClose: () => void;
  targetCycles?: number;
}

export function BreathingRing({
  mood,
  accentHex,
  glowRgb,
  isOpen,
  onClose,
  targetCycles = 3,
}: BreathingRingProps) {
  const pattern = useMemo(() => getBreathingPattern(mood), [mood]);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [extraRounds, setExtraRounds] = useState(0);
  const lastTickRef = useRef<number | null>(null);

  // Reset cycle cleanly whenever mood changes or ring opens
  useEffect(() => {
    if (!isOpen) return;
    setElapsedMs(0);
    setPaused(false);
    setExtraRounds(0);
    lastTickRef.current = performance.now();
  }, [isOpen, mood]);

  const goalCycles = targetCycles + extraRounds;
  const elapsedSec = elapsedMs / 1000;
  const { phase, remainingInPhase, completedCycles } = useMemo(
    () => getBreathingPhaseAtElapsed(pattern, elapsedSec),
    [pattern, elapsedSec]
  );
  const isComplete = completedCycles >= goalCycles;

  useEffect(() => {
    if (!isOpen || paused || isComplete) {
      lastTickRef.current = null;
      return;
    }
    lastTickRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const prev = lastTickRef.current ?? now;
      lastTickRef.current = now;
      setElapsedMs((e) => e + Math.min(400, now - prev));
    }, 100);
    return () => window.clearInterval(id);
  }, [isOpen, paused, isComplete]);

  if (!isOpen) return null;

  const ringSize = 188;
  const cycleProgress = Math.min(1, (elapsedSec % pattern.cycleSeconds) / pattern.cycleSeconds);
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - (isComplete ? 1 : cycleProgress));
  const activeScale = isComplete ? 0.86 : phase.scale;
  const transitionDuration = isComplete ? "900ms" : `${phase.seconds * 1000}ms`;
  const transitionEasing =
    phase.label === "Inhale"
      ? "cubic-bezier(0.32, 0.04, 0.25, 1)"
      : "cubic-bezier(0.42, 0, 0.28, 1)";

  const cycleDisplay = Math.min(goalCycles, completedCycles + 1);

  return (
    <div
      data-testid="breathing-ring"
      className="mb-6 flex flex-col items-center justify-center select-none"
      aria-live="polite"
    >
      {/* Concentric optical breathing halo */}
      <div className="relative flex items-center justify-center w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48">
        {/* Soft static ambient core */}
        <div
          aria-hidden="true"
          className="absolute inset-4 rounded-full"
          style={{
            background: `radial-gradient(circle, rgba(${glowRgb}, 0.22) 0%, rgba(${glowRgb}, 0.04) 55%, transparent 72%)`,
            transform: `scale(${activeScale})`,
            transitionProperty: "transform, opacity",
            transitionDuration,
            transitionTimingFunction: transitionEasing,
            opacity: isComplete ? 0.55 : phase.label === "Exhale" ? 0.5 : 0.95,
          }}
        />

        {/* Expanding inner optical circle */}
        <div
          aria-hidden="true"
          className="absolute inset-6 rounded-full border"
          style={{
            borderColor: `rgba(${glowRgb}, 0.45)`,
            transform: `scale(${activeScale})`,
            transitionProperty: "transform, opacity",
            transitionDuration,
            transitionTimingFunction: transitionEasing,
            opacity: isComplete ? 0.5 : 0.9,
          }}
        />

        {/* Thin outer progress track */}
        <svg
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className="absolute inset-0 h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.12)"
            strokeWidth="1.25"
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke={accentHex}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 120ms linear" }}
          />
        </svg>

        {/* Center phase prompt */}
        <div className="relative z-10 flex flex-col items-center justify-center text-center px-4">
          {isComplete ? (
            <>
              <span className="font-display text-2xl italic text-white">Grounded</span>
              <span className="mt-0.5 text-[11px] text-white/60">
                {goalCycles} cycles complete
              </span>
            </>
          ) : (
            <>
              <span className="font-display text-2xl sm:text-[26px] tracking-tight text-white">
                {paused ? "Paused" : phase.label}
              </span>
              <span className="mt-0.5 font-mono-tabular text-xs text-white/65">
                {remainingInPhase}s
              </span>
            </>
          )}
        </div>
      </div>

      {/* Subtle caption & controls directly on mirror glass */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-white/55">
        <span className="text-white/75 font-medium">{pattern.name}</span>
        <span aria-hidden="true" className="text-white/25">·</span>
        <span className="font-mono-tabular">
          {isComplete ? pattern.subtitle : `Cycle ${cycleDisplay} of ${goalCycles}`}
        </span>
        <span aria-hidden="true" className="text-white/25">·</span>

        {isComplete ? (
          <button
            type="button"
            onClick={() => setExtraRounds((r) => r + 3)}
            className="inline-flex items-center gap-1 text-white/75 hover:text-white transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Continue</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 text-white/75 hover:text-white transition-colors"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{paused ? "Resume" : "Pause"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Hide breathing guide"
          className="inline-flex items-center gap-0.5 text-white/50 hover:text-white transition-colors"
        >
          <X className="h-3 w-3" />
          <span>Hide</span>
        </button>
      </div>
    </div>
  );
}
