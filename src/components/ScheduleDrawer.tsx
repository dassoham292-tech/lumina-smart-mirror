import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, Check, MapPin, Plus, Trash2, X } from "lucide-react";
import type {
  CalendarEvent,
  CityOption,
  MoodHistoryEntry,
  MoodId,
  MoodProfile,
  WeatherData,
} from "../types/mirror";
import {
  MOOD_ORDER,
  computeWeeklyMoodTrends,
  formatMoodSourceLabel,
  formatRelativeTime,
} from "../utils/mirrorLogic";

export type DrawerTab = "schedule" | "moods" | "weather";

interface ScheduleDrawerProps {
  isOpen: boolean;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onClose: () => void;
  events: CalendarEvent[];
  moodHistory: MoodHistoryEntry[];
  profiles: Record<MoodId, MoodProfile>;
  weather: WeatherData | null;
  cities: CityOption[];
  weatherUnit: "C" | "F";
  onAddEvent: (payload: {
    title: string;
    time: string;
    category: string;
    location?: string;
  }) => Promise<void>;
  onToggleEvent: (id: number, completed: boolean) => Promise<void>;
  onDeleteEvent: (id: number) => Promise<void>;
  onAddJournalEntry: (mood: MoodId, note: string) => Promise<void>;
  onDeleteMoodEntry: (id: number) => Promise<void>;
  onClearMoodHistory: () => Promise<void>;
  onSelectCity: (cityId: string) => void;
  onUseGps: () => void;
  onUnitChange: (unit: "C" | "F") => void;
}

const CATEGORIES = ["Wellness", "Work", "Focus", "Personal"];

export function ScheduleDrawer({
  isOpen,
  activeTab,
  onTabChange,
  onClose,
  events,
  moodHistory,
  profiles,
  weather,
  cities,
  weatherUnit,
  activeMood,
  onAddEvent,
  onToggleEvent,
  onDeleteEvent,
  onAddJournalEntry,
  onDeleteMoodEntry,
  onClearMoodHistory,
  onSelectCity,
  onUseGps,
  onUnitChange,
}: ScheduleDrawerProps & { activeMood: MoodId }) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("18:30");
  const [category, setCategory] = useState("Wellness");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Journal check-in state
  const [journalMood, setJournalMood] = useState<MoodId>(activeMood);
  const [journalNote, setJournalNote] = useState("");
  const [journalSaving, setJournalSaving] = useState(false);
  const [journalError, setJournalError] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<"all" | "journal">("all");

  useEffect(() => {
    if (isOpen) {
      setJournalMood(activeMood);
      setJournalError(null);
    }
  }, [isOpen, activeMood]);

  const weeklyTrends = useMemo(() => computeWeeklyMoodTrends(moodHistory), [moodHistory]);
  const maxDayCount = Math.max(1, ...weeklyTrends.days.map((d) => d.total));
  const filteredHistory = useMemo(
    () =>
      historyFilter === "journal"
        ? moodHistory.filter((entry) => entry.source === "journal")
        : moodHistory,
    [historyFilter, moodHistory]
  );

  if (!isOpen) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !time.trim()) {
      setFormError("Please enter both a title and time.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await onAddEvent({
        title: title.trim(),
        time: time.trim(),
        category,
        location: location.trim(),
      });
      setTitle("");
      setLocation("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveJournal = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = journalNote.trim();
    if (!trimmed) {
      setJournalError("Write a brief note for your check-in.");
      return;
    }
    setJournalError(null);
    setJournalSaving(true);
    try {
      await onAddJournalEntry(journalMood, trimmed);
      setJournalNote("");
    } catch (err) {
      setJournalError(err instanceof Error ? err.message : "Could not save check-in.");
    } finally {
      setJournalSaving(false);
    }
  };

  // Build simple SVG valence path from reversed chronological history (latest 24 entries)
  const chartPoints = [...moodHistory].slice(0, 24).reverse();
  const chartWidth = 312;
  const chartHeight = 76;
  const valencePath =
    chartPoints.length > 1
      ? chartPoints
          .map((pt, idx) => {
            const x = (idx / (chartPoints.length - 1)) * chartWidth;
            const y = chartHeight - Math.max(0.08, Math.min(0.92, pt.valence)) * chartHeight;
            return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ")
      : "";

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Dismiss schedule and log panel"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <aside
        role="dialog"
        aria-label="Mirror schedule, mood history, and weather settings"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/12 bg-[#0A0C10]/96 backdrop-blur-2xl text-white"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
          <h2 className="font-display text-2xl font-medium tracking-tight">Mirror Companion</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close companion panel"
            className="rounded-lg p-1.5 text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean segmented tabs */}
        <div className="px-6 pt-4 pb-3 border-b border-white/[0.08]">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/[0.06] p-1" role="tablist">
            {(
              [
                { id: "schedule", label: "Schedule" },
                { id: "moods", label: "Mood Log" },
                { id: "weather", label: "Weather" },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onTabChange(tab.id)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? "bg-white text-[#06070A]"
                      : "text-white/65 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mirror-scroll flex-1 overflow-y-auto px-6 py-5">
          {activeTab === "schedule" && (
            <div className="space-y-6">
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-medium text-white">Today’s events</h3>
                  <span className="font-mono-tabular text-xs text-white/45">
                    {events.filter((e) => !e.completed).length} remaining
                  </span>
                </div>

                {events.length === 0 ? (
                  <p className="py-6 text-sm text-white/45">
                    No events scheduled yet. Add your first focus block or reminder below.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.08]">
                    {events.map((ev) => (
                      <li key={ev.id} className="group flex items-start gap-3 py-3">
                        <button
                          type="button"
                          onClick={() => onToggleEvent(ev.id, !ev.completed)}
                          aria-label={ev.completed ? `Mark "${ev.title}" incomplete` : `Mark "${ev.title}" complete`}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            ev.completed
                              ? "border-white/70 bg-white text-[#06070A]"
                              : "border-white/30 hover:border-white/60 text-transparent"
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm ${ev.completed ? "line-through text-white/40" : "text-white/95"}`}>
                            {ev.title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-white/50">
                            <span className="font-mono-tabular">{ev.time}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ev.category}</span>
                            {ev.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{ev.location}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(ev.id)}
                          aria-label={`Delete "${ev.title}"`}
                          className="rounded-md p-1.5 text-white/35 hover:text-rose-300 hover:bg-white/[0.06] transition-colors shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Add event form */}
              <form onSubmit={handleCreate} className="pt-5 border-t border-white/[0.08] space-y-3">
                <h3 className="text-sm font-medium text-white">Add event</h3>
                {formError && (
                  <p className="text-xs text-rose-300" role="alert">
                    {formError}
                  </p>
                )}
                <div>
                  <label htmlFor="event-title" className="block text-xs text-white/55 mb-1">
                    Title
                  </label>
                  <input
                    id="event-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Evening yoga or walk"
                    className="w-full rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/45"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="event-time" className="block text-xs text-white/55 mb-1">
                      Time
                    </label>
                    <input
                      id="event-time"
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm font-mono-tabular text-white focus:outline-none focus:ring-1 focus:ring-white/45"
                    />
                  </div>
                  <div>
                    <label htmlFor="event-category" className="block text-xs text-white/55 mb-1">
                      Category
                    </label>
                    <select
                      id="event-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/45"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c} className="bg-[#0B0D12]">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="event-location" className="block text-xs text-white/55 mb-1">
                    Location (optional)
                  </label>
                  <input
                    id="event-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Living room or studio"
                    className="w-full rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/45"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white py-2.5 text-sm font-medium text-[#06070A] hover:bg-white/90 transition-colors disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>{submitting ? "Saving..." : "Add to schedule"}</span>
                </button>
              </form>
            </div>
          )}

          {activeTab === "moods" && (
            <div className="space-y-6">
              {/* Weekly Mood Trends */}
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-medium text-white">7-day mood trends</h3>
                  <span className="font-mono-tabular text-xs text-white/45">
                    {weeklyTrends.activeDays}/7 days
                  </span>
                </div>

                {/* Compact summary metrics */}
                <div className="grid grid-cols-3 gap-3 mb-4 text-left">
                  <div>
                    <div className="text-[11px] text-white/45">Check-ins</div>
                    <div className="mt-0.5 font-mono-tabular text-lg text-white">
                      {weeklyTrends.totalEntries}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/45">Streak</div>
                    <div className="mt-0.5 font-mono-tabular text-lg text-white">
                      {weeklyTrends.streakDays}d
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-white/45">Most common</div>
                    <div className="mt-0.5 text-sm font-medium text-white truncate pt-1">
                      {weeklyTrends.dominantMood
                        ? weeklyTrends.dominantMood === "emotionally_broken"
                          ? "Emot. Broken"
                          : profiles[weeklyTrends.dominantMood]?.label
                        : "—"}
                    </div>
                  </div>
                </div>

                {/* 7-day stacked proportional mood bar chart */}
                <div
                  data-testid="weekly-mood-chart"
                  className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 pt-4 pb-3"
                >
                  <div className="grid grid-cols-7 gap-2 items-end h-24">
                    {weeklyTrends.days.map((day) => {
                      const heightPct = day.total > 0 ? Math.max(18, (day.total / maxDayCount) * 100) : 0;
                      const summaryText =
                        day.total > 0
                          ? `${day.shortDate}: ${MOOD_ORDER.filter((m) => day.counts[m] > 0)
                              .map((m) => `${profiles[m]?.label || m} ${day.counts[m]}`)
                              .join(", ")}`
                          : `${day.shortDate}: No check-ins`;
                      return (
                        <div
                          key={day.dateKey}
                          title={summaryText}
                          className="flex flex-col items-center justify-end h-full gap-1.5"
                        >
                          <div className="relative flex w-full max-w-[26px] flex-1 items-end justify-center">
                            {day.total > 0 ? (
                              <div
                                className="flex w-full flex-col-reverse overflow-hidden rounded-[4px]"
                                style={{ height: `${heightPct}%` }}
                              >
                                {MOOD_ORDER.map((id) => {
                                  const count = day.counts[id];
                                  if (count === 0) return null;
                                  return (
                                    <div
                                      key={id}
                                      style={{
                                        flexGrow: count,
                                        backgroundColor: profiles[id]?.lighting.hex || "#8FB8C8",
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="h-[2px] w-full rounded-full bg-white/10" />
                            )}
                          </div>
                          <span
                            className={`text-[10px] font-mono-tabular leading-none ${
                              day.isToday ? "text-white font-medium" : "text-white/40"
                            }`}
                          >
                            {day.isToday ? "Today" : day.weekday.slice(0, 2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* 4-state legend */}
                  <div className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    {MOOD_ORDER.map((id) => (
                      <div key={id} className="flex items-center justify-between gap-2 text-white/60">
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: profiles[id]?.lighting.hex }}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {id === "emotionally_broken" ? "Emot. Broken" : profiles[id]?.label}
                          </span>
                        </span>
                        <span className="font-mono-tabular text-white/80 shrink-0">
                          {weeklyTrends.totals[id]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Check-in Journal Form */}
              <form
                onSubmit={handleSaveJournal}
                className="pt-5 border-t border-white/[0.08] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-medium text-white">
                    <BookOpen className="h-3.5 w-3.5 text-white/65" />
                    <span>Check-in journal</span>
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-white/45">
                    {weeklyTrends.journalEntries} this week
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Journal mood">
                  {MOOD_ORDER.map((id) => {
                    const selected = journalMood === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setJournalMood(id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors text-left ${
                          selected
                            ? "border-white/35 bg-white/12 text-white font-medium"
                            : "border-white/[0.08] bg-white/[0.02] text-white/60 hover:text-white"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: profiles[id]?.lighting.hex }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{profiles[id]?.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label htmlFor="journal-note" className="sr-only">
                    Check-in reflection note
                  </label>
                  <textarea
                    id="journal-note"
                    rows={2}
                    maxLength={400}
                    value={journalNote}
                    onChange={(e) => setJournalNote(e.target.value)}
                    placeholder="What feels heavy, calm, or clear right now?"
                    className="w-full resize-none rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/45"
                  />
                </div>

                {journalError && (
                  <p className="text-xs text-rose-300" role="alert">
                    {journalError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={journalSaving}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white py-2 text-xs font-medium text-[#06070A] hover:bg-white/90 transition-colors disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{journalSaving ? "Saving..." : "Save check-in"}</span>
                </button>
              </form>

              {/* Valence sparkline */}
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <h3 className="text-xs font-medium text-white/75">Emotional valence curve</h3>
                  <span className="font-mono-tabular text-[11px] text-white/40">
                    {chartPoints.length} recent
                  </span>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
                  {chartPoints.length > 1 ? (
                    <svg
                      viewBox={`0 0 ${chartWidth} ${chartHeight + 8}`}
                      className="w-full h-16 overflow-visible"
                      aria-label="Mood valence history chart"
                    >
                      <line
                        x1="0"
                        y1={chartHeight / 2}
                        x2={chartWidth}
                        y2={chartHeight / 2}
                        stroke="rgba(255,255,255,0.1)"
                        strokeDasharray="3 4"
                      />
                      <path
                        d={valencePath}
                        fill="none"
                        stroke="rgba(241,243,245,0.82)"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {chartPoints.map((pt, idx) => {
                        const x = (idx / (chartPoints.length - 1)) * chartWidth;
                        const y =
                          chartHeight - Math.max(0.08, Math.min(0.92, pt.valence)) * chartHeight;
                        return (
                          <circle
                            key={pt.id}
                            cx={x}
                            cy={y}
                            r="3"
                            fill={profiles[pt.mood]?.lighting.hex || "#ffffff"}
                          />
                        );
                      })}
                    </svg>
                  ) : (
                    <p className="text-xs text-white/45 py-4 text-center">
                      Log at least two check-ins to visualize your mood curve.
                    </p>
                  )}
                </div>
              </div>

              {/* Filterable history & journal feed */}
              <div className="pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1 rounded-lg bg-white/[0.06] p-0.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "journal", label: "Journal" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setHistoryFilter(f.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          historyFilter === f.id
                            ? "bg-white/15 text-white"
                            : "text-white/50 hover:text-white/85"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {moodHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearMoodHistory}
                      className="text-xs text-white/45 hover:text-white/85 transition-colors"
                    >
                      Clear log
                    </button>
                  )}
                </div>

                {filteredHistory.length === 0 ? (
                  <p className="py-6 text-xs text-white/45">
                    {historyFilter === "journal"
                      ? "No journal notes yet. Write your first reflection above."
                      : "No mood entries recorded yet. Run a scan or write a check-in above."}
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.08]">
                    {filteredHistory.slice(0, 30).map((item) => {
                      const p = profiles[item.mood];
                      const isJournal = item.source === "journal";
                      return (
                        <li key={item.id} className="group flex items-start justify-between gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: p?.lighting.hex || "#8FB8C8" }}
                                aria-hidden="true"
                              />
                              <span className="text-sm font-medium text-white">
                                {p?.label || item.mood}
                              </span>
                              <span className="text-[11px] text-white/45">
                                {formatMoodSourceLabel(item.source)}
                              </span>
                            </div>
                            {item.note && (
                              <p
                                className={`mt-1 text-xs leading-relaxed ${
                                  isJournal ? "text-white/75" : "text-white/50 truncate"
                                }`}
                              >
                                {item.note}
                              </p>
                            )}
                          </div>
                          <div className="flex items-start gap-2 shrink-0">
                            <div className="text-right font-mono-tabular text-[11px] text-white/45 whitespace-nowrap">
                              <div>{item.lightingKelvin}K</div>
                              <div>{formatRelativeTime(item.createdAt)}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteMoodEntry(item.id)}
                              aria-label={`Delete ${p?.label || item.mood} check-in`}
                              className="rounded-md p-1 text-white/30 hover:text-rose-300 hover:bg-white/[0.06] transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === "weather" && (
            <div className="space-y-6">
              {weather && (
                <div className="pb-5 border-b border-white/[0.08]">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="font-display text-3xl text-white">{weather.city}</div>
                      <p className="text-xs text-white/55 mt-0.5">
                        {weather.condition} · {weather.source === "open-meteo" ? "Live Open-Meteo" : "Local estimate"}
                      </p>
                    </div>
                    <div className="font-mono-tabular text-4xl text-white">
                      {weather.temp}°{weather.unit}
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-4 font-mono-tabular text-xs text-white/70">
                    <div>
                      <div className="text-white/40 font-sans text-[11px]">High / Low</div>
                      <div className="mt-0.5">{weather.high}° / {weather.low}°</div>
                    </div>
                    <div>
                      <div className="text-white/40 font-sans text-[11px]">Humidity</div>
                      <div className="mt-0.5">{weather.humidity}%</div>
                    </div>
                    <div>
                      <div className="text-white/40 font-sans text-[11px]">Wind</div>
                      <div className="mt-0.5">{weather.windKmh} km/h</div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-sm text-white/80">Temperature unit</span>
                <div className="flex items-center gap-1 rounded-lg bg-white/[0.06] p-1">
                  {(["C", "F"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUnitChange(u)}
                      className={`px-3 py-1 rounded-md text-xs font-medium font-mono-tabular transition-colors ${
                        weatherUnit === u ? "bg-white text-[#06070A]" : "text-white/60 hover:text-white"
                      }`}
                    >
                      °{u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-white">Location</h3>
                  <button
                    type="button"
                    onClick={onUseGps}
                    className="flex items-center gap-1.5 text-xs text-white/70 hover:text-white transition-colors"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Use current GPS</span>
                  </button>
                </div>

                <div className="divide-y divide-white/[0.08]">
                  {cities.map((c) => {
                    const active = weather?.cityId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCity(c.id)}
                        className={`flex w-full items-center justify-between py-3 text-left text-sm transition-colors ${
                          active ? "text-white font-medium" : "text-white/65 hover:text-white"
                        }`}
                      >
                        <span>
                          {c.name} <span className="text-white/40 text-xs">{c.region}</span>
                        </span>
                        {active && <span className="text-xs text-white/70">Selected</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
