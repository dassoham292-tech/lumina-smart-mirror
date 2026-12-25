import test from "node:test";
import assert from "node:assert/strict";
import {
  computeWeeklyMoodTrends,
  extractFrameMetricsFromRgba,
  findMoodId,
  formatMirrorTime,
  formatMoodSourceLabel,
  formatRelativeTime,
  getBreathingPattern,
  getBreathingPhaseAtElapsed,
  getNextTrackId,
  kelvinToWarmthLabel,
  shouldAutoShowBreathing,
} from "./mirrorLogic";

test("formatMirrorTime formats 12-hour clock, date, and greeting", () => {
  const morning = new Date(2026, 11, 24, 9, 5);
  const formatted = formatMirrorTime(morning);
  assert.equal(formatted.hours, "09");
  assert.equal(formatted.minutes, "05");
  assert.equal(formatted.greeting, "Good Morning");
  assert.match(formatted.dateLine, /Dec 24/);

  const night = new Date(2026, 11, 24, 22, 30);
  assert.equal(formatMirrorTime(night).greeting, "Wind Down");
  assert.equal(formatMirrorTime(night).hours, "10");
});

test("formatRelativeTime returns readable elapsed labels", () => {
  const base = Date.UTC(2026, 11, 24, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(base - 20_000).toISOString(), base), "Just now");
  assert.equal(formatRelativeTime(new Date(base - 15 * 60_000).toISOString(), base), "15m ago");
  assert.equal(formatRelativeTime(new Date(base - 3 * 3600_000).toISOString(), base), "3h ago");
});

test("extractFrameMetricsFromRgba detects brightness, warmth, symmetry, and motion", () => {
  const warmFrame = new Uint8ClampedArray([
    240, 190, 120, 255,
    240, 190, 120, 255,
  ]);
  const res1 = extractFrameMetricsFromRgba(warmFrame, 2, 1, undefined, 10);
  assert.ok(res1.metrics.brightness > 0.7);
  assert.ok(res1.metrics.warmth > 0.7);
  assert.equal(res1.metrics.symmetry, 1);

  const coolDarkFrame = new Uint8ClampedArray([
    20, 40, 90, 255,
    180, 190, 220, 255,
  ]);
  const res2 = extractFrameMetricsFromRgba(coolDarkFrame, 2, 1, res1.luma, 22);
  assert.ok(res2.metrics.motion > 0.4);
  assert.ok(res2.metrics.symmetry < 0.5);
  assert.ok(res2.metrics.warmth < 0.5);
});

test("findMoodId resolves the four requested emotional states and common synonyms", () => {
  assert.equal(findMoodId("Calm"), "calm");
  assert.equal(findMoodId("stressed"), "stressed");
  assert.equal(findMoodId("anxious"), "stressed");
  assert.equal(findMoodId("emotionally broken"), "emotionally_broken");
  assert.equal(findMoodId("heartbroken"), "emotionally_broken");
  assert.equal(findMoodId("crying"), "emotionally_broken");
  assert.equal(findMoodId("focused"), "focused");
  assert.equal(findMoodId("deep"), "focused");
  assert.equal(findMoodId("unknown-state"), null);
});

test("getNextTrackId cycles cleanly across all 4 mood soundscapes", () => {
  assert.equal(getNextTrackId("mist-horizon", 1), "moss-rain");
  assert.equal(getNextTrackId("moss-rain", 1), "gentle-shelter");
  assert.equal(getNextTrackId("mist-horizon", -1), "clear-pulse");
});

test("kelvinToWarmthLabel categorizes color temperatures", () => {
  assert.equal(kelvinToWarmthLabel(2700), "Warm Sanctuary");
  assert.equal(kelvinToWarmthLabel(4000), "Soft Sage");
  assert.equal(kelvinToWarmthLabel(5200), "Crisp Mist");
  assert.equal(kelvinToWarmthLabel(6200), "Cool Focus");
});

test("guided breathing patterns and phases match stressed and emotionally_broken states", () => {
  assert.equal(shouldAutoShowBreathing("stressed"), true);
  assert.equal(shouldAutoShowBreathing("emotionally_broken"), true);
  assert.equal(shouldAutoShowBreathing("calm"), false);
  assert.equal(shouldAutoShowBreathing("focused"), false);

  const stress = getBreathingPattern("stressed");
  assert.equal(stress.cycleSeconds, 19);
  assert.equal(getBreathingPhaseAtElapsed(stress, 0).phase.label, "Inhale");
  assert.equal(getBreathingPhaseAtElapsed(stress, 5).phase.label, "Hold");
  assert.equal(getBreathingPhaseAtElapsed(stress, 12).phase.label, "Exhale");
  assert.equal(getBreathingPhaseAtElapsed(stress, 20).completedCycles, 1);

  const broken = getBreathingPattern("emotionally_broken");
  assert.equal(broken.cycleSeconds, 12);
  assert.equal(getBreathingPhaseAtElapsed(broken, 6).phase.label, "Exhale");
});

test("computeWeeklyMoodTrends aggregates 7 days, streak, dominant mood, and journal count", () => {
  const now = new Date(2026, 11, 24, 15, 0, 0).getTime();
  const daysAgo = (n: number) => new Date(2026, 11, 24 - n, 10, 0, 0).toISOString();
  const trends = computeWeeklyMoodTrends(
    [
      {
        id: 1,
        mood: "calm",
        confidence: 0.9,
        valence: 0.8,
        arousal: 0.3,
        source: "journal",
        note: "Slept deeply",
        lightingKelvin: 5200,
        createdAt: daysAgo(0),
      },
      {
        id: 2,
        mood: "stressed",
        confidence: 0.8,
        valence: 0.35,
        arousal: 0.8,
        source: "auto-camera",
        note: "Auto 30s scan",
        lightingKelvin: 4000,
        createdAt: daysAgo(0),
      },
      {
        id: 3,
        mood: "calm",
        confidence: 0.85,
        valence: 0.75,
        arousal: 0.3,
        source: "manual",
        note: "",
        lightingKelvin: 5200,
        createdAt: daysAgo(1),
      },
      {
        id: 4,
        mood: "emotionally_broken",
        confidence: 0.8,
        valence: 0.25,
        arousal: 0.2,
        source: "journal",
        note: "Rough evening",
        lightingKelvin: 2700,
        createdAt: daysAgo(2),
      },
      {
        id: 5,
        mood: "focused",
        confidence: 0.88,
        valence: 0.65,
        arousal: 0.55,
        source: "camera",
        note: "Ignored old entry",
        lightingKelvin: 6200,
        createdAt: daysAgo(10),
      },
    ],
    now
  );

  assert.equal(trends.days.length, 7);
  assert.equal(trends.totalEntries, 4);
  assert.equal(trends.journalEntries, 2);
  assert.equal(trends.activeDays, 3);
  assert.equal(trends.streakDays, 3);
  assert.equal(trends.dominantMood, "calm");
  assert.equal(trends.days[6].isToday, true);
  assert.equal(trends.days[6].total, 2);
  assert.equal(formatMoodSourceLabel("journal"), "Journal");
  assert.equal(formatMoodSourceLabel("auto-camera"), "Auto scan");
});

