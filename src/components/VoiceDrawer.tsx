import { useState, type FormEvent } from "react";
import { Mic, MicOff, PhoneOff, Send, X } from "lucide-react";
import type { TranscriptLine } from "../types/mirror";
import type { VoiceStatus } from "../hooks/useLiveVoice";

interface VoiceDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  status: VoiceStatus;
  error: string | null;
  muted: boolean;
  speaking: boolean;
  audioLevel: number;
  voiceName: string;
  transcript: TranscriptLine[];
  onVoiceNameChange: (name: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMute: () => void;
  onSendText: (text: string) => void;
  onClearTranscript: () => void;
}

const VOICES = ["Zephyr", "Kore", "Puck", "Charon"];

export function VoiceDrawer({
  isOpen,
  onClose,
  status,
  error,
  muted,
  speaking,
  audioLevel,
  voiceName,
  transcript,
  onVoiceNameChange,
  onConnect,
  onDisconnect,
  onToggleMute,
  onSendText,
  onClearTranscript,
}: VoiceDrawerProps) {
  const [draft, setDraft] = useState("");

  if (!isOpen) return null;

  const isLive = status === "live";
  const isConnecting = status === "connecting";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendText(draft.trim());
    setDraft("");
  };

  return (
    <section
      role="dialog"
      aria-label="Live voice conversation with Lumina"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-white/14 bg-[#0B0D12]/94 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col max-h-[68vh]"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-medium text-white">Voice Conversation</h2>
          <p className="mt-0.5 text-xs text-white/55">
            {isLive
              ? speaking
                ? "Lumina is speaking..."
                : muted
                  ? "Microphone muted"
                  : "Listening in real time"
              : isConnecting
                ? "Connecting live voice session..."
                : "Ask about your schedule, weather, mood, or lighting"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice conversation panel"
          className="rounded-lg p-1.5 text-white/55 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Controls row */}
      <div className="px-5 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="live-voice-select" className="text-xs text-white/55">
            Voice
          </label>
          <select
            id="live-voice-select"
            value={voiceName}
            disabled={isLive || isConnecting}
            onChange={(e) => onVoiceNameChange(e.target.value)}
            className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-white/40 disabled:opacity-50"
          >
            {VOICES.map((v) => (
              <option key={v} value={v} className="bg-[#0B0D12] text-white">
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {isLive && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                muted
                  ? "bg-white/15 text-white"
                  : "bg-white/[0.06] text-white/80 hover:bg-white/12"
              }`}
            >
              {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{muted ? "Unmute" : "Mute"}</span>
            </button>
          )}

          {!isLive && !isConnecting ? (
            <button
              type="button"
              onClick={onConnect}
              className="flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-medium text-[#06070A] hover:bg-white/90 transition-colors whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>Start Voice</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onDisconnect}
              className="flex items-center gap-1.5 rounded-lg bg-white/12 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>End</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle audio level meter when live */}
      {isLive && (
        <div className="h-0.5 w-full bg-white/[0.05]">
          <div
            className="h-full bg-white/65 transition-all duration-100"
            style={{ width: `${speaking ? 82 : Math.round(audioLevel * 100)}%` }}
          />
        </div>
      )}

      {/* Error alert if any */}
      {error && (
        <div className="mx-5 mt-3 rounded-lg border border-rose-400/30 bg-rose-950/35 px-3 py-2 text-xs text-rose-100">
          {error}
        </div>
      )}

      {/* Conversation transcript */}
      <div className="mirror-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3 min-h-[150px] max-h-[260px]">
        {transcript.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <p className="font-display text-lg text-white/85">
              Speak naturally with your mirror
            </p>
            <p className="text-xs text-white/45 leading-relaxed max-w-[34ch] mx-auto">
              Tell Lumina if you feel calm, stressed, emotionally broken, or focused—or ask to adjust lighting, sound, or your schedule.
            </p>
          </div>
        ) : (
          transcript.map((line) => (
            <div
              key={line.id}
              className={`text-xs leading-relaxed ${
                line.speaker === "user"
                  ? "text-right text-white"
                  : line.speaker === "mirror"
                    ? "text-left text-white/85"
                    : "text-center text-white/45"
              }`}
            >
              {line.speaker !== "system" && (
                <div className="mb-0.5 font-mono-tabular text-[10px] text-white/40">
                  {line.speaker === "user" ? "You" : "Lumina"} · {line.timestamp}
                </div>
              )}
              <p className={line.speaker === "mirror" ? "font-display text-[15px] leading-snug text-white/90" : ""}>
                {line.text}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Text prompt fallback input */}
      <form onSubmit={handleSubmit} className="px-4 py-3 border-t border-white/[0.08] flex items-center gap-2">
        <label htmlFor="live-text-input" className="sr-only">
          Type a message to the mirror
        </label>
        <input
          id="live-text-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isLive ? "Type a prompt to Lumina..." : "Start voice first to send a prompt"}
          className="flex-1 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/40"
        />
        <button
          type="submit"
          disabled={!draft.trim() || !isLive}
          aria-label="Send message to mirror"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#06070A] disabled:opacity-30 hover:bg-white/90 transition-colors shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
        {transcript.length > 0 && (
          <button
            type="button"
            onClick={onClearTranscript}
            className="text-[11px] text-white/45 hover:text-white/80 px-1.5 py-1 whitespace-nowrap"
          >
            Clear
          </button>
        )}
      </form>
    </section>
  );
}
