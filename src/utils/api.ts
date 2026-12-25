import type {
  CalendarEvent,
  CityOption,
  FrameMetrics,
  MoodAnalysisResult,
  MoodHistoryEntry,
  MoodId,
  MoodProfile,
  WeatherData,
} from "../types/mirror";

export interface MirrorContextPayload {
  profiles: Record<MoodId, MoodProfile>;
  history: MoodHistoryEntry[];
  latestMood: MoodId;
  events: CalendarEvent[];
  weather: WeatherData;
  cities: CityOption[];
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchMirrorContext(city = "san-francisco", unit: "C" | "F" = "C") {
  const res = await fetch(`/api/py/context?city=${encodeURIComponent(city)}&unit=${unit}`);
  return handleJson<MirrorContextPayload>(res);
}

export async function fetchWeather(params: {
  city?: string;
  unit?: "C" | "F";
  lat?: number;
  lon?: number;
}) {
  const qs = new URLSearchParams();
  qs.set("city", params.city || "san-francisco");
  qs.set("unit", params.unit || "C");
  if (params.lat !== undefined && params.lon !== undefined) {
    qs.set("lat", String(params.lat));
    qs.set("lon", String(params.lon));
  }
  const res = await fetch(`/api/py/weather?${qs.toString()}`);
  return handleJson<{ weather: WeatherData; cities: CityOption[] }>(res);
}

export async function analyzeMoodMetrics(
  metrics: FrameMetrics,
  options?: { record?: boolean; source?: string; note?: string }
) {
  const res = await fetch("/api/py/mood/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...metrics,
      record: options?.record ?? true,
      source: options?.source ?? "camera",
      note: options?.note ?? "Local camera scan",
    }),
  });
  return handleJson<MoodAnalysisResult>(res);
}

export async function logManualMood(
  mood: MoodId,
  note = "Selected on mirror",
  source: "manual" | "journal" = "manual"
) {
  const presets: Record<MoodId, { valence: number; arousal: number }> = {
    calm: { valence: 0.74, arousal: 0.32 },
    stressed: { valence: 0.34, arousal: 0.78 },
    emotionally_broken: { valence: 0.22, arousal: 0.24 },
    focused: { valence: 0.62, arousal: 0.56 },
  };
  const res = await fetch("/api/py/mood/log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mood,
      confidence: 0.94,
      valence: presets[mood].valence,
      arousal: presets[mood].arousal,
      source,
      note,
    }),
  });
  return handleJson<{ entry: MoodHistoryEntry; profile: MoodProfile }>(res);
}

export async function analyzeCameraExpression(imageBase64: string, mimeType = "image/jpeg") {
  const res = await fetch("/api/mirror/analyze-expression", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  return handleJson<MoodAnalysisResult>(res);
}

export async function fetchMoodHistory(limit = 100) {
  const res = await fetch(`/api/py/mood/history?limit=${limit}`);
  return handleJson<{ history: MoodHistoryEntry[] }>(res);
}

export async function clearMoodHistory() {
  const res = await fetch("/api/py/mood/history", { method: "DELETE" });
  return handleJson<{ ok: boolean }>(res);
}

export async function deleteMoodEntry(id: number) {
  const res = await fetch(`/api/py/mood/history/${id}`, { method: "DELETE" });
  return handleJson<{ ok: boolean; deletedId: number }>(res);
}

export async function addCalendarEvent(payload: {
  title: string;
  time: string;
  category: string;
  location?: string;
  notes?: string;
}) {
  const res = await fetch("/api/py/calendar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<{ event: CalendarEvent }>(res);
}

export async function toggleCalendarEvent(id: number, completed: boolean) {
  const res = await fetch(`/api/py/calendar/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ completed }),
  });
  return handleJson<{ ok: boolean; id: number; completed: boolean }>(res);
}

export async function deleteCalendarEvent(id: number) {
  const res = await fetch(`/api/py/calendar/${id}`, { method: "DELETE" });
  return handleJson<{ ok: boolean; deletedId: number }>(res);
}

export async function fetchPersonalizedReflection(payload: {
  mood: MoodId;
  weatherSummary?: string;
  nextEvent?: string;
}) {
  const res = await fetch("/api/mirror/reflect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<{ quote: string; author: string }>(res);
}
