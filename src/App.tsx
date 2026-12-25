import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  Camera,
  CameraOff,
  Mic,
  Music,
  RefreshCw,
  ScanFace,
  Sun,
  Wind,
} from "lucide-react";
import type {
  CalendarEvent,
  CityOption,
  MoodHistoryEntry,
  MoodId,
  MoodProfile,
  QuoteItem,
  WeatherData,
} from "./types/mirror";
import {
  AUTO_SCAN_INTERVAL_SEC,
  DEFAULT_CITIES,
  FALLBACK_PROFILES,
  MOOD_ORDER,
  SOUND_TRACKS,
  extractFrameMetricsFromRgba,
  findMoodId,
  formatMirrorTime,
  getNextTrackId,
  shouldAutoShowBreathing,
} from "./utils/mirrorLogic";
import {
  addCalendarEvent,
  analyzeCameraExpression,
  analyzeMoodMetrics,
  clearMoodHistory,
  deleteCalendarEvent,
  deleteMoodEntry,
  fetchMirrorContext,
  fetchPersonalizedReflection,
  fetchWeather,
  logManualMood,
  toggleCalendarEvent,
} from "./utils/api";
import { soundscapeEngine } from "./utils/soundscape";
import { useLiveVoice, type LiveToolEvent } from "./hooks/useLiveVoice";
import { MirrorBackdrop } from "./components/MirrorBackdrop";
import { BreathingRing } from "./components/BreathingRing";
import { WeatherWidget } from "./components/WeatherWidget";
import { MusicPopover } from "./components/MusicPopover";
import { LightingPopover } from "./components/LightingPopover";
import { VoiceDrawer } from "./components/VoiceDrawer";
import { ScheduleDrawer, type DrawerTab } from "./components/ScheduleDrawer";

type OpenPanel = "none" | "music" | "lighting" | "voice";

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [profiles, setProfiles] = useState<Record<MoodId, MoodProfile>>(FALLBACK_PROFILES);
  const [mood, setMood] = useState<MoodId>("calm");
  const [quote, setQuote] = useState<QuoteItem>(FALLBACK_PROFILES.calm.quotes[0]);
  const [moodHistory, setMoodHistory] = useState<MoodHistoryEntry[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [cities, setCities] = useState<CityOption[]>(DEFAULT_CITIES);
  const [weatherCity, setWeatherCity] = useState("san-francisco");
  const [weatherUnit, setWeatherUnit] = useState<"C" | "F">("C");

  // Lighting & reflection state
  const [brightness, setBrightness] = useState(66);
  const [autoAdaptLight, setAutoAdaptLight] = useState(true);
  const [cameraOpacity, setCameraOpacity] = useState(0.42);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const [autoScanSecondsLeft, setAutoScanSecondsLeft] = useState(AUTO_SCAN_INTERVAL_SEC);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [reflecting, setReflecting] = useState(false);
  const [lastConfidence, setLastConfidence] = useState<number | null>(null);
  const [lastProbabilities, setLastProbabilities] = useState<Record<MoodId, number> | null>(null);
  const [lastObservation, setLastObservation] = useState<string | null>(null);
  const scanIndexRef = useRef(0);
  const analyzingRef = useRef(false);

  // Soundscape state
  const [trackId, setTrackId] = useState("mist-horizon");
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [autoMatchMusic, setAutoMatchMusic] = useState(true);

  // UI panels
  const [openPanel, setOpenPanel] = useState<OpenPanel>("none");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("schedule");
  const [voiceName, setVoiceName] = useState("Zephyr");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevLumaRef = useRef<Float32Array | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 3200);
  }, []);

  // Clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Close popovers, drawers, and breathing guide cleanly with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openPanel !== "none" || drawerOpen) {
          setOpenPanel("none");
          setDrawerOpen(false);
        } else if (breathingOpen) {
          setBreathingOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [breathingOpen, drawerOpen, openPanel]);

  // Hydrate initial state from Python backend (SQLite + Open-Meteo weather + mood profiles)
  useEffect(() => {
    let active = true;
    fetchMirrorContext(weatherCity, weatherUnit)
      .then((data) => {
        if (!active) return;
        setProfiles(data.profiles);
        setMoodHistory(data.history);
        setEvents(data.events);
        setWeather(data.weather);
        if (data.cities?.length) setCities(data.cities);
        if (data.latestMood && data.profiles[data.latestMood]) {
          const p = data.profiles[data.latestMood];
          setMood(data.latestMood);
          setQuote(p.quotes[0]);
          setBrightness(p.lighting.recommendedBrightness);
          setTrackId(p.trackId);
          setBreathingOpen(shouldAutoShowBreathing(data.latestMood));
        }
      })
      .catch(() => {
        // Keep graceful local defaults if backend is still starting
      });
    return () => {
      active = false;
    };
  }, []);

  const currentProfile = profiles[mood] || FALLBACK_PROFILES.calm;
  const currentTrack = useMemo(
    () => SOUND_TRACKS.find((t) => t.id === trackId) || SOUND_TRACKS[0],
    [trackId]
  );

  // Sync CSS lighting custom properties
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--mirror-accent", currentProfile.lighting.hex);
    root.style.setProperty("--mirror-glow-rgb", currentProfile.lighting.rgb);
    root.style.setProperty("--mirror-brightness", String(brightness / 100));
  }, [currentProfile, brightness]);

  const applyMoodProfile = useCallback(
    (nextMood: MoodId, customQuote?: QuoteItem, confidence?: number) => {
      const target = profiles[nextMood] || FALLBACK_PROFILES[nextMood];
      setMood(nextMood);
      if (customQuote) {
        setQuote(customQuote);
      } else {
        const nextQuote = target.quotes[Math.floor(Math.random() * target.quotes.length)];
        setQuote(nextQuote);
      }
      if (autoAdaptLight) {
        setBrightness(target.lighting.recommendedBrightness);
      }
      if (autoMatchMusic) {
        setTrackId(target.trackId);
        if (isPlaying) {
          const found = SOUND_TRACKS.find((t) => t.id === target.trackId);
          if (found) soundscapeEngine.play(found, volume);
        }
      }
      if (confidence !== undefined) setLastConfidence(confidence);
      setBreathingOpen(shouldAutoShowBreathing(nextMood));
    },
    [autoAdaptLight, autoMatchMusic, isPlaying, profiles, volume]
  );

  const handleSelectMood = useCallback(
    async (nextMood: MoodId, note = "Selected on mirror") => {
      applyMoodProfile(nextMood, undefined, 0.94);
      showNotice(`${profiles[nextMood].label} lighting · ${profiles[nextMood].lighting.kelvin}K`);
      try {
        const res = await logManualMood(nextMood, note);
        setMoodHistory((prev) => [res.entry, ...prev].slice(0, 100));
      } catch {
        // UI already updated
      }
    },
    [applyMoodProfile, profiles, showNotice]
  );

  // Stop webcam helper
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const toggleCamera = useCallback(async () => {
    if (cameraActive) {
      stopCamera();
      setCameraNotice(null);
      showNotice("Camera mirror paused");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice("Camera unavailable in this browser. Use mood presets or Scan Mood.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraNotice(null);
      setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
      showNotice(
        autoScanEnabled
          ? `Camera on · Auto-scanning every ${AUTO_SCAN_INTERVAL_SEC}s`
          : "Local camera analysis enabled"
      );
    } catch {
      setCameraNotice("Camera permission declined. You can still scan simulated light or pick a mood.");
    }
  }, [autoScanEnabled, cameraActive, showNotice, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      soundscapeEngine.pause();
    };
  }, [stopCamera]);

  // Extract anonymized frame metrics locally and analyze via Python backend
  const runMoodScan = useCallback(
    async (options?: { isAuto?: boolean }) => {
      if (analyzingRef.current) return;
      analyzingRef.current = true;
      setAnalyzing(true);
      const isAuto = Boolean(options?.isAuto);
      try {
        let metrics;
        const video = videoRef.current;
        if (cameraActive && video && video.readyState >= 2) {
          if (!canvasRef.current) {
            canvasRef.current = document.createElement("canvas");
            canvasRef.current.width = 48;
            canvasRef.current.height = 36;
          }
          const canvas = canvasRef.current;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const extracted = extractFrameMetricsFromRgba(
              imageData.data,
              canvas.width,
              canvas.height,
              prevLumaRef.current || undefined,
              new Date().getHours()
            );
            prevLumaRef.current = extracted.luma;
            metrics = extracted.metrics;
          }
        }

        if (!metrics) {
          if (isAuto) return;
          // Rotate across four realistic ambient feature profiles when camera is off
          const samples = [
            { brightness: 0.68, warmth: 0.70, motion: 0.12, symmetry: 0.90, contrast: 0.34, localHour: 11 }, // calm
            { brightness: 0.56, warmth: 0.30, motion: 0.66, symmetry: 0.42, contrast: 0.78, localHour: 15 }, // stressed
            { brightness: 0.18, warmth: 0.34, motion: 0.06, symmetry: 0.60, contrast: 0.18, localHour: 23 }, // emotionally_broken
            { brightness: 0.60, warmth: 0.48, motion: 0.05, symmetry: 0.94, contrast: 0.66, localHour: 10 }, // focused
          ];
          metrics = samples[scanIndexRef.current % samples.length];
          scanIndexRef.current += 1;
        }

        const result = await analyzeMoodMetrics(metrics, {
          record: true,
          source: isAuto ? "auto-camera" : cameraActive ? "camera" : "ambient-scan",
          note: isAuto
            ? "Auto 30s camera check-in"
            : cameraActive
              ? "Local Python 4-state scan"
              : "Ambient 4-state check-in",
        });
        const resolvedProfile = profiles[result.mood] || FALLBACK_PROFILES[result.mood];
        applyMoodProfile(result.mood, result.quote, result.confidence);
        setLastProbabilities(result.probabilities);
        setLastObservation(resolvedProfile.summary);
        if (result.entry) {
          setMoodHistory((prev) => [result.entry!, ...prev].slice(0, 100));
        }
        showNotice(
          isAuto
            ? `Auto-detected ${resolvedProfile.label} (${Math.round(result.confidence * 100)}%)`
            : `Detected ${resolvedProfile.label} (${Math.round(result.confidence * 100)}%)`
        );
      } catch {
        if (!isAuto) showNotice("Could not reach mood analyzer right now.");
      } finally {
        analyzingRef.current = false;
        setAnalyzing(false);
        if (cameraActive && autoScanEnabled) {
          setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
        }
      }
    },
    [applyMoodProfile, autoScanEnabled, cameraActive, profiles, showNotice]
  );

  // Hands-free 30-second countdown & auto-scan loop while camera is enabled
  useEffect(() => {
    if (!cameraActive || !autoScanEnabled) {
      setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
      return;
    }
    const id = window.setInterval(() => {
      setAutoScanSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoScanEnabled, cameraActive]);

  useEffect(() => {
    if (cameraActive && autoScanEnabled && autoScanSecondsLeft === 0) {
      setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
      void runMoodScan({ isAuto: true });
    }
  }, [autoScanEnabled, autoScanSecondsLeft, cameraActive, runMoodScan]);

  // Opt-in multimodal camera expression check across calm, stressed, emotionally_broken, focused
  const runCameraExpressionCheck = useCallback(async () => {
    const video = videoRef.current;
    if (!cameraActive || !video || video.readyState < 2) {
      showNotice("Enable Camera first to run facial expression detection.");
      return;
    }
    if (analyzingRef.current) return;
    analyzingRef.current = true;
    setAnalyzing(true);
    try {
      const snapCanvas = document.createElement("canvas");
      const maxW = 480;
      const scale = Math.min(1, maxW / (video.videoWidth || 640));
      snapCanvas.width = Math.round((video.videoWidth || 640) * scale);
      snapCanvas.height = Math.round((video.videoHeight || 480) * scale);
      const ctx = snapCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);
      const dataUrl = snapCanvas.toDataURL("image/jpeg", 0.72);
      const base64 = dataUrl.split(",")[1] || "";

      const result = await analyzeCameraExpression(base64, "image/jpeg");
      const resolvedProfile = profiles[result.mood] || FALLBACK_PROFILES[result.mood];
      applyMoodProfile(result.mood, result.quote, result.confidence);
      setLastProbabilities(result.probabilities);
      setLastObservation(result.observation || resolvedProfile.summary);
      if (result.entry) {
        setMoodHistory((prev) => [result.entry!, ...prev].slice(0, 100));
      }
      showNotice(`Expression check: ${resolvedProfile.label} (${Math.round(result.confidence * 100)}%)`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Expression check failed.");
    } finally {
      analyzingRef.current = false;
      setAnalyzing(false);
      if (cameraActive && autoScanEnabled) {
        setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
      }
    }
  }, [applyMoodProfile, autoScanEnabled, cameraActive, profiles, showNotice]);

  // Cycle curated quote or ask Gemini Helium for a tailored mirror reflection
  const handleRefreshQuote = useCallback(async () => {
    setReflecting(true);
    const nextEvent = events.find((e) => !e.completed);
    try {
      const res = await fetchPersonalizedReflection({
        mood,
        weatherSummary: weather ? `${weather.temp}°${weather.unit} ${weather.condition} in ${weather.city}` : "",
        nextEvent: nextEvent ? `${nextEvent.title} at ${nextEvent.time}` : "",
      });
      setQuote({ text: res.quote, author: res.author });
    } catch {
      // Fallback cleanly to next curated quote from Python profile
      const list = currentProfile.quotes;
      const idx = list.findIndex((q) => q.text === quote.text);
      setQuote(list[(idx + 1) % list.length]);
    } finally {
      setReflecting(false);
    }
  }, [currentProfile.quotes, events, mood, quote.text, weather]);

  // Music playback handlers
  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      soundscapeEngine.pause();
      setIsPlaying(false);
      showNotice("Soundscape paused");
    } else {
      soundscapeEngine.play(currentTrack, volume);
      setIsPlaying(true);
      showNotice(`Playing ${currentTrack.title}`);
    }
  }, [currentTrack, isPlaying, showNotice, volume]);

  const handleSelectTrack = useCallback(
    (id: string) => {
      setTrackId(id);
      const track = SOUND_TRACKS.find((t) => t.id === id);
      if (track) {
        soundscapeEngine.play(track, volume);
        setIsPlaying(true);
        showNotice(`Playing ${track.title}`);
      }
    },
    [showNotice, volume]
  );

  const handleStepTrack = useCallback(
    (dir: 1 | -1) => {
      handleSelectTrack(getNextTrackId(trackId, dir));
    },
    [handleSelectTrack, trackId]
  );

  const handleVolumeChange = useCallback((val: number) => {
    setVolume(val);
    soundscapeEngine.setVolume(val);
  }, []);

  // Weather city & unit updates
  const loadWeather = useCallback(
    async (params: { city?: string; unit?: "C" | "F"; lat?: number; lon?: number }) => {
      try {
        const res = await fetchWeather({
          city: params.city ?? weatherCity,
          unit: params.unit ?? weatherUnit,
          lat: params.lat,
          lon: params.lon,
        });
        setWeather(res.weather);
      } catch {
        showNotice("Unable to refresh weather.");
      }
    },
    [showNotice, weatherCity, weatherUnit]
  );

  const handleSelectCity = useCallback(
    (cityId: string) => {
      setWeatherCity(cityId);
      loadWeather({ city: cityId });
    },
    [loadWeather]
  );

  const handleUnitChange = useCallback(
    (unit: "C" | "F") => {
      setWeatherUnit(unit);
      loadWeather({ unit });
    },
    [loadWeather]
  );

  const handleUseGps = useCallback(() => {
    if (!navigator.geolocation) {
      showNotice("Geolocation is unavailable in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setWeatherCity("gps");
        loadWeather({
          city: "gps",
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      () => {
        showNotice("Location permission declined.");
      }
    );
  }, [loadWeather, showNotice]);

  // Calendar CRUD handlers
  const handleAddEvent = useCallback(
    async (payload: { title: string; time: string; category: string; location?: string }) => {
      const res = await addCalendarEvent(payload);
      setEvents((prev) =>
        [...prev, res.event].sort((a, b) => a.time.localeCompare(b.time))
      );
      showNotice(`Added “${res.event.title}”`);
    },
    [showNotice]
  );

  const handleToggleEvent = useCallback(async (id: number, completed: boolean) => {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, completed } : e)));
    try {
      await toggleCalendarEvent(id, completed);
    } catch {
      setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, completed: !completed } : e)));
    }
  }, []);

  const handleDeleteEvent = useCallback(async (id: number) => {
    const previous = events;
    setEvents((prev) => prev.filter((e) => e.id !== id));
    try {
      await deleteCalendarEvent(id);
    } catch {
      setEvents(previous);
    }
  }, [events]);

  const handleAddJournalEntry = useCallback(
    async (entryMood: MoodId, note: string) => {
      const res = await logManualMood(entryMood, note, "journal");
      setMoodHistory((prev) => [res.entry, ...prev].slice(0, 100));
      applyMoodProfile(entryMood, undefined, 0.94);
      showNotice(`Saved ${profiles[entryMood].label} journal check-in`);
    },
    [applyMoodProfile, profiles, showNotice]
  );

  const handleDeleteMoodEntry = useCallback(
    async (id: number) => {
      const previous = moodHistory;
      setMoodHistory((prev) => prev.filter((item) => item.id !== id));
      try {
        await deleteMoodEntry(id);
      } catch {
        setMoodHistory(previous);
        showNotice("Could not delete check-in.");
      }
    },
    [moodHistory, showNotice]
  );

  const handleClearMoodHistory = useCallback(async () => {
    try {
      await clearMoodHistory();
      setMoodHistory([]);
      showNotice("Mood history cleared");
    } catch {
      showNotice("Could not clear mood history.");
    }
  }, [showNotice]);

  // Live Voice API tool callbacks
  const handleLiveToolEvent = useCallback(
    (evt: LiveToolEvent) => {
      if (evt.name === "set_mirror_mood") {
        const parsed = findMoodId(String(evt.args.mood || ""));
        if (parsed) {
          handleSelectMood(parsed, String(evt.args.reason || "Updated by voice"));
        }
      } else if (evt.name === "control_soundscape") {
        const action = String(evt.args.action || "").toLowerCase();
        if (evt.args.trackId) {
          handleSelectTrack(String(evt.args.trackId));
        } else if (action === "play" && !isPlaying) {
          handleTogglePlay();
        } else if (action === "pause" && isPlaying) {
          handleTogglePlay();
        } else if (action === "next") {
          handleStepTrack(1);
        } else if (action === "prev") {
          handleStepTrack(-1);
        }
      } else if (evt.name === "adjust_lighting") {
        const nextB = Number(evt.args.brightness);
        if (Number.isFinite(nextB)) {
          setBrightness(Math.max(15, Math.min(100, Math.round(nextB))));
          showNotice(`Brightness set to ${Math.round(nextB)}%`);
        }
      } else if (evt.name === "add_calendar_event") {
        const created = (evt.result as { event?: CalendarEvent } | undefined)?.event;
        if (created) {
          setEvents((prev) =>
            [...prev, created].sort((a, b) => a.time.localeCompare(b.time))
          );
          showNotice(`Added “${created.title}” at ${created.time}`);
        }
      }
    },
    [handleSelectMood, handleSelectTrack, handleStepTrack, handleTogglePlay, isPlaying, showNotice]
  );

  const weatherSummary = weather
    ? `${weather.temp}°${weather.unit} ${weather.condition} in ${weather.city}`
    : "";
  const scheduleSummary = events
    .filter((e) => !e.completed)
    .slice(0, 4)
    .map((e) => `${e.time} ${e.title}`)
    .join("; ");

  const liveVoice = useLiveVoice({
    mood: currentProfile.label,
    weatherSummary,
    scheduleSummary,
    voiceName,
    onToolEvent: handleLiveToolEvent,
  });

  const { hours, minutes, dateLine, greeting } = formatMirrorTime(now);
  const nextEvent = events.find((e) => !e.completed);

  const togglePanel = (panel: OpenPanel) => {
    setOpenPanel((prev) => (prev === panel ? "none" : panel));
  };

  return (
    <div
      className="relative flex h-screen min-h-[680px] w-full flex-col overflow-hidden bg-[#06070A] text-[#F1F3F5]"
      data-mood={mood}
      data-kelvin={currentProfile.lighting.kelvin}
    >
      <MirrorBackdrop
        mood={mood}
        glowRgb={currentProfile.lighting.rgb}
        brightness={brightness}
        cameraActive={cameraActive}
        cameraOpacity={cameraOpacity}
        videoRef={videoRef}
        voiceLive={liveVoice.status === "live"}
        voiceSpeaking={liveVoice.speaking}
        audioLevel={liveVoice.audioLevel}
        hideAmbientRing={breathingOpen}
      />

      {/* Top Mirror Corner HUD */}
      <header className="relative z-10 flex items-start justify-between gap-3 px-6 pt-7 md:px-12 md:pt-10">
        <div className="min-w-0">
          <div className="flex items-baseline font-mono-tabular text-4xl sm:text-5xl md:text-[56px] font-normal tracking-tight text-white leading-none">
            <span>{hours}</span>
            <span className="text-white/40 mx-[-2px]">:</span>
            <span>{minutes}</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 md:gap-2 text-xs md:text-[13px] text-white/65 whitespace-nowrap">
            <span>Lumina</span>
            <span aria-hidden="true" className="hidden sm:inline text-white/30">·</span>
            <span className="hidden sm:inline">{greeting}</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span>{dateLine}</span>
          </div>
        </div>

        <WeatherWidget
          weather={weather}
          onOpenWeather={() => {
            setOpenPanel("none");
            setDrawerTab("weather");
            setDrawerOpen(true);
          }}
        />
      </header>

      {/* Center Mirror Reflection Space & Living Quote */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-end px-6 pb-6 md:pb-10 text-center overflow-y-auto mirror-scroll">
        {/* Quiet floating status notice */}
        {(statusNotice || cameraNotice) && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 text-xs text-white/75 tracking-wide transition-opacity"
          >
            {cameraNotice || statusNotice}
          </div>
        )}

        {/* Guided breathing ring (auto-activates for stressed / emotionally_broken) */}
        <BreathingRing
          mood={mood}
          accentHex={currentProfile.lighting.hex}
          glowRgb={currentProfile.lighting.rgb}
          isOpen={breathingOpen}
          onClose={() => setBreathingOpen(false)}
        />

        {/* Mood-responsive editorial quote */}
        <div className="max-w-2xl">
          <p className="font-display text-2xl sm:text-3xl md:text-[34px] italic font-normal leading-snug text-white/95 [text-wrap:balance]">
            “{quote.text}”
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-white/55">
            <span>{quote.author}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <button
              type="button"
              onClick={handleRefreshQuote}
              disabled={reflecting}
              className="inline-flex items-center gap-1 text-white/65 hover:text-white transition-colors"
            >
              <RefreshCw className={`h-3 w-3 ${reflecting ? "animate-spin" : ""}`} />
              <span>{reflecting ? "Refreshing..." : "New reflection"}</span>
            </button>
          </div>
        </div>

        {/* Unboxed mood, lighting & next event readout */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-white/60">
          <span className="font-medium text-white/90">{currentProfile.label}</span>
          {lastConfidence !== null && (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="font-mono-tabular">{Math.round(lastConfidence * 100)}% match</span>
            </>
          )}
          <span aria-hidden="true" className="text-white/25">·</span>
          <span>
            {currentProfile.lighting.name}{" "}
            <span className="font-mono-tabular">{currentProfile.lighting.kelvin}K</span>
          </span>
          {nextEvent && (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <button
                type="button"
                onClick={() => {
                  setOpenPanel("none");
                  setDrawerTab("schedule");
                  setDrawerOpen(true);
                }}
                className="text-white/70 hover:text-white transition-colors"
              >
                Next: <span className="tabular-nums font-medium">{nextEvent.time}</span> {nextEvent.title}
              </button>
            </>
          )}
          {!breathingOpen && (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <button
                type="button"
                onClick={() => setBreathingOpen(true)}
                className="inline-flex items-center gap-1 text-white/70 hover:text-white transition-colors"
              >
                <Wind className="h-3 w-3" />
                <span>Guide breath</span>
              </button>
            </>
          )}
          {cameraActive && (
            <>
              <span aria-hidden="true" className="text-white/25">·</span>
              <button
                type="button"
                onClick={() => {
                  setAutoScanEnabled((v) => {
                    const next = !v;
                    setAutoScanSecondsLeft(AUTO_SCAN_INTERVAL_SEC);
                    showNotice(next ? `Auto-scan resumed (${AUTO_SCAN_INTERVAL_SEC}s)` : "Auto-scan paused");
                    return next;
                  });
                }}
                aria-pressed={autoScanEnabled}
                className="font-mono-tabular text-white/70 hover:text-white transition-colors"
              >
                {autoScanEnabled ? `Auto-scan ${autoScanSecondsLeft}s` : "Auto-scan paused"}
              </button>
            </>
          )}
        </div>

        {/* Gentle grounding note when feeling emotionally broken */}
        {mood === "emotionally_broken" && (
          <div className="mt-3 max-w-lg text-xs text-[#F2D5C9]/90 leading-relaxed [text-wrap:balance]">
            <span>
              If things feel heavy right now,{" "}
            </span>
            <button
              type="button"
              onClick={() => setOpenPanel("voice")}
              className="underline underline-offset-4 hover:text-white transition-colors"
            >
              talk gently with Lumina
            </button>
            <span> or reach out to someone you trust.</span>
          </div>
        )}

        {/* 4-state scan breakdown (shown after running Scan mood or Expression check) */}
        {lastProbabilities && (
          <div
            data-testid="mood-probabilities"
            className="mt-4 w-full max-w-xl grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-left"
          >
            {MOOD_ORDER.map((id) => {
              const p = profiles[id] || FALLBACK_PROFILES[id];
              const pct = Math.round((lastProbabilities[id] ?? 0) * 100);
              const isWinner = id === mood;
              return (
                <div key={id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className={isWinner ? "text-white font-medium truncate" : "text-white/55 truncate"}>
                      {id === "emotionally_broken" ? "Emot. Broken" : p.label}
                    </span>
                    <span className="font-mono-tabular text-white/70 shrink-0">{pct}%</span>
                  </div>
                  <div className="h-[2px] w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${Math.max(2, pct)}%`,
                        backgroundColor: isWinner ? p.lighting.hex : "rgba(255,255,255,0.32)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {lastObservation && (
              <p className="col-span-2 sm:col-span-4 mt-1 text-center text-[11px] text-white/45">
                {lastObservation}
              </p>
            )}
          </div>
        )}

        {/* Subtle interactive 4-state mood selector row */}
        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-md p-1"
          role="group"
          aria-label="Mood presets"
        >
          {MOOD_ORDER.map((id) => {
            const p = profiles[id] || FALLBACK_PROFILES[id];
            const active = id === mood;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectMood(id)}
                className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white/15 text-white"
                    : "text-white/55 hover:text-white/90 hover:bg-white/[0.05]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={cameraActive ? runCameraExpressionCheck : () => void runMoodScan()}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white/85 hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ScanFace className="h-3.5 w-3.5" />
            <span>
              {analyzing
                ? "Checking..."
                : cameraActive
                  ? "Check expression"
                  : "Scan mood"}
            </span>
          </button>
        </div>
      </main>

      {/* Bottom Minimal Mirror Control Dock */}
      <footer className="relative z-20 flex items-center justify-center px-3 pb-6 md:pb-8">
        <nav
          aria-label="Mirror controls"
          className="flex items-center gap-0.5 sm:gap-1 rounded-2xl border border-white/12 bg-[#0B0D12]/80 backdrop-blur-xl px-1.5 sm:px-2 py-1.5 max-w-full"
        >
          <button
            type="button"
            onClick={toggleCamera}
            aria-pressed={cameraActive}
            aria-label={cameraActive ? "Pause camera" : "Enable camera"}
            className={`inline-flex items-center gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraActive
                ? "bg-white/14 text-white"
                : "text-white/70 hover:text-white hover:bg-white/[0.06]"
            }`}
          >
            {cameraActive ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
            <span className="hidden sm:inline">{cameraActive ? "Camera On" : "Camera"}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel("lighting")}
            aria-expanded={openPanel === "lighting"}
            aria-label="Lighting controls"
            className={`inline-flex items-center gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              openPanel === "lighting"
                ? "bg-white/14 text-white"
                : "text-white/70 hover:text-white hover:bg-white/[0.06]"
            }`}
          >
            <Sun className="h-4 w-4" />
            <span className="hidden sm:inline">Lighting</span>
          </button>

          {/* Primary voice conversation action */}
          <button
            type="button"
            onClick={() => togglePanel("voice")}
            aria-expanded={openPanel === "voice"}
            className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              openPanel === "voice" || liveVoice.status === "live"
                ? "bg-white text-[#06070A]"
                : "bg-white/90 text-[#06070A] hover:bg-white"
            }`}
          >
            <Mic className="h-4 w-4" />
            <span className="sm:hidden">{liveVoice.status === "live" ? "Live" : "Voice"}</span>
            <span className="hidden sm:inline">{liveVoice.status === "live" ? "Voice Live" : "Talk to Mirror"}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel("music")}
            aria-expanded={openPanel === "music"}
            aria-label="Ambient soundscape controls"
            className={`inline-flex items-center gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              openPanel === "music" || isPlaying
                ? "bg-white/14 text-white"
                : "text-white/70 hover:text-white hover:bg-white/[0.06]"
            }`}
          >
            <Music className="h-4 w-4" />
            <span className="hidden sm:inline">{isPlaying ? "Playing" : "Sound"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenPanel("none");
              setDrawerTab("moods");
              setDrawerOpen(true);
            }}
            aria-label="Open mood trends and journal"
            className="inline-flex items-center gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white/70 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
          >
            <Activity className="h-4 w-4" />
            <span className="hidden sm:inline">Mood Log</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenPanel("none");
              setDrawerTab("schedule");
              setDrawerOpen(true);
            }}
            aria-label="Open schedule"
            className="inline-flex items-center gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white/70 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarDays className="h-4 w-4" />
            <span className="hidden sm:inline">Schedule</span>
          </button>
        </nav>
      </footer>

      {/* Popovers & Slide-over Companion Drawer */}
      <MusicPopover
        isOpen={openPanel === "music"}
        onClose={() => setOpenPanel("none")}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        volume={volume}
        autoMatch={autoMatchMusic}
        onTogglePlay={handleTogglePlay}
        onSelectTrack={handleSelectTrack}
        onStepTrack={handleStepTrack}
        onVolumeChange={handleVolumeChange}
        onToggleAutoMatch={() => setAutoMatchMusic((v) => !v)}
      />

      <LightingPopover
        isOpen={openPanel === "lighting"}
        onClose={() => setOpenPanel("none")}
        profiles={profiles}
        activeMood={mood}
        brightness={brightness}
        autoAdapt={autoAdaptLight}
        cameraOpacity={cameraOpacity}
        onBrightnessChange={(val) => setBrightness(val)}
        onCameraOpacityChange={(val) => setCameraOpacity(val)}
        onToggleAutoAdapt={() => setAutoAdaptLight((v) => !v)}
        onSelectMood={(m) => handleSelectMood(m)}
      />

      <VoiceDrawer
        isOpen={openPanel === "voice"}
        onClose={() => setOpenPanel("none")}
        status={liveVoice.status}
        error={liveVoice.error}
        muted={liveVoice.muted}
        speaking={liveVoice.speaking}
        audioLevel={liveVoice.audioLevel}
        voiceName={voiceName}
        transcript={liveVoice.transcript}
        onVoiceNameChange={setVoiceName}
        onConnect={liveVoice.connect}
        onDisconnect={liveVoice.disconnect}
        onToggleMute={liveVoice.toggleMute}
        onSendText={liveVoice.sendText}
        onClearTranscript={liveVoice.clearTranscript}
      />

      <ScheduleDrawer
        isOpen={drawerOpen}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        events={events}
        moodHistory={moodHistory}
        profiles={profiles}
        weather={weather}
        cities={cities}
        weatherUnit={weatherUnit}
        activeMood={mood}
        onAddEvent={handleAddEvent}
        onToggleEvent={handleToggleEvent}
        onDeleteEvent={handleDeleteEvent}
        onAddJournalEntry={handleAddJournalEntry}
        onDeleteMoodEntry={handleDeleteMoodEntry}
        onClearMoodHistory={handleClearMoodHistory}
        onSelectCity={handleSelectCity}
        onUseGps={handleUseGps}
        onUnitChange={handleUnitChange}
      />
    </div>
  );
}
