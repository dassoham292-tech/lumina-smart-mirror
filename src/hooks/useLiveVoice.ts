import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriptLine } from "../types/mirror";
import { float32ToPcm16Base64 } from "../utils/mirrorLogic";

export type VoiceStatus = "idle" | "connecting" | "live" | "error";

export interface LiveToolEvent {
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
}

interface UseLiveVoiceOptions {
  mood: string;
  weatherSummary: string;
  scheduleSummary: string;
  voiceName?: string;
  onToolEvent: (event: LiveToolEvent) => void;
}

export function useLiveVoice({
  mood,
  weatherSummary,
  scheduleSummary,
  voiceName = "Zephyr",
  onToolEvent,
}: UseLiveVoiceOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mutedRef = useRef(false);
  const speakingTimerRef = useRef<number | null>(null);
  const onToolEventRef = useRef(onToolEvent);

  useEffect(() => {
    onToolEventRef.current = onToolEvent;
  }, [onToolEvent]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const appendTranscript = useCallback((speaker: TranscriptLine["speaker"], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const now = new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && speaker !== "system") {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.replace(/\s+/g, " ").trim() },
        ];
      }
      return [
        ...prev.slice(-18),
        { id: `${speaker}-${Date.now()}-${Math.random()}`, speaker, text: clean, timestamp: now },
      ];
    });
  }, []);

  const stopPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setSpeaking(false);
  }, []);

  const playPcm24k = useCallback((base64Data: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const sampleCount = Math.floor(bytes.length / 2);
    if (sampleCount === 0) return;

    const view = new DataView(bytes.buffer);
    const floatSamples = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      floatSamples[i] = view.getInt16(i * 2, true) / 32768;
    }

    const buffer = ctx.createBuffer(1, sampleCount, 24000);
    buffer.copyToChannel(floatSamples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startTime = Math.max(nextStartTimeRef.current, ctx.currentTime + 0.02);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
      if (activeSourcesRef.current.length === 0) {
        setSpeaking(false);
      }
    };

    setSpeaking(true);
    if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
    speakingTimerRef.current = window.setTimeout(() => {
      setSpeaking(false);
    }, Math.max(400, (nextStartTimeRef.current - ctx.currentTime) * 1000 + 250));
  }, []);

  const disconnect = useCallback(() => {
    stopPlayback();
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setAudioLevel(0);
    setStatus("idle");
  }, [stopPlayback]);

  const connect = useCallback(async () => {
    if (status === "connecting" || status === "live") return;
    setError(null);
    setStatus("connecting");

    try {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const qs = new URLSearchParams({
        voice: voiceName,
        mood,
        weather: weatherSummary,
        schedule: scheduleSummary,
      });

      // Open output audio context at 24kHz for Gemini Live playback
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      outputCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextStartTimeRef.current = outputCtxRef.current.currentTime;

      const ws = new WebSocket(`${protocol}//${window.location.host}/live?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            name?: string;
            args?: Record<string, unknown>;
            result?: unknown;
          };
          if (msg.type === "ready") {
            setStatus("live");
            appendTranscript("system", "Connected to Lumina Voice (gemini-4-live). Speak or type below.");
          } else if (msg.type === "audio" && msg.data) {
            playPcm24k(msg.data);
          } else if (msg.type === "input_transcript" && msg.text) {
            appendTranscript("user", msg.text);
          } else if (msg.type === "output_transcript" && msg.text) {
            appendTranscript("mirror", msg.text);
          } else if (msg.type === "interrupted") {
            stopPlayback();
          } else if (msg.type === "tool_event" && msg.name) {
            onToolEventRef.current({
              name: msg.name,
              args: msg.args || {},
              result: msg.result,
            });
          } else if (msg.type === "error") {
            setError(msg.message || "Voice connection encountered an error.");
            setStatus("error");
          } else if (msg.type === "closed") {
            setStatus((prev) => (prev === "error" ? prev : "idle"));
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError("Could not reach the live voice gateway.");
        setStatus("error");
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === "error" ? prev : "idle"));
      };

      // Request microphone stream at 16kHz PCM for Gemini Live input
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = stream;
          inputCtxRef.current = new AudioCtx({ sampleRate: 16000 });
          const source = inputCtxRef.current.createMediaStreamSource(stream);
          const processor = inputCtxRef.current.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (ws.readyState !== WebSocket.OPEN || mutedRef.current) {
              setAudioLevel(0);
              return;
            }
            const channel = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channel.length; i++) {
              sum += channel[i] * channel[i];
            }
            const rms = Math.min(1, Math.sqrt(sum / channel.length) * 5.2);
            setAudioLevel(rms);
            const pcmBase64 = float32ToPcm16Base64(channel);
            ws.send(JSON.stringify({ audio: pcmBase64 }));
          };

          source.connect(processor);
          processor.connect(inputCtxRef.current.destination);
        } catch {
          appendTranscript("system", "Microphone unavailable — you can still type messages to speak with Lumina.");
        }
      }
    } catch (err) {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      setError(err instanceof Error ? err.message : "Unable to start voice conversation.");
      setStatus("error");
    }
  }, [appendTranscript, mood, playPcm24k, scheduleSummary, status, stopPlayback, voiceName, weatherSummary]);

  const sendText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ text: clean }));
        appendTranscript("user", clean);
      } else {
        setError("Connect the voice session before sending a message.");
      }
    },
    [appendTranscript]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    status,
    error,
    muted,
    speaking,
    audioLevel,
    transcript,
    connect,
    disconnect,
    sendText,
    toggleMute,
    clearTranscript: () => setTranscript([]),
  };
}
