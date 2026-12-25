import { Sun, X } from "lucide-react";
import type { MoodId, MoodProfile } from "../types/mirror";
import { MOOD_ORDER, kelvinToWarmthLabel } from "../utils/mirrorLogic";

interface LightingPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  profiles: Record<MoodId, MoodProfile>;
  activeMood: MoodId;
  brightness: number;
  autoAdapt: boolean;
  cameraOpacity: number;
  onBrightnessChange: (value: number) => void;
  onCameraOpacityChange: (value: number) => void;
  onToggleAutoAdapt: () => void;
  onSelectMood: (mood: MoodId) => void;
}

export function LightingPopover({
  isOpen,
  onClose,
  profiles,
  activeMood,
  brightness,
  autoAdapt,
  cameraOpacity,
  onBrightnessChange,
  onCameraOpacityChange,
  onToggleAutoAdapt,
  onSelectMood,
}: LightingPopoverProps) {
  if (!isOpen) return null;

  const profile = profiles[activeMood];

  return (
    <section
      role="dialog"
      aria-label="Mirror lighting controls"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-white/12 bg-[#0B0D12]/92 backdrop-blur-xl p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-medium text-white">Perimeter Lighting</h2>
          <p className="mt-0.5 text-xs text-white/55">
            {profile.lighting.name} · <span className="font-mono-tabular">{profile.lighting.kelvin}K</span> · {kelvinToWarmthLabel(profile.lighting.kelvin)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lighting controls"
          className="rounded-lg p-1.5 text-white/55 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="py-4 space-y-5">
        <div>
          <div className="flex items-center justify-between text-xs mb-2.5">
            <label htmlFor="halo-brightness" className="flex items-center gap-1.5 text-white/80">
              <Sun className="h-3.5 w-3.5 text-white/55" />
              Halo brightness
            </label>
            <span className="font-mono-tabular text-white/65">{brightness}%</span>
          </div>
          <input
            id="halo-brightness"
            type="range"
            min={15}
            max={100}
            value={brightness}
            onChange={(e) => onBrightnessChange(Number(e.target.value))}
            className="mirror-slider w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-2.5">
            <label htmlFor="camera-opacity" className="text-white/80">
              Reflection transparency
            </label>
            <span className="font-mono-tabular text-white/65">{Math.round(cameraOpacity * 100)}%</span>
          </div>
          <input
            id="camera-opacity"
            type="range"
            min={10}
            max={80}
            value={Math.round(cameraOpacity * 100)}
            onChange={(e) => onCameraOpacityChange(Number(e.target.value) / 100)}
            className="mirror-slider w-full"
          />
        </div>

        <div>
          <p className="text-xs text-white/60 mb-2.5">Light tone by emotional state</p>
          <div className="grid grid-cols-2 gap-2">
            {MOOD_ORDER.map((id) => {
              const p = profiles[id];
              const isSelected = id === activeMood;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectMood(id)}
                  aria-label={`Set mood and lighting to ${p.label}`}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors border ${
                    isSelected
                      ? "border-white/40 bg-white/10 text-white"
                      : "border-white/[0.06] hover:bg-white/[0.06] text-white/70"
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-white/25 shrink-0"
                    style={{ backgroundColor: p.lighting.hex }}
                  />
                  <span className="text-xs whitespace-nowrap truncate">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs">
        <span className="text-white/65">Auto-adapt brightness to mood</span>
        <button
          type="button"
          role="switch"
          aria-checked={autoAdapt}
          onClick={onToggleAutoAdapt}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            autoAdapt ? "bg-white text-[#06070A]" : "bg-white/10 text-white/70 hover:bg-white/15"
          }`}
        >
          {autoAdapt ? "On" : "Off"}
        </button>
      </div>
    </section>
  );
}
