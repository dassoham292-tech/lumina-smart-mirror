/**
 * Built-in Node.js mirror backend fallback used ONLY when the Python 3.11
 * subprocess (`backend/app.py`) is unavailable (for example, in slim Node-only
 * Cloud Run deployment images without python3 installed).
 */

type MoodId = "calm" | "stressed" | "emotionally_broken" | "focused";

interface QuoteItem {
  text: string;
  author: string;
}

interface MoodProfile {
  id: MoodId;
  label: string;
  summary: string;
  lighting: {
    name: string;
    kelvin: number;
    hex: string;
    rgb: string;
    recommendedBrightness: number;
    description: string;
  };
  trackId: string;
  breathCadence: string;
  quotes: QuoteItem[];
}

interface MoodEntry {
  id: number;
  mood: MoodId;
  confidence: number;
  valence: number;
  arousal: number;
  source: string;
  note: string;
  lightingKelvin: number;
  createdAt: string;
}

interface CalendarItem {
  id: number;
  title: string;
  time: string;
  category: string;
  location: string;
  notes: string;
  completed: boolean;
  createdAt: string;
}

const MOOD_PROFILES: Record<MoodId, MoodProfile> = {
  calm: {
    id: "calm",
    label: "Calm",
    summary: "Balanced presence with steady posture, soft brow, and unhurried energy.",
    lighting: {
      name: "Coastal Mist",
      kelvin: 5200,
      hex: "#8FB8C8",
      rgb: "143, 184, 200",
      recommendedBrightness: 66,
      description: "Soft blue-silver perimeter diffusion to sustain stillness.",
    },
    trackId: "mist-horizon",
    breathCadence: "4s in · 6s out",
    quotes: [
      {
        text: "Nothing in nature blooms all year; stillness is where clarity returns.",
        author: "Lumina Reflection",
      },
      {
        text: "Almost everything will work again if you unplug it for a few minutes, including you.",
        author: "Anne Lamott",
      },
      {
        text: "Quiet the mind, and the next honest step reveals itself on its own.",
        author: "Lumina Reflection",
      },
    ],
  },
  stressed: {
    id: "stressed",
    label: "Stressed",
    summary: "Elevated motion cadence, visual tension, or rushed pacing suggesting overload.",
    lighting: {
      name: "Eucalyptus Dusk",
      kelvin: 4000,
      hex: "#88B09A",
      rgb: "136, 176, 154",
      recommendedBrightness: 52,
      description: "Low-glare sage diffusion tuned to ease nervous-system tension.",
    },
    trackId: "moss-rain",
    breathCadence: "4s in · 7s hold · 8s out",
    quotes: [
      {
        text: "Drop your shoulders, unclench your jaw, and give this single breath your full attention.",
        author: "Lumina Reflection",
      },
      {
        text: "You do not have to carry every tomorrow inside the next ten minutes.",
        author: "Lumina Reflection",
      },
      {
        text: "Slow is smooth, and smooth leaves room to think clearly again.",
        author: "Grounding Maxim",
      },
    ],
  },
  emotionally_broken: {
    id: "emotionally_broken",
    label: "Emotionally Broken",
    summary: "Heavy low energy, withdrawn posture, or deep emotional fatigue calling for gentle warmth.",
    lighting: {
      name: "Ember Sanctuary",
      kelvin: 2700,
      hex: "#D48C70",
      rgb: "212, 140, 112",
      recommendedBrightness: 42,
      description: "Soft, low-intensity candlelight warmth offering calm shelter and zero glare.",
    },
    trackId: "gentle-shelter",
    breathCadence: "5s in · 7s out",
    quotes: [
      {
        text: "You do not have to pretend to be strong in front of this mirror. Tonight, simply breathing through the ache is enough.",
        author: "Lumina Reflection",
      },
      {
        text: "Grief and exhaustion are not signs that you are failing; they are proof that you carried something heavy for too long.",
        author: "Lumina Reflection",
      },
      {
        text: "Take this hour one gentle minute at a time, and let someone who cares sit near you if you can.",
        author: "Lumina Reflection",
      },
    ],
  },
  focused: {
    id: "focused",
    label: "Focused",
    summary: "Steady gaze, centered posture, minimal movement, and composed concentration.",
    lighting: {
      name: "Nordic Alabaster",
      kelvin: 6200,
      hex: "#9BB1E6",
      rgb: "155, 177, 230",
      recommendedBrightness: 78,
      description: "Crisp cool-white optical rim supporting sustained deep work.",
    },
    trackId: "clear-pulse",
    breathCadence: "4s in · 4s hold · 4s out",
    quotes: [
      {
        text: "Clarity comes from subtraction. Keep only the task directly in front of you.",
        author: "Lumina Reflection",
      },
      {
        text: "It is not enough to be busy; the question is, what are we busy about?",
        author: "Henry David Thoreau",
      },
      {
        text: "Single-threaded attention turns an ordinary hour into rare craft.",
        author: "Lumina Reflection",
      },
    ],
  },
};

const PRESET_CITIES: Record<
  string,
  {
    id: string;
    name: string;
    region: string;
    lat: number;
    lon: number;
    fallbackTempC: number;
    fallbackHighC: number;
    fallbackLowC: number;
    fallbackHumidity: number;
    fallbackWindKmh: number;
    fallbackCondition: string;
    fallbackCode: number;
  }
> = {
  "san-francisco": {
    id: "san-francisco",
    name: "San Francisco",
    region: "CA",
    lat: 37.7749,
    lon: -122.4194,
    fallbackTempC: 14,
    fallbackHighC: 17,
    fallbackLowC: 10,
    fallbackHumidity: 72,
    fallbackWindKmh: 16,
    fallbackCondition: "Coastal Clouds",
    fallbackCode: 2,
  },
  tokyo: {
    id: "tokyo",
    name: "Tokyo",
    region: "JP",
    lat: 35.6762,
    lon: 139.6503,
    fallbackTempC: 11,
    fallbackHighC: 14,
    fallbackLowC: 6,
    fallbackHumidity: 54,
    fallbackWindKmh: 12,
    fallbackCondition: "Clear Sky",
    fallbackCode: 0,
  },
  london: {
    id: "london",
    name: "London",
    region: "UK",
    lat: 51.5072,
    lon: -0.1276,
    fallbackTempC: 8,
    fallbackHighC: 10,
    fallbackLowC: 5,
    fallbackHumidity: 81,
    fallbackWindKmh: 19,
    fallbackCondition: "Light Drizzle",
    fallbackCode: 51,
  },
  "new-york": {
    id: "new-york",
    name: "New York",
    region: "NY",
    lat: 40.7128,
    lon: -74.006,
    fallbackTempC: 6,
    fallbackHighC: 9,
    fallbackLowC: 2,
    fallbackHumidity: 61,
    fallbackWindKmh: 18,
    fallbackCondition: "Partly Cloudy",
    fallbackCode: 1,
  },
  bengaluru: {
    id: "bengaluru",
    name: "Bengaluru",
    region: "IN",
    lat: 12.9716,
    lon: 77.5946,
    fallbackTempC: 24,
    fallbackHighC: 28,
    fallbackLowC: 17,
    fallbackHumidity: 48,
    fallbackWindKmh: 10,
    fallbackCondition: "Mostly Clear",
    fallbackCode: 1,
  },
};

const WMO_LABELS: Record<number, string> = {
  0: "Clear Sky",
  1: "Mostly Clear",
  2: "Partly Cloudy",
  3: "Overcast",
  45: "Morning Fog",
  48: "Depositing Rime Fog",
  51: "Light Drizzle",
  53: "Moderate Drizzle",
  55: "Dense Drizzle",
  61: "Light Rain",
  63: "Moderate Rain",
  65: "Heavy Rain",
  71: "Light Snow",
  73: "Snowfall",
  75: "Heavy Snow",
  80: "Passing Showers",
  81: "Rain Showers",
  82: "Heavy Showers",
  95: "Thunderstorm",
};

const now = Date.now();
let nextEventId = 6;

const eventsStore: CalendarItem[] = [
  {
    id: 1,
    title: "Morning sunlight & stretch",
    time: "08:00",
    category: "Wellness",
    location: "Living room",
    notes: "10 min mobility before screens",
    completed: true,
    createdAt: new Date(now).toISOString(),
  },
  {
    id: 2,
    title: "Product design critique",
    time: "10:30",
    category: "Work",
    location: "Studio Room B",
    notes: "Walk through adaptive mirror optics",
    completed: false,
    createdAt: new Date(now).toISOString(),
  },
  {
    id: 3,
    title: "Deep focus writing block",
    time: "13:30",
    category: "Focus",
    location: "Home desk",
    notes: "Keep notifications paused",
    completed: false,
    createdAt: new Date(now).toISOString(),
  },
  {
    id: 4,
    title: "Coffee with Elena",
    time: "16:15",
    category: "Personal",
    location: "Tartine Manufactory",
    notes: "Catch up on winter travel plans",
    completed: false,
    createdAt: new Date(now).toISOString(),
  },
  {
    id: 5,
    title: "Evening wind-down reading",
    time: "21:30",
    category: "Wellness",
    location: "Bedroom",
    notes: "Switch lighting to ember sanctuary",
    completed: false,
    createdAt: new Date(now).toISOString(),
  },
];

const DAY_MS = 24 * 3600_000;
let nextMoodId = 11;

const moodStore: MoodEntry[] = [
  {
    id: 10,
    mood: "calm",
    confidence: 0.86,
    valence: 0.74,
    arousal: 0.34,
    source: "camera",
    note: "Balanced baseline",
    lightingKelvin: 5200,
    createdAt: new Date(now).toISOString(),
  },
  {
    id: 9,
    mood: "focused",
    confidence: 0.82,
    valence: 0.62,
    arousal: 0.56,
    source: "manual",
    note: "Settled into work block",
    lightingKelvin: 6200,
    createdAt: new Date(now - 3600_000).toISOString(),
  },
  {
    id: 8,
    mood: "calm",
    confidence: 0.81,
    valence: 0.7,
    arousal: 0.34,
    source: "journal",
    note: "Breathing reset brought my shoulders down.",
    lightingKelvin: 5200,
    createdAt: new Date(now - DAY_MS - 2 * 3600_000).toISOString(),
  },
  {
    id: 7,
    mood: "stressed",
    confidence: 0.76,
    valence: 0.34,
    arousal: 0.74,
    source: "auto-camera",
    note: "Tight deadline crunch",
    lightingKelvin: 4000,
    createdAt: new Date(now - DAY_MS - 6 * 3600_000).toISOString(),
  },
  {
    id: 6,
    mood: "emotionally_broken",
    confidence: 0.72,
    valence: 0.24,
    arousal: 0.22,
    source: "journal",
    note: "Felt drained after a hard conversation. Needed quiet warmth.",
    lightingKelvin: 2700,
    createdAt: new Date(now - 2 * DAY_MS - 5 * 3600_000).toISOString(),
  },
  {
    id: 5,
    mood: "calm",
    confidence: 0.88,
    valence: 0.78,
    arousal: 0.3,
    source: "journal",
    note: "Finished early and cooked dinner without rushing.",
    lightingKelvin: 5200,
    createdAt: new Date(now - 3 * DAY_MS - 6 * 3600_000).toISOString(),
  },
  {
    id: 4,
    mood: "focused",
    confidence: 0.82,
    valence: 0.64,
    arousal: 0.56,
    source: "camera",
    note: "Deep design session",
    lightingKelvin: 6200,
    createdAt: new Date(now - 4 * DAY_MS - 4 * 3600_000).toISOString(),
  },
  {
    id: 3,
    mood: "stressed",
    confidence: 0.74,
    valence: 0.36,
    arousal: 0.76,
    source: "auto-camera",
    note: "Back-to-back afternoon meetings",
    lightingKelvin: 4000,
    createdAt: new Date(now - 5 * DAY_MS - 2 * 3600_000).toISOString(),
  },
  {
    id: 2,
    mood: "calm",
    confidence: 0.86,
    valence: 0.74,
    arousal: 0.32,
    source: "journal",
    note: "Morning walk before opening laptop helped keep things steady.",
    lightingKelvin: 5200,
    createdAt: new Date(now - 5 * DAY_MS - 5 * 3600_000).toISOString(),
  },
  {
    id: 1,
    mood: "focused",
    confidence: 0.84,
    valence: 0.66,
    arousal: 0.54,
    source: "manual",
    note: "Clear start to the week",
    lightingKelvin: 6200,
    createdAt: new Date(now - 6 * DAY_MS - 3 * 3600_000).toISOString(),
  },
];

function clamp(v: number, low = 0, high = 1): number {
  return Math.max(low, Math.min(high, v));
}

function normalizeMood(raw: string): MoodId {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (cleaned === "calm" || cleaned === "stressed" || cleaned === "emotionally_broken" || cleaned === "focused") {
    return cleaned;
  }
  if (cleaned === "tired") return "emotionally_broken";
  return "calm";
}

function scoreMood(body: Record<string, unknown>) {
  const brightness = clamp(Number(body.brightness ?? 0.52));
  const warmth = clamp(Number(body.warmth ?? 0.5));
  const motion = clamp(Number(body.motion ?? 0.14));
  const symmetry = clamp(Number(body.symmetry ?? 0.76));
  const contrast = clamp(Number(body.contrast ?? 0.42));
  const hour = Number(body.localHour ?? new Date().getHours());

  const valence = clamp(0.32 * brightness + 0.26 * warmth + 0.24 * symmetry + 0.18 * (1 - Math.abs(motion - 0.14)));
  let arousal = clamp(0.48 * motion + 0.32 * contrast + 0.2 * brightness);
  if (hour >= 22 || hour <= 5) {
    arousal = clamp(arousal - 0.1);
  }

  const raw: Record<MoodId, number> = {
    calm: 1.4 * (1 - Math.abs(valence - 0.68)) + 1.15 * (1 - Math.abs(arousal - 0.3)) + 0.45 * symmetry + 0.3 * warmth,
    stressed: 1.7 * motion + 0.95 * (1 - symmetry) + 0.75 * contrast + 0.35 * arousal + 0.25 * (1 - warmth),
    emotionally_broken:
      1.55 * (1 - brightness) +
      1.35 * (1 - valence) +
      1.05 * (1 - arousal) +
      0.45 * (1 - contrast) +
      (hour >= 22 || hour <= 5 ? 0.3 : 0),
    focused: 1.35 * symmetry + 1.1 * contrast + 1.0 * (1 - Math.min(motion * 2.4, 1)) + 0.55 * (1 - Math.abs(brightness - 0.58)),
  };

  const maxS = Math.max(...Object.values(raw));
  const exps: Record<MoodId, number> = {
    calm: Math.exp((raw.calm - maxS) * 2.2),
    stressed: Math.exp((raw.stressed - maxS) * 2.2),
    emotionally_broken: Math.exp((raw.emotionally_broken - maxS) * 2.2),
    focused: Math.exp((raw.focused - maxS) * 2.2),
  };
  const total = exps.calm + exps.stressed + exps.emotionally_broken + exps.focused || 1;
  const probabilities: Record<MoodId, number> = {
    calm: Number((exps.calm / total).toFixed(3)),
    stressed: Number((exps.stressed / total).toFixed(3)),
    emotionally_broken: Number((exps.emotionally_broken / total).toFixed(3)),
    focused: Number((exps.focused / total).toFixed(3)),
  };

  const ranked = (Object.entries(probabilities) as Array<[MoodId, number]>).sort((a, b) => b[1] - a[1]);
  const [mood, confidence] = ranked[0];
  const profile = MOOD_PROFILES[mood];
  const quoteIdx = Math.floor(Date.now() / 20_000) % profile.quotes.length;

  return {
    mood,
    confidence: Number(confidence.toFixed(3)),
    valence: Number(valence.toFixed(3)),
    arousal: Number(arousal.toFixed(3)),
    probabilities,
    profile,
    quote: profile.quotes[quoteIdx],
    analyzedAt: new Date().toISOString(),
  };
}

export function fallbackLogMood(input: {
  mood: string;
  confidence?: number;
  valence?: number;
  arousal?: number;
  source?: string;
  note?: string;
}): MoodEntry {
  const safeMood = normalizeMood(input.mood);
  const entry: MoodEntry = {
    id: nextMoodId++,
    mood: safeMood,
    confidence: Number(clamp(Number(input.confidence ?? 0.92)).toFixed(3)),
    valence: Number(clamp(Number(input.valence ?? 0.65)).toFixed(3)),
    arousal: Number(clamp(Number(input.arousal ?? 0.45)).toFixed(3)),
    source: String(input.source ?? "manual").slice(0, 32),
    note: String(input.note ?? "").slice(0, 400),
    lightingKelvin: MOOD_PROFILES[safeMood].lighting.kelvin,
    createdAt: new Date().toISOString(),
  };
  moodStore.unshift(entry);
  if (moodStore.length > 150) moodStore.pop();
  return entry;
}

export function fallbackAddCalendarEvent(input: {
  title: string;
  time: string;
  category?: string;
  location?: string;
  notes?: string;
}): CalendarItem {
  const event: CalendarItem = {
    id: nextEventId++,
    title: input.title.trim().slice(0, 120),
    time: input.time.trim().slice(0, 16),
    category: (input.category || "Personal").trim().slice(0, 40) || "Personal",
    location: (input.location || "").trim().slice(0, 120),
    notes: (input.notes || "").trim().slice(0, 300),
    completed: false,
    createdAt: new Date().toISOString(),
  };
  eventsStore.push(event);
  eventsStore.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
  return event;
}

async function fetchWeatherFallback(cityId: string, unit: string, lat?: number, lon?: number) {
  const preset = PRESET_CITIES[cityId] || PRESET_CITIES["san-francisco"];
  const useLat = Number.isFinite(lat) ? Number(lat) : preset.lat;
  const useLon = Number.isFinite(lon) ? Number(lon) : preset.lon;
  const isF = unit.toUpperCase() === "F";
  const conv = (c: number) => Math.round(isF ? (c * 9) / 5 + 32 : c);
  const cityLabel = Number.isFinite(lat) && Number.isFinite(lon) && cityId === "gps" ? "Current Location" : preset.name;
  const regionLabel = cityLabel === "Current Location" ? "" : preset.region;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${useLat}&longitude=${useLon}` +
      "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m" +
      "&daily=temperature_2m_max,temperature_2m_min&timezone=auto";
    const resp = await fetch(url, {
      headers: { "User-Agent": "LuminaSmartMirror/1.0" },
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) throw new Error("Weather fetch failed");
    const payload = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
      };
    };
    const current = payload.current ?? {};
    const daily = payload.daily ?? {};
    const code = Number(current.weather_code ?? 0);
    const tempC = Number(current.temperature_2m ?? preset.fallbackTempC);
    const highC = Number(daily.temperature_2m_max?.[0] ?? tempC + 2);
    const lowC = Number(daily.temperature_2m_min?.[0] ?? tempC - 3);
    return {
      cityId: cityId in PRESET_CITIES ? cityId : "gps",
      city: cityLabel,
      region: regionLabel,
      temp: conv(tempC),
      high: conv(highC),
      low: conv(lowC),
      unit: isF ? "F" : "C",
      humidity: Math.round(Number(current.relative_humidity_2m ?? preset.fallbackHumidity)),
      windKmh: Math.round(Number(current.wind_speed_10m ?? preset.fallbackWindKmh)),
      code,
      condition: WMO_LABELS[code] || "Clear Sky",
      source: "open-meteo",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return {
      cityId: preset.id,
      city: preset.name,
      region: preset.region,
      temp: conv(preset.fallbackTempC),
      high: conv(preset.fallbackHighC),
      low: conv(preset.fallbackLowC),
      unit: isF ? "F" : "C",
      humidity: preset.fallbackHumidity,
      windKmh: preset.fallbackWindKmh,
      code: preset.fallbackCode,
      condition: preset.fallbackCondition,
      source: "offline-estimate",
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function handleFallbackApi(
  method: string,
  urlPath: string,
  body: Record<string, unknown>
): Promise<{ status: number; data: unknown }> {
  const parsed = new URL(urlPath, "http://127.0.0.1");
  const path = parsed.pathname;
  const query = parsed.searchParams;
  const m = method.toUpperCase();

  if (m === "GET" && path === "/health") {
    return { status: 200, data: { ok: true, runtime: "node-fallback", db: "memory" } };
  }

  if (m === "GET" && path === "/mood/profiles") {
    return { status: 200, data: { profiles: MOOD_PROFILES } };
  }

  if (m === "GET" && path === "/mood/history") {
    const limit = Math.max(1, Math.min(100, Number(query.get("limit") || 24)));
    return { status: 200, data: { history: moodStore.slice(0, limit) } };
  }

  if (m === "GET" && path === "/calendar") {
    return { status: 200, data: { events: [...eventsStore] } };
  }

  if (m === "GET" && path === "/weather") {
    const city = query.get("city") || "san-francisco";
    const unit = query.get("unit") || "C";
    const lat = query.has("lat") ? Number(query.get("lat")) : undefined;
    const lon = query.has("lon") ? Number(query.get("lon")) : undefined;
    const weather = await fetchWeatherFallback(city, unit, lat, lon);
    return { status: 200, data: { weather, cities: Object.values(PRESET_CITIES) } };
  }

  if (m === "GET" && path === "/context") {
    const city = query.get("city") || "san-francisco";
    const unit = query.get("unit") || "C";
    const history = moodStore.slice(0, 100);
    const weather = await fetchWeatherFallback(city, unit);
    return {
      status: 200,
      data: {
        profiles: MOOD_PROFILES,
        history,
        latestMood: history[0]?.mood || "calm",
        events: [...eventsStore],
        weather,
        cities: Object.values(PRESET_CITIES).map((c) => ({ id: c.id, name: c.name, region: c.region })),
      },
    };
  }

  if (m === "POST" && path === "/mood/analyze") {
    const result = scoreMood(body);
    const record = body.record !== false;
    if (record) {
      const entry = fallbackLogMood({
        mood: result.mood,
        confidence: result.confidence,
        valence: result.valence,
        arousal: result.arousal,
        source: String(body.source ?? "camera"),
        note: String(body.note ?? "Local 4-state mood check"),
      });
      return { status: 200, data: { ...result, entry } };
    }
    return { status: 200, data: result };
  }

  if (m === "POST" && path === "/mood/log") {
    const rawMood = String(body.mood ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!["calm", "stressed", "emotionally_broken", "focused", "tired"].includes(rawMood)) {
      return { status: 400, data: { error: "Mood must be one of: calm, stressed, emotionally_broken, focused" } };
    }
    const entry = fallbackLogMood({
      mood: rawMood,
      confidence: Number(body.confidence ?? 0.92),
      valence: Number(body.valence ?? 0.65),
      arousal: Number(body.arousal ?? 0.45),
      source: String(body.source ?? "manual"),
      note: String(body.note ?? ""),
    });
    return { status: 201, data: { entry, profile: MOOD_PROFILES[entry.mood] } };
  }

  if (m === "POST" && path === "/calendar") {
    const title = String(body.title ?? "").trim();
    const time = String(body.time ?? "").trim();
    if (!title || !time) {
      return { status: 400, data: { error: "Title and time are required" } };
    }
    const event = fallbackAddCalendarEvent({
      title,
      time,
      category: String(body.category ?? "Personal"),
      location: String(body.location ?? ""),
      notes: String(body.notes ?? ""),
    });
    return { status: 201, data: { event } };
  }

  if (m === "PATCH" && path.startsWith("/calendar/")) {
    const id = Number(path.split("/").pop());
    if (!Number.isInteger(id)) return { status: 400, data: { error: "Invalid event ID" } };
    const found = eventsStore.find((e) => e.id === id);
    if (!found) return { status: 404, data: { error: "Event not found" } };
    found.completed = Boolean(body.completed);
    return { status: 200, data: { ok: true, id, completed: found.completed } };
  }

  if (m === "DELETE" && path.startsWith("/calendar/")) {
    const id = Number(path.split("/").pop());
    if (!Number.isInteger(id)) return { status: 400, data: { error: "Invalid event ID" } };
    const idx = eventsStore.findIndex((e) => e.id === id);
    if (idx === -1) return { status: 404, data: { error: "Event not found" } };
    eventsStore.splice(idx, 1);
    return { status: 200, data: { ok: true, deletedId: id } };
  }

  if (m === "DELETE" && path === "/mood/history") {
    moodStore.length = 0;
    return { status: 200, data: { ok: true } };
  }

  if (m === "DELETE" && path.startsWith("/mood/history/")) {
    const id = Number(path.split("/").pop());
    if (!Number.isInteger(id)) return { status: 400, data: { error: "Invalid mood entry ID" } };
    const idx = moodStore.findIndex((e) => e.id === id);
    if (idx === -1) return { status: 404, data: { error: "Mood entry not found" } };
    moodStore.splice(idx, 1);
    return { status: 200, data: { ok: true, deletedId: id } };
  }

  return { status: 404, data: { error: `Unknown endpoint: /api${path}` } };
}
