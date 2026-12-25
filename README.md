# Lumina — Emotion-Responsive Smart Mirror

Lumina is a full-stack, emotion-responsive smart mirror featuring a **Python 3.11 + SQLite** backend, a **React + Vite + Tailwind CSS** mirror display, adaptive ambient lighting and soundscapes, live weather (Open-Meteo), calendar management, and real-time voice conversations powered by **`gemini-4-live`**.

It classifies and responds to four emotional states:

- **Calm** (`5200K` · Coastal Mist · *Mist Horizon*)
- **Stressed** (`4000K` · Eucalyptus Dusk · *Moss & Rain*)
- **Emotionally Broken** (`2700K` · Ember Sanctuary · *Gentle Shelter* + gentle grounding cue)
- **Focused** (`6200K` · Nordic Alabaster · *Clear Pulse*)

## About

Lumina combines camera-based mood analysis, real-time Gemini voice interactions, adaptive lighting, ambient audio, weather, calendar management, and mood history in a polished mirror interface. It is designed as an interactive, privacy-conscious companion that keeps local mood and schedule data in SQLite while offering optional cloud-powered AI features.

---

## Features

- **4-State Emotion Detection** — Local camera frame metric analysis scored by the Python backend (`/api/py/mood/analyze`), plus opt-in multimodal facial expression analysis (`/api/mirror/analyze-expression`) when the webcam is enabled.
- **Live Voice Conversations (`gemini-4-live`)** — Real-time bidirectional audio over WebSocket (`/live`) with live transcription, voice selection (`Zephyr`, `Kore`, `Puck`, `Charon`), interruption support, and tool calls to adjust mood, lighting, ambient soundscapes, and calendar events.
- **Adaptive Lighting & Curated Visuals** — Cross-fading architectural glass mood backdrops, perimeter LED glow halo, brightness slider, and reflection opacity control.
- **Ambient Soundscapes** — Built-in Web Audio API synthesizer tailored to each emotional state (no external audio files required).
- **Schedule & Mood History (SQLite)** — Add, complete, and delete daily events and view your emotional valence trend chart, persisted in `backend/mirror_data.db`.
- **Live Weather** — Powered by Open-Meteo via the Python backend with city presets, browser GPS support, and `°C / °F` switching (with offline fallback estimates).

---

## Prerequisites

Make sure the following are installed on your machine:

- **Node.js** `20+` (or `22+` recommended) and **npm**
- **Python** `3.10+` (`3.11` used in development) — uses only the Python standard library (`http.server`, `sqlite3`, `urllib`), so **no `pip install` is needed**
- Optional: A **Gemini API key** (needed for `gemini-4-live` voice conversations, webcam **Check expression**, and AI-generated **New reflection** quotes)

> **Note:** On macOS/Linux, confirm `python3` is available on your `PATH` by running `python3 --version`. If you are on Windows and your command is `python` instead of `python3`, run the Python backend separately (see below) or alias `python3`.

---

## Running Locally

### 1. Install Node dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Edit `.env` and add your Gemini API key:

```env
GEMINI_API_KEY="your-gemini-api-key-here"
```

*(Without `GEMINI_API_KEY`, the clock, weather, SQLite calendar, mood log, lighting, soundscapes, and local Python 4-state mood scorer still work; voice chat, webcam expression checks, and AI quote refreshes require the key.)*

### 3. Start the app (development)

```bash
npm run dev
```

This single command automatically:
1. Spawns the Python backend (`backend/app.py`) on `http://127.0.0.1:8001`
2. Creates and seeds `backend/mirror_data.db` on first boot
3. Starts the Express server, Vite middleware, and `/live` WebSocket bridge on **`http://localhost:3000`**

Open **`http://localhost:3000`** in your browser. Allow camera/microphone/location permissions when prompted for live webcam scanning, voice conversations, and GPS weather.

---

## Running the Python Backend Separately (Optional)

If you want to run or inspect the Python backend in its own terminal (or if your OS invokes `python` instead of `python3`), start it first:

```bash
PYTHON_BACKEND_PORT=8001 python3 backend/app.py
```

When you run `npm run dev` afterward, `server.ts` detects that `http://127.0.0.1:8001/api/health` is already live and automatically reuses it.

---

## Production Build & Start

```bash
npm run build
NODE_ENV=production npm start
```

The production server listens on `http://localhost:3000` (configurable via `PORT`).

---

## Tests & Type Checking

Run the frontend unit tests:

```bash
npx tsx --test src/utils/mirrorLogic.test.ts
```

Verify the Python syntax and 4-state scorer:

```bash
python3 -m py_compile backend/app.py
```

Run TypeScript type checking:

```bash
npm run lint
```

---

## Project Structure

```text
├── backend/
│   ├── app.py                 # Python 3.11 stdlib HTTP + SQLite backend
│   └── mirror_data.db         # Auto-created SQLite database (calendar & mood log)
├── server.ts                  # Express + Vite + Python spawner/proxy + Gemini Live WS
├── src/
│   ├── App.tsx                # Main mirror UI shell and state orchestration
│   ├── index.css              # Tailwind v4 theme variables, fonts, sliders
│   ├── components/            # MirrorBackdrop, WeatherWidget, VoiceDrawer, Lighting/Music popovers, ScheduleDrawer
│   ├── hooks/useLiveVoice.ts  # 16kHz mic capture & 24kHz PCM playback for gemini-4-live
│   ├── types/mirror.ts        # Shared TypeScript types
│   └── utils/                 # Pure mood/frame logic, unit tests, API client, Web Audio synthesizer
└── .env.example               # Environment variable template
```

## API Endpoints

- **Python Backend** (proxied at `/api/py/*`):
  - `GET /api/py/health` — Backend status check
  - `GET /api/py/context` — Hydrates profiles, mood history, calendar events, and weather
  - `POST /api/py/mood/analyze` — Scores anonymized frame metrics into `calm`, `stressed`, `emotionally_broken`, or `focused`
  - `GET / POST / DELETE /api/py/mood/history` — Read, log, or clear mood entries
  - `GET / POST / PATCH / DELETE /api/py/calendar` — Full calendar CRUD
  - `GET /api/py/weather` — Live Open-Meteo weather lookup (`?city=...&unit=C|F` or `?lat=...&lon=...`)
- **Node / Gemini Endpoints**:
  - `POST /api/mirror/reflect` — Generates a short contextual reflection quote (`gemini-helium`)
  - `POST /api/mirror/analyze-expression` — Opt-in webcam frame 4-state expression check (`gemini-helium`)
  - `WS /live` — Real-time voice conversation bridge (`gemini-4-live`)

## Troubleshooting

- **Python backend fails to start:** Verify `python3` is installed (`python3 --version`) and port `8001` is free, or run `PYTHON_BACKEND_PORT=8002` with both `backend/app.py` and `npm run dev`.
- **Voice or expression check returns an error:** Check that `GEMINI_API_KEY` is set in `.env` and restart `npm run dev`.
- **Camera or microphone blocked:** Browsers require `localhost` or `https://` for `getUserMedia`. Confirm site permissions in your browser address bar.
