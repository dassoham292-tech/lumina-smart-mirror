export type MoodId = "calm" | "stressed" | "emotionally_broken" | "focused";

export interface QuoteItem {
  text: string;
  author: string;
}

export interface LightingProfile {
  name: string;
  kelvin: number;
  hex: string;
  rgb: string;
  recommendedBrightness: number;
  description: string;
}

export interface MoodProfile {
  id: MoodId;
  label: string;
  summary: string;
  lighting: LightingProfile;
  trackId: string;
  breathCadence: string;
  quotes: QuoteItem[];
}

export interface MoodHistoryEntry {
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

export interface CalendarEvent {
  id: number;
  title: string;
  time: string;
  category: string;
  location: string;
  notes: string;
  completed: boolean;
  createdAt: string;
}

export interface WeatherData {
  cityId: string;
  city: string;
  region: string;
  temp: number;
  high: number;
  low: number;
  unit: "C" | "F";
  humidity: number;
  windKmh: number;
  code: number;
  condition: string;
  source: string;
  updatedAt: string;
}

export interface CityOption {
  id: string;
  name: string;
  region: string;
}

export interface SoundTrack {
  id: string;
  title: string;
  subtitle: string;
  mood: MoodId;
  baseFreq: number;
  chordRatios: number[];
  noiseLevel: number;
  shimmerRate: number;
}

export interface FrameMetrics {
  brightness: number;
  warmth: number;
  motion: number;
  symmetry: number;
  contrast: number;
  localHour: number;
}

export interface MoodAnalysisResult {
  mood: MoodId;
  confidence: number;
  valence: number;
  arousal: number;
  probabilities: Record<MoodId, number>;
  profile?: MoodProfile;
  quote: QuoteItem;
  observation?: string;
  analyzedAt: string;
  entry?: MoodHistoryEntry;
  method?: "python-local" | "camera-vision";
}

export interface TranscriptLine {
  id: string;
  speaker: "user" | "mirror" | "system";
  text: string;
  timestamp: string;
}

export interface BreathingPhase {
  label: "Inhale" | "Hold" | "Exhale";
  seconds: number;
  scale: number;
}

export interface BreathingPattern {
  name: string;
  subtitle: string;
  phases: BreathingPhase[];
  cycleSeconds: number;
}

export interface DailyMoodSummary {
  dateKey: string;
  weekday: string;
  shortDate: string;
  isToday: boolean;
  total: number;
  counts: Record<MoodId, number>;
  dominantMood: MoodId | null;
  avgValence: number | null;
}

export interface WeeklyMoodTrends {
  days: DailyMoodSummary[];
  totals: Record<MoodId, number>;
  totalEntries: number;
  journalEntries: number;
  activeDays: number;
  streakDays: number;
  dominantMood: MoodId | null;
  avgValence: number | null;
}

