# Lumina — Emotion-Responsive Smart Mirror

<p align="center">
  <strong>An intelligent smart mirror that adapts its environment to your emotional state.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-2026-blue?logo=react" />
  <img src="https://img.shields.io/badge/Python-3.11-yellow?logo=python" />
  <img src="https://img.shields.io/badge/SQLite-Database-blue?logo=sqlite" />
  <img src="https://img.shields.io/badge/AI-Gemini-8E75B2?logo=google" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg" />
</p>

<p align="center">
  <a href="https://lumina-smart-mirror.onrender.com">Live Demo</a> •
  <a href="https://github.com/dassoham292-tech/lumina-smart-mirror">Repository</a>
</p>

---

## Overview

**Lumina** is a full-stack, emotion-responsive smart mirror designed to create a more personalized and interactive everyday experience.

By combining webcam-based expression analysis, AI-powered voice interaction, and adaptive environmental controls, Lumina transforms a conventional mirror interface into an intelligent companion.

The system responds to four emotional states — Calm, Stressed, Emotionally Broken, and Focused — by dynamically adjusting ambient lighting, visual themes, and soundscapes.

It also integrates real-time weather information, daily scheduling, mood history, and conversational AI to create a unified smart environment.

## Interface Preview

<p align="center">
  <img src="assets/lumina-smart-mirror.png" alt="Lumina smart mirror interface" width="900" />
</p>

## Key Features

### 🧠 Emotion Detection
- Four-state emotion classification.
- Local camera-frame metric analysis using the Python backend.
- Optional AI-powered facial expression analysis.
- Mood history and emotional trend visualization.

### 💡 Adaptive Environment
- Dynamic lighting temperature based on detected mood.
- Personalized visual themes and ambient backgrounds.
- Adjustable brightness and reflection opacity.
- Smooth visual transitions.

### 🎙️ AI Voice Companion
- Real-time bidirectional voice conversations using Gemini Live.
- Live speech transcription.
- Multiple AI voice options.
- Voice-controlled interaction with mirror features.
- Support for interruptions and contextual tool calls.

### 🎵 Adaptive Soundscapes
- Procedurally generated ambient audio using the Web Audio API.
- Mood-specific sound environments.
- No external audio files required.

### 🌤️ Smart Information Dashboard
- Live weather integration through Open-Meteo.
- Location-based weather support.
- Celsius and Fahrenheit switching.
- Daily schedule and event management.
- Persistent mood history using SQLite.

## Emotion-Based Environment

Lumina adapts its environment according to four supported emotional categories.

| Emotional State | Lighting | Environment |
|---|---|---|
| Calm | 5200K | Coastal Mist |
| Stressed | 4000K | Eucalyptus Dusk |
| Emotionally Broken | 2700K | Ember Sanctuary |
| Focused | 6200K | Nordic Alabaster |

*These are application-defined response profiles, not clinical mood assessments.*

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Python 3.11 |
| Database | SQLite |
| Server | Node.js, Express |
| AI Integration | Google Gemini API |
| Real-Time Communication | WebSockets |
| Audio Processing | Web Audio API |
| Weather | Open-Meteo API |

## System Architecture

Lumina uses a hybrid architecture combining a Python backend with a Node.js application server and a React frontend.

```text
              USER INTERACTION
                     |
                     v
            REACT + VITE FRONTEND
                     |
                     v
             EXPRESS SERVER
              /           \
             /             \
            v               v
      PYTHON BACKEND     GEMINI API
            |               |
            v               v
       SQLITE DB       AI VOICE & VISION
            |
            v
      MOOD / SCHEDULE /
      WEATHER DATA
            |
            v
      ADAPTIVE MIRROR UI
```

### Core Components

- **React Frontend:** Handles the mirror interface, visual effects, user interactions, and application state.
- **Python Backend:** Manages mood analysis, weather requests, calendar operations, and persistent data.
- **Express Server:** Connects frontend services with the Python backend and provides the Gemini WebSocket bridge.
- **SQLite:** Stores calendar events and mood history.
- **Gemini API:** Powers optional AI expression analysis, contextual reflections, and live voice conversations.

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js 22.18+
- npm
- Python 3.10+
- Google Gemini API key (optional, for AI-powered features)

### 1. Clone the Repository

```bash
git clone https://github.com/dassoham292-tech/lumina-smart-mirror.git

cd lumina-smart-mirror
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file using the example configuration:

```bash
cp .env.example .env
```

Add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key
```

The application supports core mirror functionality without an API key. Gemini-dependent features require valid API credentials.

### 4. Run the Application

```bash
npm run dev
```

This starts:
- Python backend on `http://127.0.0.1:8001`
- Express and Vite application server on `http://localhost:3000`
- WebSocket bridge for live voice interaction

Open your browser and navigate to:

```text
http://localhost:3000
```

Allow the necessary browser permissions for camera, microphone, and location-based features.

## API Reference

### Python Backend

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/py/health` | Backend health check |
| GET | `/api/py/context` | Retrieve mirror context |
| POST | `/api/py/mood/analyze` | Analyze mood metrics |
| GET / POST / DELETE | `/api/py/mood/history` | Manage mood history |
| GET / POST / PATCH / DELETE | `/api/py/calendar` | Manage calendar events |
| GET | `/api/py/weather` | Retrieve weather information |

### AI & Real-Time Services

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/mirror/reflect` | Generate contextual reflections |
| POST | `/api/mirror/analyze-expression` | AI-powered expression analysis |
| WebSocket | `/live` | Real-time voice interaction |

## Project Structure

```text
lumina-smart-mirror/
│
├── backend/
│   └── app.py
│
├── public/
│
├── server/
│
├── src/
│   ├── components/
│   ├── hooks/
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   └── index.css
│
├── .env.example
├── server.ts
├── package.json
├── vite.config.ts
└── README.md
```

## Testing & Validation

Run the frontend unit tests:

```bash
npx tsx --test src/utils/mirrorLogic.test.ts
```

Check Python syntax:

```bash
python3 -m py_compile backend/app.py
```

Run TypeScript checks:

```bash
npm run lint
```

## Privacy & Permissions

- Camera and microphone access require explicit browser permissions.
- Webcam-based expression analysis is optional.
- Gemini-powered features require an API key.
- Location access is used for location-based weather information.

Avoid committing API keys or other credentials to version control.

## Future Scope

Potential areas for further development include:

- Integration with physical smart mirrors and IoT lighting systems.
- Improved emotion recognition through dedicated machine learning models.
- Personalized recommendations based on long-term usage patterns.
- Integration with smart home ecosystems.
- Expanded voice assistant capabilities.

## License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.

---

<p align="center">
  <strong>Built with Python, AI, and a vision for smarter everyday interactions.</strong>
</p>

<p align="center">
  Developed by <a href="https://github.com/dassoham292-tech">Soham Das</a>
</p>
