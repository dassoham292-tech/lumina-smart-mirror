import type {
  BreathingPattern,
  DailyMoodSummary,
  FrameMetrics,
  MoodHistoryEntry,
  MoodId,
  MoodProfile,
  SoundTrack,
  WeeklyMoodTrends,
} from "../types/mirror";

export const AUTO_SCAN_INTERVAL_SEC = 30;

export const MOOD_ORDER: MoodId[] = [
  "calm",
  "stressed",
  "emotionally_broken",
  "focused",
];

export const MOOD_BACKDROPS: Record<MoodId, string> = {
  calm: "/src/assets/images/mirror_mood_calm_1798104975024.jpg",
  stressed: "/src/assets/images/mirror_mood_stressed_1798104977946.jpg",
  emotionally_broken: "/src/assets/images/mirror_mood_tired_1798104976574.jpg",
  focused: "/src/assets/images/mirror_mood_focused_1798104975855.jpg",
};

export const FALLBACK_PROFILES: Record<MoodId, MoodProfile> = {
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
    ],
  },
};

export const SOUND_TRACKS: SoundTrack[] = [
  {
    id: "mist-horizon",
    title: "Mist Horizon",
    subtitle: "Coastal drone · Calm",
    mood: "calm",
    baseFreq: 174.61,
    chordRatios: [1, 1.25, 1.5, 1.875],
    noiseLevel: 0.032,
    shimmerRate: 0.08,
  },
  {
    id: "moss-rain",
    title: "Moss & Rain",
    subtitle: "Soft pink rain · Stressed",
    mood: "stressed",
    baseFreq: 146.83,
    chordRatios: [1, 1.2, 1.5, 1.8],
    noiseLevel: 0.055,
    shimmerRate: 0.05,
  },
  {
    id: "gentle-shelter",
    title: "Gentle Shelter",
    subtitle: "Warm ember pad · Comfort",
    mood: "emotionally_broken",
    baseFreq: 130.81,
    chordRatios: [1, 1.25, 1.5, 1.875],
    noiseLevel: 0.024,
    shimmerRate: 0.04,
  },
  {
    id: "clear-pulse",
    title: "Clear Pulse",
    subtitle: "Pure fifths · Focused",
    mood: "focused",
    baseFreq: 220.0,
    chordRatios: [1, 1.498, 2.0, 2.996],
    noiseLevel: 0.02,
    shimmerRate: 0.06,
  },
];

export const DEFAULT_CITIES = [
  { id: "san-francisco", name: "San Francisco", region: "CA" },
  { id: "tokyo", name: "Tokyo", region: "JP" },
  { id: "london", name: "London", region: "UK" },
  { id: "new-york", name: "New York", region: "NY" },
  { id: "bengaluru", name: "Bengaluru", region: "IN" },
];

export function clamp(val: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, val));
}

export function formatMirrorTime(date: Date): {
  hours: string;
  minutes: string;
  dateLine: string;
  greeting: string;
} {
  const h24 = date.getHours();
  const h12 = h24 % 12 || 12;
  const hours = String(h12).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  const monthDay = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const greeting =
    h24 < 5
      ? "Quiet Night"
      : h24 < 12
        ? "Good Morning"
        : h24 < 17
          ? "Good Afternoon"
          : h24 < 21
            ? "Good Evening"
            : "Wind Down";

  return { hours, minutes, dateLine: `${weekday} · ${monthDay}`, greeting };
}

export function formatRelativeTime(isoString: string, nowMs = Date.now()): string {
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return "Just now";
  const diffMin = Math.round((nowMs - ts) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.round(diffHrs / 24)}d ago`;
}

export function extractFrameMetricsFromRgba(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  prevLuma?: Float32Array | number[],
  localHour = 12
): { metrics: FrameMetrics; luma: Float32Array } {
  const totalPixels = Math.max(1, width * height);
  const luma = new Float32Array(totalPixels);

  let sumBrightness = 0;
  let sumRed = 0;
  let sumBlue = 0;
  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;
  let motionSum = 0;
  let prevCount = 0;
  let lumaSqSum = 0;

  const halfX = width / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const offset = idx * 4;
      const r = rgba[offset] ?? 0;
      const g = rgba[offset + 1] ?? 0;
      const b = rgba[offset + 2] ?? 0;
      const yVal = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      luma[idx] = yVal;
      sumBrightness += yVal;
      lumaSqSum += yVal * yVal;
      sumRed += r / 255;
      sumBlue += b / 255;

      if (x < halfX) {
        leftSum += yVal;
        leftCount++;
      } else {
        rightSum += yVal;
        rightCount++;
      }

      if (prevLuma && prevLuma.length === totalPixels) {
        motionSum += Math.abs(yVal - prevLuma[idx]);
        prevCount++;
      }
    }
  }

  const meanBrightness = sumBrightness / totalPixels;
  const variance = Math.max(0, lumaSqSum / totalPixels - meanBrightness * meanBrightness);
  const stdDev = Math.sqrt(variance);
  const meanRed = sumRed / totalPixels;
  const meanBlue = sumBlue / totalPixels;
  const warmth = clamp((meanRed - meanBlue + 0.35) / 0.7);

  const leftMean = leftCount > 0 ? leftSum / leftCount : meanBrightness;
  const rightMean = rightCount > 0 ? rightSum / rightCount : meanBrightness;
  const symmetry = clamp(1 - Math.abs(leftMean - rightMean) * 2.5);
  const motion = prevCount > 0 ? clamp((motionSum / prevCount) * 4.5) : 0.14;
  const contrast = clamp(stdDev * 3.0);

  return {
    metrics: {
      brightness: Number(clamp(meanBrightness).toFixed(3)),
      warmth: Number(warmth.toFixed(3)),
      motion: Number(motion.toFixed(3)),
      symmetry: Number(symmetry.toFixed(3)),
      contrast: Number(contrast.toFixed(3)),
      localHour,
    },
    luma,
  };
}

export function getNextTrackId(currentId: string, dir: 1 | -1 = 1): string {
  const idx = SOUND_TRACKS.findIndex((t) => t.id === currentId);
  if (idx === -1) return SOUND_TRACKS[0].id;
  const next = (idx + dir + SOUND_TRACKS.length) % SOUND_TRACKS.length;
  return SOUND_TRACKS[next].id;
}

export function findMoodId(input: string): MoodId | null {
  const normalized = input.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (MOOD_ORDER.includes(normalized as MoodId)) {
    return normalized as MoodId;
  }
  if (["relaxed", "peaceful", "serene", "still", "chill", "okay", "good", "happy", "radiant"].includes(normalized)) {
    return "calm";
  }
  if (["concentrated", "determined", "sharp", "work", "deep", "locked_in"].includes(normalized)) {
    return "focused";
  }
  if (["anxious", "tense", "overwhelmed", "frustrated", "busy", "worried", "panicked"].includes(normalized)) {
    return "stressed";
  }
  if (
    [
      "broken",
      "emotionally_broken",
      "heartbroken",
      "sad",
      "devastated",
      "crying",
      "hopeless",
      "depressed",
      "grief",
      "hurt",
      "empty",
      "tired",
    ].includes(normalized)
  ) {
    return "emotionally_broken";
  }
  return null;
}

export function kelvinToWarmthLabel(kelvin: number): string {
  if (kelvin <= 3000) return "Warm Sanctuary";
  if (kelvin <= 4000) return "Soft Sage";
  if (kelvin <= 4800) return "Neutral Daylight";
  if (kelvin <= 5600) return "Crisp Mist";
  return "Cool Focus";
}

export function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function shouldAutoShowBreathing(mood: MoodId): boolean {
  return mood === "stressed" || mood === "emotionally_broken";
}

export function getBreathingPattern(mood: MoodId): BreathingPattern {
  if (mood === "stressed") {
    return {
      name: "4-7-8 Reset",
      subtitle: "Ease tension and slow your pulse",
      phases: [
        { label: "Inhale", seconds: 4, scale: 1.0 },
        { label: "Hold", seconds: 7, scale: 1.0 },
        { label: "Exhale", seconds: 8, scale: 0.6 },
      ],
      cycleSeconds: 19,
    };
  }
  if (mood === "emotionally_broken") {
    return {
      name: "Gentle Grounding",
      subtitle: "Unforced, warm pacing — just this breath",
      phases: [
        { label: "Inhale", seconds: 5, scale: 1.0 },
        { label: "Exhale", seconds: 7, scale: 0.62 },
      ],
      cycleSeconds: 12,
    };
  }
  if (mood === "focused") {
    return {
      name: "Box Cadence",
      subtitle: "Steady composure for deep work",
      phases: [
        { label: "Inhale", seconds: 4, scale: 1.0 },
        { label: "Hold", seconds: 4, scale: 1.0 },
        { label: "Exhale", seconds: 4, scale: 0.62 },
      ],
      cycleSeconds: 12,
    };
  }
  return {
    name: "Calm Stillness",
    subtitle: "Lengthened exhale to stay grounded",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.0 },
      { label: "Exhale", seconds: 6, scale: 0.62 },
    ],
    cycleSeconds: 10,
  };
}

export function getBreathingPhaseAtElapsed(
  pattern: BreathingPattern,
  elapsedSec: number
): {
  phase: BreathingPattern["phases"][number];
  remainingInPhase: number;
  phaseProgress: number;
  completedCycles: number;
} {
  const safeElapsed = Math.max(0, elapsedSec);
  const completedCycles = Math.floor(safeElapsed / pattern.cycleSeconds);
  let cursor = safeElapsed % pattern.cycleSeconds;
  for (const phase of pattern.phases) {
    if (cursor < phase.seconds) {
      return {
        phase,
        remainingInPhase: Math.max(1, Math.ceil(phase.seconds - cursor)),
        phaseProgress: clamp(cursor / phase.seconds),
        completedCycles,
      };
    }
    cursor -= phase.seconds;
  }
  const last = pattern.phases[pattern.phases.length - 1];
  return {
    phase: last,
    remainingInPhase: 1,
    phaseProgress: 1,
    completedCycles,
  };
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeWeeklyMoodTrends(
  history: MoodHistoryEntry[],
  nowMs = Date.now()
): WeeklyMoodTrends {
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);

  const dayMap = new Map<string, DailyMoodSummary & { valenceSum: number }>();
  const days: Array<DailyMoodSummary & { valenceSum: number }> = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toLocalDateKey(d);
    const summary: DailyMoodSummary & { valenceSum: number } = {
      dateKey: key,
      weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
      shortDate: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      isToday: offset === 0,
      total: 0,
      counts: {
        calm: 0,
        stressed: 0,
        emotionally_broken: 0,
        focused: 0,
      },
      dominantMood: null,
      avgValence: null,
      valenceSum: 0,
    };
    dayMap.set(key, summary);
    days.push(summary);
  }

  const totals: Record<MoodId, number> = {
    calm: 0,
    stressed: 0,
    emotionally_broken: 0,
    focused: 0,
  };
  let totalEntries = 0;
  let journalEntries = 0;
  let totalValence = 0;

  for (const entry of history) {
    const ts = Date.parse(entry.createdAt);
    if (Number.isNaN(ts)) continue;
    const key = toLocalDateKey(new Date(ts));
    const bucket = dayMap.get(key);
    if (!bucket) continue;

    bucket.counts[entry.mood] = (bucket.counts[entry.mood] ?? 0) + 1;
    bucket.total += 1;
    bucket.valenceSum += clamp(entry.valence);
    totals[entry.mood] = (totals[entry.mood] ?? 0) + 1;
    totalEntries += 1;
    totalValence += clamp(entry.valence);
    if (entry.source === "journal") {
      journalEntries += 1;
    }
  }

  const finalizedDays: DailyMoodSummary[] = days.map((d) => {
    let dominantMood: MoodId | null = null;
    let maxCount = 0;
    for (const id of MOOD_ORDER) {
      if (d.counts[id] > maxCount) {
        maxCount = d.counts[id];
        dominantMood = id;
      }
    }
    return {
      dateKey: d.dateKey,
      weekday: d.weekday,
      shortDate: d.shortDate,
      isToday: d.isToday,
      total: d.total,
      counts: d.counts,
      dominantMood,
      avgValence: d.total > 0 ? Number((d.valenceSum / d.total).toFixed(2)) : null,
    };
  });

  let dominantMood: MoodId | null = null;
  let best = 0;
  for (const id of MOOD_ORDER) {
    if (totals[id] > best) {
      best = totals[id];
      dominantMood = id;
    }
  }

  // Consecutive check-in streak ending today (or yesterday if today has none yet)
  let streakDays = 0;
  let startIdx = finalizedDays.length - 1;
  if (finalizedDays[startIdx].total === 0) {
    startIdx -= 1;
  }
  for (let i = startIdx; i >= 0; i--) {
    if (finalizedDays[i].total > 0) streakDays += 1;
    else break;
  }

  return {
    days: finalizedDays,
    totals,
    totalEntries,
    journalEntries,
    activeDays: finalizedDays.filter((d) => d.total > 0).length,
    streakDays,
    dominantMood,
    avgValence: totalEntries > 0 ? Number((totalValence / totalEntries).toFixed(2)) : null,
  };
}

export function formatMoodSourceLabel(source: string): string {
  switch (source) {
    case "journal":
      return "Journal";
    case "auto-camera":
      return "Auto scan";
    case "camera":
      return "Local scan";
    case "camera-vision":
      return "Expression";
    case "ambient-scan":
      return "Ambient scan";
    default:
      return "Selected";
  }
}

