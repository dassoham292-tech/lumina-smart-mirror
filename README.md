<h1 align="center">Lumina: Emotion-Responsive Smart Mirror</h1>

<p align="center">
  A web-based smart mirror that adapts its lighting, visuals and sound to your mood.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg" alt="MIT License" />
</p>

<p align="center">
  <a href="https://lumina-smart-mirror.onrender.com"><strong>Live Demo</strong></a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#api-reference">API</a> •
  <a href="#privacy">Privacy</a>
</p>

<p align="center">
  <img src="assets/lumina-smart-mirror.png" alt="Lumina smart mirror dashboard in Calm mode" width="900" />
</p>

## Features

- **Four mood profiles:** Calm, Stressed, Emotionally Broken and Focused, each with its own lighting, backdrop, quotes and soundscape
- **Camera mood scan:** automatic check every 30 seconds using frame metrics such as brightness and motion
- **Gemini expression check:** with the camera on, **Scan mood** sends one frame to Gemini for analysis
- **Live voice companion:** two-way conversation that can change the mood, music and brightness or add calendar events
- **Ambient soundscapes:** generated in the browser with the Web Audio API, with no audio files
- **Guided breathing:** opens automatically for Stressed and Emotionally Broken
- **Dashboard:** clock, weather from Open-Meteo (°C or °F), daily schedule, mood log and journal

## Mood profiles

| Mood | Lighting | Theme | Soundscape |
| --- | --- | --- | --- |
| Calm | 5200K | Coastal Mist | Mist Horizon |
| Stressed | 4000K | Eucalyptus Dusk | Moss & Rain |
| Emotionally Broken | 2700K | Ember Sanctuary | Gentle Shelter |
| Focused | 6200K | Nordic Alabaster | Clear Pulse |

> These are application-defined profiles. They are not a clinical or diagnostic assessment.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Server | Node.js, Express, WebSocket (`ws`) |
| Backend | Python standard library HTTP server |
| Storage | SQLite |
| AI | Google Gemini API (text, vision and live voice) |
| Weather | Open-Meteo |

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>React app] -->|HTTP and WebSocket| S[Express server]
    B -->|Weather| W[Open-Meteo]
    S -->|/api/py| P[Python backend]
    P --> D[(SQLite)]
    S -->|Reflections, vision, voice| G[Gemini API]
```

If the Python backend cannot start, the server falls back to a built-in Node store held in memory, so data is lost on restart.

## Getting started

### Prerequisites

- Node.js 22.18 or later, with npm
- Python 3.10 or later, available as `python3`
- A [Gemini API key](https://aistudio.google.com/apikey) (optional, for AI features)

No `pip install` is needed.

### Installation

```bash
git clone https://github.com/dassoham292-tech/lumina-smart-mirror.git
cd lumina-smart-mirror
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

In `.env`, replace the placeholder with your key, or leave it empty to run without AI features:

```env
GEMINI_API_KEY=your_gemini_api_key
```

### Run

```bash
npm run dev
```

Open <http://localhost:3000> and allow camera, microphone and location access as needed.

### Production

```bash
npm run build
NODE_ENV=production npm start
```

### Docker

```bash
docker build -f dockerfile -t lumina .
docker run -p 3000:3000 -e GEMINI_API_KEY=your_gemini_api_key lumina
```

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Enables reflections, expression check and voice |
| `PORT` | `3000` | Web server port |
| `HOST` | `127.0.0.1` | Web server address (`0.0.0.0` in Docker) |
| `PYTHON_BACKEND_PORT` | `8001` | Internal Python backend port |
| `NODE_ENV` | unset | Set to `production` to serve the built app |

## Usage

| Control | What it does |
| --- | --- |
| Camera | Turns the mirror camera and auto-scan on or off |
| Scan mood | Runs a mood check (turn the camera on first) |
| Lighting | Adjusts brightness and reflection |
| Talk to Mirror | Opens the live voice panel, with four voices |
| Sound | Plays and switches soundscapes |
| Mood Log | Shows history, trends and journal entries |
| Schedule | Manages today's events |
| `Esc` | Closes open panels |

## API reference

### Data endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status and active backend |
| `GET` | `/api/py/health` | Backend health check |
| `GET` | `/api/py/context` | Profiles, history, events and weather |
| `GET` | `/api/py/mood/profiles` | Mood profiles |
| `POST` | `/api/py/mood/analyze` | Classify frame metrics |
| `POST` | `/api/py/mood/log` | Record a mood |
| `GET`, `DELETE` | `/api/py/mood/history` | Read or clear history |
| `DELETE` | `/api/py/mood/history/:id` | Delete one entry |
| `GET`, `POST` | `/api/py/calendar` | List or add events |
| `PATCH`, `DELETE` | `/api/py/calendar/:id` | Update or delete an event |
| `GET` | `/api/py/weather` | Weather lookup |

### AI endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/mirror/reflect` | Generate a reflection |
| `POST` | `/api/mirror/analyze-expression` | Analyze a camera frame |
| `WebSocket` | `/live` | Live voice session |

## Project structure

```text
lumina-smart-mirror/
├── assets/              # README images
├── backend/app.py       # Python API and SQLite storage
├── server/              # Node fallback store
├── src/
│   ├── components/      # UI components
│   ├── hooks/           # Live voice hook
│   ├── types/           # Shared types
│   └── utils/           # API, weather, audio and mirror logic
├── server.ts            # Express server and Gemini bridge
├── dockerfile
└── package.json
```

## Testing

```bash
npx tsx --test src/utils/mirrorLogic.test.ts   # unit tests
npm run lint                                   # type check
python3 -m py_compile backend/app.py           # Python syntax check
```

## Privacy

- The automatic scan sends numeric frame metrics, not images, to the app's backend.
- **Scan mood** with the camera on sends a still image to Gemini.
- Voice sessions stream microphone audio to Gemini.
- Weather requests go from your browser to Open-Meteo with the selected or current coordinates.
- Mood history, journal notes and events are stored on the server.

> [!WARNING]
> Lumina has **no user accounts or authentication**. All visitors to one deployment share the same mood history and calendar, and can use its Gemini quota. Do not enter private information on a shared or public instance.

## Roadmap

- Physical mirror and IoT lighting integration
- Dedicated emotion recognition model
- Personalized recommendations from long-term patterns
- Smart home integration

## License

Released under the [MIT License](LICENSE).

---

<p align="center">Developed by <a href="https://github.com/dassoham292-tech">Soham Das</a></p>
