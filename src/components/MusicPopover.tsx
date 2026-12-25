import { Pause, Play, SkipBack, SkipForward, Volume2, X } from "lucide-react";
import type { SoundTrack } from "../types/mirror";
import { SOUND_TRACKS } from "../utils/mirrorLogic";

interface MusicPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack: SoundTrack;
  isPlaying: boolean;
  volume: number;
  autoMatch: boolean;
  onTogglePlay: () => void;
  onSelectTrack: (trackId: string) => void;
  onStepTrack: (dir: 1 | -1) => void;
  onVolumeChange: (val: number) => void;
  onToggleAutoMatch: () => void;
}

export function MusicPopover({
  isOpen,
  onClose,
  currentTrack,
  isPlaying,
  volume,
  autoMatch,
  onTogglePlay,
  onSelectTrack,
  onStepTrack,
  onVolumeChange,
  onToggleAutoMatch,
}: MusicPopoverProps) {
  if (!isOpen) return null;

  return (
    <section
      role="dialog"
      aria-label="Ambient soundscape controls"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-white/12 bg-[#0B0D12]/92 backdrop-blur-xl p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-white truncate">{currentTrack.title}</h2>
          <p className="mt-0.5 text-xs text-white/55 truncate">
            {currentTrack.subtitle} · {isPlaying ? "Playing" : "Paused"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close music controls"
          className="rounded-lg p-1.5 text-white/55 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-4 py-4">
        <button
          type="button"
          onClick={() => onStepTrack(-1)}
          aria-label="Previous soundscape"
          className="rounded-full p-2.5 text-white/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          <SkipBack className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause ambient soundscape" : "Play ambient soundscape"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#06070A] hover:bg-white/90 transition-colors"
        >
          {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={() => onStepTrack(1)}
          aria-label="Next soundscape"
          className="rounded-full p-2.5 text-white/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
        <Volume2 className="h-4 w-4 text-white/50 shrink-0" />
        <label htmlFor="soundscape-volume" className="sr-only">
          Soundscape volume
        </label>
        <input
          id="soundscape-volume"
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          className="mirror-slider w-full"
        />
        <span className="font-mono-tabular text-[11px] text-white/60 w-9 text-right">
          {Math.round(volume * 100)}%
        </span>
      </div>

      <div className="mt-3 space-y-1">
        {SOUND_TRACKS.map((track) => {
          const active = track.id === currentTrack.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => onSelectTrack(track.id)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <span className="font-medium whitespace-nowrap">{track.title}</span>
              <span className="text-white/45 capitalize whitespace-nowrap">{track.mood}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs">
        <span className="text-white/65">Match track to detected mood</span>
        <button
          type="button"
          role="switch"
          aria-checked={autoMatch}
          onClick={onToggleAutoMatch}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            autoMatch ? "bg-white text-[#06070A]" : "bg-white/10 text-white/70 hover:bg-white/15"
          }`}
        >
          {autoMatch ? "On" : "Off"}
        </button>
      </div>
    </section>
  );
}
