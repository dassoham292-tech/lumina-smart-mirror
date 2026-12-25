#!/usr/bin/env python3
"""Lumina Smart Mirror Python backend service.

Pure Python 3.11 stdlib HTTP + SQLite server providing:
- Local 4-state emotion classifier (/api/mood/analyze):
  calm | stressed | emotionally_broken | focused
- Mood check-in history persistence (/api/mood/history)
- Adaptive lighting color-temperature & quote recommendations (/api/mood/profiles)
- Calendar event CRUD persisted in SQLite (/api/calendar)
- Real weather lookup via Open-Meteo with deterministic fallback (/api/weather)
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import sqlite3
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

PORT = int(os.environ.get("PYTHON_BACKEND_PORT", "8001"))
HOST = os.environ.get("PYTHON_BACKEND_HOST", "127.0.0.1")
DB_PATH = Path(__file__).resolve().parent / "mirror_data.db"

MOOD_PROFILES: dict[str, dict[str, Any]] = {
    "calm": {
        "id": "calm",
        "label": "Calm",
        "summary": "Balanced presence with steady posture, soft brow, and unhurried energy.",
        "lighting": {
            "name": "Coastal Mist",
            "kelvin": 5200,
            "hex": "#8FB8C8",
            "rgb": "143, 184, 200",
            "recommendedBrightness": 66,
            "description": "Soft blue-silver perimeter diffusion to sustain stillness.",
        },
        "trackId": "mist-horizon",
        "breathCadence": "4s in · 6s out",
        "quotes": [
            {
                "text": "Nothing in nature blooms all year; stillness is where clarity returns.",
                "author": "Lumina Reflection",
            },
            {
                "text": "Almost everything will work again if you unplug it for a few minutes, including you.",
                "author": "Anne Lamott",
            },
            {
                "text": "Quiet the mind, and the next honest step reveals itself on its own.",
                "author": "Lumina Reflection",
            },
        ],
    },
    "stressed": {
        "id": "stressed",
        "label": "Stressed",
        "summary": "Elevated motion cadence, visual tension, or rushed pacing suggesting overload.",
        "lighting": {
            "name": "Eucalyptus Dusk",
            "kelvin": 4000,
            "hex": "#88B09A",
            "rgb": "136, 176, 154",
            "recommendedBrightness": 52,
            "description": "Low-glare sage diffusion tuned to ease nervous-system tension.",
        },
        "trackId": "moss-rain",
        "breathCadence": "4s in · 7s hold · 8s out",
        "quotes": [
            {
                "text": "Drop your shoulders, unclench your jaw, and give this single breath your full attention.",
                "author": "Lumina Reflection",
            },
            {
                "text": "You do not have to carry every tomorrow inside the next ten minutes.",
                "author": "Lumina Reflection",
            },
            {
                "text": "Slow is smooth, and smooth leaves room to think clearly again.",
                "author": "Grounding Maxim",
            },
        ],
    },
    "emotionally_broken": {
        "id": "emotionally_broken",
        "label": "Emotionally Broken",
        "summary": "Heavy low energy, withdrawn posture, or deep emotional fatigue calling for gentle warmth.",
        "lighting": {
            "name": "Ember Sanctuary",
            "kelvin": 2700,
            "hex": "#D48C70",
            "rgb": "212, 140, 112",
            "recommendedBrightness": 42,
            "description": "Soft, low-intensity candlelight warmth offering calm shelter and zero glare.",
        },
        "trackId": "gentle-shelter",
        "breathCadence": "5s in · 7s out",
        "quotes": [
            {
                "text": "You do not have to pretend to be strong in front of this mirror. Tonight, simply breathing through the ache is enough.",
                "author": "Lumina Reflection",
            },
            {
                "text": "Grief and exhaustion are not signs that you are failing; they are proof that you carried something heavy for too long.",
                "author": "Lumina Reflection",
            },
            {
                "text": "Take this hour one gentle minute at a time, and let someone who cares sit near you if you can.",
                "author": "Lumina Reflection",
            },
        ],
    },
    "focused": {
        "id": "focused",
        "label": "Focused",
        "summary": "Steady gaze, centered posture, minimal movement, and composed concentration.",
        "lighting": {
            "name": "Nordic Alabaster",
            "kelvin": 6200,
            "hex": "#9BB1E6",
            "rgb": "155, 177, 230",
            "recommendedBrightness": 78,
            "description": "Crisp cool-white optical rim supporting sustained deep work.",
        },
        "trackId": "clear-pulse",
        "breathCadence": "4s in · 4s hold · 4s out",
        "quotes": [
            {
                "text": "Clarity comes from subtraction. Keep only the task directly in front of you.",
                "author": "Lumina Reflection",
            },
            {
                "text": "It is not enough to be busy; the question is, what are we busy about?",
                "author": "Henry David Thoreau",
            },
            {
                "text": "Single-threaded attention turns an ordinary hour into rare craft.",
                "author": "Lumina Reflection",
            },
        ],
    },
}

LEGACY_MOOD_MAP: dict[str, str] = {
    "radiant": "calm",
    "tired": "emotionally_broken",
}

PRESET_CITIES: dict[str, dict[str, Any]] = {
    "san-francisco": {
        "id": "san-francisco",
        "name": "San Francisco",
        "region": "CA",
        "lat": 37.7749,
        "lon": -122.4194,
        "fallbackTempC": 14,
        "fallbackHighC": 17,
        "fallbackLowC": 10,
        "fallbackHumidity": 72,
        "fallbackWindKmh": 16,
        "fallbackCondition": "Coastal Clouds",
        "fallbackCode": 2,
    },
    "tokyo": {
        "id": "tokyo",
        "name": "Tokyo",
        "region": "JP",
        "lat": 35.6762,
        "lon": 139.6503,
        "fallbackTempC": 11,
        "fallbackHighC": 14,
        "fallbackLowC": 6,
        "fallbackHumidity": 54,
        "fallbackWindKmh": 12,
        "fallbackCondition": "Clear Sky",
        "fallbackCode": 0,
    },
    "london": {
        "id": "london",
        "name": "London",
        "region": "UK",
        "lat": 51.5072,
        "lon": -0.1276,
        "fallbackTempC": 8,
        "fallbackHighC": 10,
        "fallbackLowC": 5,
        "fallbackHumidity": 81,
        "fallbackWindKmh": 19,
        "fallbackCondition": "Light Drizzle",
        "fallbackCode": 51,
    },
    "new-york": {
        "id": "new-york",
        "name": "New York",
        "region": "NY",
        "lat": 40.7128,
        "lon": -74.006,
        "fallbackTempC": 6,
        "fallbackHighC": 9,
        "fallbackLowC": 2,
        "fallbackHumidity": 61,
        "fallbackWindKmh": 18,
        "fallbackCondition": "Partly Cloudy",
        "fallbackCode": 1,
    },
    "bengaluru": {
        "id": "bengaluru",
        "name": "Bengaluru",
        "region": "IN",
        "lat": 12.9716,
        "lon": 77.5946,
        "fallbackTempC": 24,
        "fallbackHighC": 28,
        "fallbackLowC": 17,
        "fallbackHumidity": 48,
        "fallbackWindKmh": 10,
        "fallbackCondition": "Mostly Clear",
        "fallbackCode": 1,
    },
}

WMO_CODE_LABELS: dict[int, str] = {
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
}


def normalize_mood(mood: str) -> str:
    cleaned = mood.strip().lower().replace(" ", "_").replace("-", "_")
    if cleaned in MOOD_PROFILES:
        return cleaned
    return LEGACY_MOOD_MAP.get(cleaned, "calm")


def init_db() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS mood_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mood TEXT NOT NULL,
                confidence REAL NOT NULL,
                valence REAL NOT NULL,
                arousal REAL NOT NULL,
                source TEXT NOT NULL,
                note TEXT,
                lighting_kelvin INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS calendar_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                event_time TEXT NOT NULL,
                category TEXT NOT NULL,
                location TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                completed INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )

        # Normalize any legacy mood labels already in SQLite
        for old_mood, new_mood in LEGACY_MOOD_MAP.items():
            conn.execute(
                "UPDATE mood_history SET mood = ?, lighting_kelvin = ? WHERE mood = ?",
                (new_mood, MOOD_PROFILES[new_mood]["lighting"]["kelvin"], old_mood),
            )

        event_count = conn.execute("SELECT COUNT(*) FROM calendar_events").fetchone()[0]
        if event_count == 0:
            now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
            starter_events = [
                ("Morning sunlight & stretch", "08:00", "Wellness", "Living room", "10 min mobility before screens", 1, now_iso),
                ("Product design critique", "10:30", "Work", "Studio Room B", "Walk through adaptive mirror optics", 0, now_iso),
                ("Deep focus writing block", "13:30", "Focus", "Home desk", "Keep notifications paused", 0, now_iso),
                ("Coffee with Elena", "16:15", "Personal", "Tartine Manufactory", "Catch up on winter travel plans", 0, now_iso),
                ("Evening wind-down reading", "21:30", "Wellness", "Bedroom", "Switch lighting to ember sanctuary", 0, now_iso),
            ]
            conn.executemany(
                """
                INSERT INTO calendar_events (title, event_time, category, location, notes, completed, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                starter_events,
            )

        mood_count = conn.execute("SELECT COUNT(*) FROM mood_history").fetchone()[0]
        if mood_count == 0:
            now = dt.datetime.now(dt.timezone.utc)
            starter_moods = [
                ("focused", 0.84, 0.66, 0.54, "manual", "Clear start to the week", 6200, (now - dt.timedelta(days=6, hours=3)).isoformat()),
                ("calm", 0.86, 0.74, 0.32, "journal", "Morning walk before opening laptop helped keep things steady.", 5200, (now - dt.timedelta(days=5, hours=5)).isoformat()),
                ("stressed", 0.74, 0.36, 0.76, "auto-camera", "Back-to-back afternoon meetings", 4000, (now - dt.timedelta(days=5, hours=2)).isoformat()),
                ("focused", 0.82, 0.64, 0.56, "camera", "Deep design session", 6200, (now - dt.timedelta(days=4, hours=4)).isoformat()),
                ("calm", 0.88, 0.78, 0.30, "journal", "Finished early and cooked dinner without rushing.", 5200, (now - dt.timedelta(days=3, hours=6)).isoformat()),
                ("emotionally_broken", 0.72, 0.24, 0.22, "journal", "Felt drained after a hard conversation. Needed quiet warmth.", 2700, (now - dt.timedelta(days=2, hours=5)).isoformat()),
                ("stressed", 0.76, 0.34, 0.74, "auto-camera", "Tight deadline crunch", 4000, (now - dt.timedelta(days=1, hours=6)).isoformat()),
                ("calm", 0.81, 0.70, 0.34, "journal", "Breathing reset brought my shoulders down.", 5200, (now - dt.timedelta(days=1, hours=2)).isoformat()),
                ("focused", 0.82, 0.62, 0.56, "manual", "Settled into work block", 6200, (now - dt.timedelta(hours=1)).isoformat()),
                ("calm", 0.86, 0.74, 0.34, "camera", "Balanced baseline", 5200, now.isoformat()),
            ]
            conn.executemany(
                """
                INSERT INTO mood_history (mood, confidence, valence, arousal, source, note, lighting_kelvin, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                starter_moods,
            )
        conn.commit()


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def score_mood_from_metrics(metrics: dict[str, Any]) -> dict[str, Any]:
    """Deterministic Python 4-state emotion classifier.

    Classifies anonymized frame metrics strictly into:
    - calm
    - stressed
    - emotionally_broken
    - focused
    """
    brightness = clamp(float(metrics.get("brightness", 0.52)))
    warmth = clamp(float(metrics.get("warmth", 0.5)))
    motion = clamp(float(metrics.get("motion", 0.14)))
    symmetry = clamp(float(metrics.get("symmetry", 0.76)))
    contrast = clamp(float(metrics.get("contrast", 0.42)))
    hour = int(metrics.get("localHour", dt.datetime.now().hour))

    valence = clamp(0.32 * brightness + 0.26 * warmth + 0.24 * symmetry + 0.18 * (1.0 - abs(motion - 0.14)))
    arousal = clamp(0.48 * motion + 0.32 * contrast + 0.20 * brightness)

    if hour >= 22 or hour <= 5:
        arousal = clamp(arousal - 0.10)

    raw_scores = {
        "calm": (
            1.40 * (1.0 - abs(valence - 0.68))
            + 1.15 * (1.0 - abs(arousal - 0.30))
            + 0.45 * symmetry
            + 0.30 * warmth
        ),
        "stressed": (
            1.70 * motion
            + 0.95 * (1.0 - symmetry)
            + 0.75 * contrast
            + 0.35 * arousal
            + 0.25 * (1.0 - warmth)
        ),
        "emotionally_broken": (
            1.55 * (1.0 - brightness)
            + 1.35 * (1.0 - valence)
            + 1.05 * (1.0 - arousal)
            + 0.45 * (1.0 - contrast)
            + (0.30 if (hour >= 22 or hour <= 5) else 0.0)
        ),
        "focused": (
            1.35 * symmetry
            + 1.10 * contrast
            + 1.00 * (1.0 - min(motion * 2.4, 1.0))
            + 0.55 * (1.0 - abs(brightness - 0.58))
        ),
    }

    max_s = max(raw_scores.values())
    exps = {k: math.exp((v - max_s) * 2.2) for k, v in raw_scores.items()}
    total = sum(exps.values()) or 1.0
    probabilities = {k: round(v / total, 3) for k, v in exps.items()}

    ranked = sorted(probabilities.items(), key=lambda kv: kv[1], reverse=True)
    dominant_mood, confidence = ranked[0]
    profile = MOOD_PROFILES[dominant_mood]
    quote_idx = int(dt.datetime.now().timestamp() // 20) % len(profile["quotes"])

    return {
        "mood": dominant_mood,
        "confidence": round(confidence, 3),
        "valence": round(valence, 3),
        "arousal": round(arousal, 3),
        "probabilities": probabilities,
        "profile": profile,
        "quote": profile["quotes"][quote_idx],
        "analyzedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


def fetch_weather(city_id: str, lat: float | None = None, lon: float | None = None, unit: str = "C") -> dict[str, Any]:
    preset = PRESET_CITIES.get(city_id) or PRESET_CITIES["san-francisco"]
    use_lat = lat if lat is not None else preset["lat"]
    use_lon = lon if lon is not None else preset["lon"]
    city_label = "Current Location" if (lat is not None and lon is not None and city_id == "gps") else preset["name"]
    region_label = "" if city_label == "Current Location" else preset["region"]

    def conv(c_val: float) -> int:
        return round(c_val * 9 / 5 + 32) if unit.upper() == "F" else round(c_val)

    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={use_lat}&longitude={use_lon}"
        "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
        "&daily=temperature_2m_max,temperature_2m_min&timezone=auto"
    )
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "LuminaSmartMirror/1.0"})
        with urllib.request.urlopen(req, timeout=3.5) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        current = payload.get("current", {})
        daily = payload.get("daily", {})
        code = int(current.get("weather_code", 0))
        temp_c = float(current.get("temperature_2m", preset["fallbackTempC"]))
        high_c = float((daily.get("temperature_2m_max") or [temp_c + 2])[0])
        low_c = float((daily.get("temperature_2m_min") or [temp_c - 3])[0])
        return {
            "cityId": city_id if city_id in PRESET_CITIES else "gps",
            "city": city_label,
            "region": region_label,
            "temp": conv(temp_c),
            "high": conv(high_c),
            "low": conv(low_c),
            "unit": unit.upper(),
            "humidity": int(current.get("relative_humidity_2m", preset["fallbackHumidity"])),
            "windKmh": round(float(current.get("wind_speed_10m", preset["fallbackWindKmh"]))),
            "code": code,
            "condition": WMO_CODE_LABELS.get(code, "Clear Sky"),
            "source": "open-meteo",
            "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        sys.stderr.write(f"[weather] Open-Meteo failed: {exc!r}\n")
        return {
            "cityId": preset["id"],
            "city": preset["name"],
            "region": preset["region"],
            "temp": conv(preset["fallbackTempC"]),
            "high": conv(preset["fallbackHighC"]),
            "low": conv(preset["fallbackLowC"]),
            "unit": unit.upper(),
            "humidity": preset["fallbackHumidity"],
            "windKmh": preset["fallbackWindKmh"],
            "code": preset["fallbackCode"],
            "condition": preset["fallbackCondition"],
            "source": "offline-estimate",
            "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        }


def get_calendar_events() -> list[dict[str, Any]]:
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id, title, event_time, category, location, notes, completed, created_at "
            "FROM calendar_events ORDER BY event_time ASC, id ASC"
        ).fetchall()
    return [
        {
            "id": row["id"],
            "title": row["title"],
            "time": row["event_time"],
            "category": row["category"],
            "location": row["location"] or "",
            "notes": row["notes"] or "",
            "completed": bool(row["completed"]),
            "createdAt": row["created_at"],
        }
        for row in rows
    ]


def get_mood_history(limit: int = 24) -> list[dict[str, Any]]:
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id, mood, confidence, valence, arousal, source, note, lighting_kelvin, created_at "
            "FROM mood_history ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [
        {
            "id": row["id"],
            "mood": normalize_mood(row["mood"]),
            "confidence": row["confidence"],
            "valence": row["valence"],
            "arousal": row["arousal"],
            "source": row["source"],
            "note": row["note"] or "",
            "lightingKelvin": row["lighting_kelvin"],
            "createdAt": row["created_at"],
        }
        for row in rows
    ]


def log_mood(
    mood: str,
    confidence: float,
    valence: float,
    arousal: float,
    source: str,
    note: str = "",
) -> dict[str, Any]:
    safe_mood = normalize_mood(mood)
    kelvin = MOOD_PROFILES[safe_mood]["lighting"]["kelvin"]
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """
            INSERT INTO mood_history (mood, confidence, valence, arousal, source, note, lighting_kelvin, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (safe_mood, round(clamp(confidence), 3), round(clamp(valence), 3), round(clamp(arousal), 3), source[:32], note[:400], kelvin, now_iso),
        )
        new_id = cur.lastrowid
        conn.commit()
    return {
        "id": new_id,
        "mood": safe_mood,
        "confidence": round(clamp(confidence), 3),
        "valence": round(clamp(valence), 3),
        "arousal": round(clamp(arousal), 3),
        "source": source[:32],
        "note": note[:400],
        "lightingKelvin": kelvin,
        "createdAt": now_iso,
    }


class MirrorRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        if args and str(args[1]).startswith(("4", "5")):
            sys.stderr.write(f"[python-backend] {format % args}\n")

    def _send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > 1_000_000:
            raise ValueError("Payload too large")
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self._send_json(200, {"ok": True, "runtime": "python3", "version": sys.version.split()[0], "db": str(DB_PATH.name)})
            return

        if path == "/api/mood/profiles":
            self._send_json(200, {"profiles": MOOD_PROFILES})
            return

        if path == "/api/mood/history":
            try:
                limit = max(1, min(100, int(query.get("limit", ["24"])[0])))
            except ValueError:
                limit = 24
            self._send_json(200, {"history": get_mood_history(limit)})
            return

        if path == "/api/calendar":
            self._send_json(200, {"events": get_calendar_events()})
            return

        if path == "/api/weather":
            city_id = query.get("city", ["san-francisco"])[0]
            unit = query.get("unit", ["C"])[0]
            lat_param = query.get("lat", [None])[0]
            lon_param = query.get("lon", [None])[0]
            try:
                lat = float(lat_param) if lat_param is not None else None
                lon = float(lon_param) if lon_param is not None else None
            except ValueError:
                lat, lon = None, None
            weather = fetch_weather(city_id, lat=lat, lon=lon, unit=unit)
            self._send_json(200, {"weather": weather, "cities": list(PRESET_CITIES.values())})
            return

        if path == "/api/context":
            city_id = query.get("city", ["san-francisco"])[0]
            unit = query.get("unit", ["C"])[0]
            history = get_mood_history(100)
            latest_mood = history[0]["mood"] if history else "calm"
            self._send_json(
                200,
                {
                    "profiles": MOOD_PROFILES,
                    "history": history,
                    "latestMood": latest_mood,
                    "events": get_calendar_events(),
                    "weather": fetch_weather(city_id, unit=unit),
                    "cities": [
                        {"id": c["id"], "name": c["name"], "region": c["region"]}
                        for c in PRESET_CITIES.values()
                    ],
                },
            )
            return

        self._send_json(404, {"error": f"Unknown endpoint: {path}"})

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json()
        except (json.JSONDecodeError, ValueError) as exc:
            self._send_json(400, {"error": str(exc)})
            return

        if path == "/api/mood/analyze":
            try:
                result = score_mood_from_metrics(body)
            except (ValueError, TypeError):
                self._send_json(400, {"error": "Metrics must be numbers"})
                return
            save = bool(body.get("record", True))
            if save:
                source = str(body.get("source", "camera"))
                note = str(body.get("note", "Local 4-state mood check"))
                entry = log_mood(
                    result["mood"],
                    result["confidence"],
                    result["valence"],
                    result["arousal"],
                    source,
                    note,
                )
                result["entry"] = entry
            self._send_json(200, result)
            return

        if path == "/api/mood/log":
            mood = normalize_mood(str(body.get("mood", "")))
            raw_mood = str(body.get("mood", "")).strip().lower().replace(" ", "_").replace("-", "_")
            if raw_mood not in MOOD_PROFILES and raw_mood not in LEGACY_MOOD_MAP:
                self._send_json(400, {"error": "Mood must be one of: calm, stressed, emotionally_broken, focused"})
                return
            confidence = float(body.get("confidence", 0.92))
            valence = float(body.get("valence", 0.65))
            arousal = float(body.get("arousal", 0.45))
            source = str(body.get("source", "manual"))
            note = str(body.get("note", ""))
            entry = log_mood(mood, confidence, valence, arousal, source, note)
            self._send_json(201, {"entry": entry, "profile": MOOD_PROFILES[mood]})
            return

        if path == "/api/calendar":
            title = str(body.get("title", "")).strip()
            event_time = str(body.get("time", "")).strip()
            category = str(body.get("category", "Personal")).strip() or "Personal"
            location = str(body.get("location", "")).strip()
            notes = str(body.get("notes", "")).strip()
            if not title or not event_time:
                self._send_json(400, {"error": "Title and time are required"})
                return
            now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
            with sqlite3.connect(DB_PATH) as conn:
                cur = conn.execute(
                    """
                    INSERT INTO calendar_events (title, event_time, category, location, notes, completed, created_at)
                    VALUES (?, ?, ?, ?, ?, 0, ?)
                    """,
                    (title[:120], event_time[:16], category[:40], location[:120], notes[:300], now_iso),
                )
                new_id = cur.lastrowid
                conn.commit()
            self._send_json(
                201,
                {
                    "event": {
                        "id": new_id,
                        "title": title[:120],
                        "time": event_time[:16],
                        "category": category[:40],
                        "location": location[:120],
                        "notes": notes[:300],
                        "completed": False,
                        "createdAt": now_iso,
                    }
                },
            )
            return

        self._send_json(404, {"error": f"Unknown endpoint: {path}"})

    def do_PATCH(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path.startswith("/api/calendar/"):
            id_str = path.split("/")[-1]
            if not id_str.isdigit():
                self._send_json(400, {"error": "Invalid event ID"})
                return
            event_id = int(id_str)
            try:
                body = self._read_json()
            except (json.JSONDecodeError, ValueError) as exc:
                self._send_json(400, {"error": str(exc)})
                return
            completed = 1 if body.get("completed") else 0
            with sqlite3.connect(DB_PATH) as conn:
                cur = conn.execute(
                    "UPDATE calendar_events SET completed = ? WHERE id = ?",
                    (completed, event_id),
                )
                conn.commit()
                if cur.rowcount == 0:
                    self._send_json(404, {"error": "Event not found"})
                    return
            self._send_json(200, {"ok": True, "id": event_id, "completed": bool(completed)})
            return

        self._send_json(404, {"error": f"Unknown endpoint: {path}"})

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path.startswith("/api/calendar/"):
            id_str = path.split("/")[-1]
            if not id_str.isdigit():
                self._send_json(400, {"error": "Invalid event ID"})
                return
            event_id = int(id_str)
            with sqlite3.connect(DB_PATH) as conn:
                cur = conn.execute("DELETE FROM calendar_events WHERE id = ?", (event_id,))
                conn.commit()
                if cur.rowcount == 0:
                    self._send_json(404, {"error": "Event not found"})
                    return
            self._send_json(200, {"ok": True, "deletedId": event_id})
            return

        if path == "/api/mood/history":
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute("DELETE FROM mood_history")
                conn.commit()
            self._send_json(200, {"ok": True})
            return

        if path.startswith("/api/mood/history/"):
            id_str = path.split("/")[-1]
            if not id_str.isdigit():
                self._send_json(400, {"error": "Invalid mood entry ID"})
                return
            entry_id = int(id_str)
            with sqlite3.connect(DB_PATH) as conn:
                cur = conn.execute("DELETE FROM mood_history WHERE id = ?", (entry_id,))
                conn.commit()
                if cur.rowcount == 0:
                    self._send_json(404, {"error": "Mood entry not found"})
                    return
            self._send_json(200, {"ok": True, "deletedId": entry_id})
            return

        self._send_json(404, {"error": f"Unknown endpoint: {path}"})


def main() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), MirrorRequestHandler)
    print(f"[python-backend] Lumina Python {sys.version.split()[0]} server listening on http://{HOST}:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
