import "dotenv/config";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import express from "express";
import { WebSocketServer, type WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from "@google/genai";
import {
  fallbackAddCalendarEvent,
  fallbackLogMood,
  handleFallbackApi,
} from "./server/mirrorFallback.ts";

const PORT = Number(process.env.PORT || 3000);
const PY_PORT = Number(process.env.PYTHON_BACKEND_PORT || 8001);
const PY_BASE = `http://127.0.0.1:${PY_PORT}`;
const isProd = process.env.NODE_ENV === "production";

// Shared Gemini clients (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const MIRROR_TOOLS: FunctionDeclaration[] = [
  {
    name: "set_mirror_mood",
    description:
      "Change the smart mirror emotional state, ambient lighting color temperature, quote, and soundscape.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        mood: {
          type: Type.STRING,
          description: "Target mood strictly one of: calm, stressed, emotionally_broken, or focused.",
        },
        reason: {
          type: Type.STRING,
          description: "Short human-friendly note about why the mood changed.",
        },
      },
      required: ["mood"],
    },
  },
  {
    name: "control_soundscape",
    description: "Play, pause, or switch the ambient soundscape playing through the smart mirror.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: "One of: play, pause, next, prev.",
        },
        trackId: {
          type: Type.STRING,
          description: "Optional track ID: mist-horizon, moss-rain, gentle-shelter, clear-pulse.",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "adjust_lighting",
    description: "Adjust the smart mirror perimeter lighting brightness percentage.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        brightness: {
          type: Type.NUMBER,
          description: "Brightness level from 15 to 100.",
        },
      },
      required: ["brightness"],
    },
  },
  {
    name: "add_calendar_event",
    description: "Add a new event or reminder to today's mirror schedule stored in the Python SQLite backend.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short event title." },
        time: { type: Type.STRING, description: "24-hour time formatted HH:MM, e.g. 17:30." },
        category: { type: Type.STRING, description: "Wellness, Work, Focus, or Personal." },
      },
      required: ["title", "time"],
    },
  },
];

let pyProcess: ChildProcess | null = null;
let pythonAvailable = false;

async function waitForPython(timeoutMs = 7000, shouldStop?: () => boolean): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (shouldStop?.()) return false;
    try {
      const res = await fetch(`${PY_BASE}/api/health`, {
        signal: AbortSignal.timeout(800),
      });
      if (res.ok) return true;
    } catch {
      // Wait for startup
    }
    if (shouldStop?.()) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function ensurePythonBackend(): Promise<void> {
  const alreadyUp = await waitForPython(400);
  if (alreadyUp) {
    pythonAvailable = true;
    console.log(`[server] Reusing running Python backend on ${PY_BASE}`);
    return;
  }

  const scriptPath = path.resolve(process.cwd(), "backend", "app.py");
  if (!fs.existsSync(scriptPath)) {
    console.warn(`[server] Python backend script missing at ${scriptPath}; using built-in Node store.`);
    pythonAvailable = false;
    return;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    let spawnStopped = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    try {
      const child = spawn("python3", [scriptPath], {
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          PYTHON_BACKEND_PORT: String(PY_PORT),
          PYTHON_BACKEND_HOST: "127.0.0.1",
        },
      });
      pyProcess = child;

      child.on("error", (err) => {
        spawnStopped = true;
        console.warn(
          `[server] Python backend unavailable (${err.message}); falling back to built-in Node store.`
        );
        pythonAvailable = false;
        pyProcess = null;
        done();
      });

      child.stdout?.on("data", (chunk) => {
        process.stdout.write(chunk);
      });
      child.stderr?.on("data", (chunk) => {
        process.stderr.write(chunk);
      });
      child.on("exit", (code) => {
        spawnStopped = true;
        if (code !== null && code !== 0) {
          console.warn(`[server] Python backend exited with code ${code}; using built-in Node store.`);
        }
        pythonAvailable = false;
        pyProcess = null;
        done();
      });

      waitForPython(4500, () => spawnStopped).then((ready) => {
        if (spawnStopped) {
          done();
          return;
        }
        pythonAvailable = ready;
        if (!ready) {
          console.warn("[server] Python backend not reachable; using built-in Node store.");
        }
        done();
      });
    } catch (err) {
      spawnStopped = true;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[server] Could not spawn python3 (${msg}); using built-in Node store.`);
      pythonAvailable = false;
      done();
    }
  });
}

function cleanupChild() {
  if (pyProcess && !pyProcess.killed) {
    try {
      pyProcess.kill("SIGTERM");
    } catch {
      // ignore
    }
    pyProcess = null;
  }
}

process.on("SIGINT", () => {
  cleanupChild();
  process.exit(0);
});
process.on("SIGTERM", () => {
  cleanupChild();
  process.exit(0);
});
process.on("exit", cleanupChild);

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Lightweight health endpoint for deployment readiness checks
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, backend: pythonAvailable ? "python3" : "node-fallback" });
  });

  // Proxy all /api/py/* requests to the Python 3.11 backend, with automatic Node fallback
  app.use("/api/py", async (req, res) => {
    if (pythonAvailable) {
      const targetUrl = `${PY_BASE}/api${req.url}`;
      try {
        const headers: Record<string, string> = {
          Accept: "application/json",
        };
        const hasBody = !["GET", "HEAD"].includes(req.method.toUpperCase());
        if (hasBody) {
          headers["Content-Type"] = "application/json";
        }

        const upstream = await fetch(targetUrl, {
          method: req.method,
          headers,
          body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
          signal: AbortSignal.timeout(8000),
        });

        const contentType = upstream.headers.get("content-type") || "application/json";
        const text = await upstream.text();
        res.status(upstream.status).set("Content-Type", contentType).send(text);
        return;
      } catch {
        res.status(502).json({ error: "Python backend did not respond." });
        return;
      }
    }

    try {
      const fallback = await handleFallbackApi(
        req.method,
        req.url,
        (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>
      );
      res.status(fallback.status).json(fallback.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Backend request failed";
      res.status(500).json({ error: msg });
    }
  });

  // Optional personalized reflection text powered by Gemini Helium (free tier)
  app.post("/api/mirror/reflect", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured." });
      return;
    }
    const { mood = "calm", weatherSummary = "", nextEvent = "" } = req.body ?? {};
    const prompt = [
      `Current mood: ${String(mood).slice(0, 40)}.`,
      weatherSummary ? `Local weather: ${String(weatherSummary).slice(0, 120)}.` : "",
      nextEvent ? `Upcoming schedule item: ${String(nextEvent).slice(0, 120)}.` : "",
      "Write one serene, grounded reflective quote or encouragement sentence (14 to 24 words) suitable for a quiet smart mirror. No hashtags, no emojis, no quotation marks.",
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction:
          "You are Lumina, an understated architectural smart mirror. Respond with a single calm, poetic, practical sentence without clichés or exclamation marks.",
        generation_config: {
          thinking_level: "minimal",
        },
        store: false,
      });
      const text = (interaction.output_text || "").trim().replace(/^["']|["']$/g, "");
      if (!text) {
        res.status(502).json({ error: "No reflection generated." });
        return;
      }
      res.json({ quote: text, author: "Lumina Reflection" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Reflection request failed";
      res.status(500).json({ error: message });
    }
  });

  // Multimodal 4-state expression check powered by Gemini Helium (camera opt-in)
  app.post("/api/mirror/analyze-expression", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured." });
      return;
    }
    const { imageBase64, mimeType = "image/jpeg" } = req.body ?? {};
    if (!imageBase64 || typeof imageBase64 !== "string") {
      res.status(400).json({ error: "Camera image frame is required." });
      return;
    }
    if (imageBase64.length > 1_800_000) {
      res.status(413).json({ error: "Image frame is too large." });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "image",
            mime_type: String(mimeType).startsWith("image/") ? String(mimeType) : "image/jpeg",
            data: imageBase64,
          },
          {
            type: "text",
            text:
              "Carefully observe the person's facial expression, eye tension, brow, mouth, and posture in this mirror frame. " +
              "Classify their current emotional state strictly into one of: calm, stressed, emotionally_broken, focused. " +
              "Provide calibrated probabilities summing to roughly 1.0 for all four states, a gentle 1-sentence observation, and a fitting supportive quote.",
          },
        ],
        system_instruction:
          "You are Lumina, a compassionate, privacy-first smart mirror emotion observer. Be careful, respectful, and nuanced. If the user appears visibly distressed, tearful, deeply downcast, or heartbroken, classify as emotionally_broken; if tense, furrowed, or overwhelmed, stressed; if steady, engaged, and attentive, focused; otherwise calm.",
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              mood: {
                type: "string",
                enum: ["calm", "stressed", "emotionally_broken", "focused"],
              },
              confidence: { type: "number" },
              probabilities: {
                type: "object",
                properties: {
                  calm: { type: "number" },
                  stressed: { type: "number" },
                  emotionally_broken: { type: "number" },
                  focused: { type: "number" },
                },
                required: ["calm", "stressed", "emotionally_broken", "focused"],
              },
              observation: { type: "string" },
              quote: { type: "string" },
            },
            required: ["mood", "confidence", "probabilities", "observation", "quote"],
          },
        },
        store: false,
      });

      const parsed = JSON.parse((interaction.output_text || "{}").trim()) as {
        mood: string;
        confidence: number;
        probabilities: Record<string, number>;
        observation: string;
        quote: string;
      };

      // Log into Python SQLite backend
      const valenceMap: Record<string, number> = {
        calm: 0.72,
        focused: 0.62,
        stressed: 0.34,
        emotionally_broken: 0.22,
      };
      const arousalMap: Record<string, number> = {
        calm: 0.32,
        focused: 0.56,
        stressed: 0.78,
        emotionally_broken: 0.24,
      };

      let savedEntry: unknown = undefined;
      if (pythonAvailable) {
        try {
          const pyRes = await fetch(`${PY_BASE}/api/mood/log`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mood: parsed.mood,
              confidence: parsed.confidence,
              valence: valenceMap[parsed.mood] ?? 0.5,
              arousal: arousalMap[parsed.mood] ?? 0.4,
              source: "camera-vision",
              note: String(parsed.observation || "Expression check").slice(0, 180),
            }),
          });
          if (pyRes.ok) {
            const pyData = (await pyRes.json()) as { entry?: unknown };
            savedEntry = pyData.entry;
          }
        } catch {
          pythonAvailable = false;
        }
      }
      if (!savedEntry) {
        savedEntry = fallbackLogMood({
          mood: parsed.mood,
          confidence: parsed.confidence,
          valence: valenceMap[parsed.mood] ?? 0.5,
          arousal: arousalMap[parsed.mood] ?? 0.4,
          source: "camera-vision",
          note: String(parsed.observation || "Expression check").slice(0, 180),
        });
      }

      res.json({
        mood: parsed.mood,
        confidence: parsed.confidence,
        valence: valenceMap[parsed.mood] ?? 0.5,
        arousal: arousalMap[parsed.mood] ?? 0.4,
        probabilities: parsed.probabilities,
        observation: parsed.observation,
        quote: { text: parsed.quote, author: "Lumina Reflection" },
        analyzedAt: new Date().toISOString(),
        entry: savedEntry,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Expression analysis failed";
      res.status(500).json({ error: message });
    }
  });

  // Live API WebSocket bridge
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: "/live",
    verifyClient: ({ origin, req }: { origin: string; req: http.IncomingMessage }) =>
      origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}`,
  });
  wss.on("error", (err) => {
    console.warn("[server] WebSocketServer error:", err.message);
  });

  wss.on("connection", async (clientWs, req) => {
    if (!process.env.GEMINI_API_KEY) {
      sendWsJson(clientWs, {
        type: "error",
        message: "Voice assistant requires a GEMINI_API_KEY in Settings > Secrets.",
      });
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || "/live", `http://localhost:${PORT}`);
    const voiceName = reqUrl.searchParams.get("voice") || "Zephyr";
    const initialMood = reqUrl.searchParams.get("mood") || "calm";
    const initialWeather = reqUrl.searchParams.get("weather") || "";
    const initialSchedule = reqUrl.searchParams.get("schedule") || "";

    let closed = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const systemInstruction = [
      "You are Lumina, a calm, observant, deeply empathetic smart mirror voice companion speaking directly to someone looking in the mirror.",
      "The mirror specifically monitors four emotional states: calm, stressed, emotionally_broken, and focused.",
      "If the user sounds emotionally broken, overwhelmed, tearful, or hopeless, respond with gentle warmth, short grounding sentences, and encourage reaching out to a trusted person without sounding clinical or dismissive.",
      "Keep spoken answers concise (1 to 3 natural sentences), gentle, grounded, and practical—never robotic or overly enthusiastic.",
      `Current mirror context — Mood: ${initialMood}. ${initialWeather ? `Weather: ${initialWeather}.` : ""} ${initialSchedule ? `Today's schedule: ${initialSchedule}.` : ""}`,
      "You can call tools to change the mirror's mood/lighting (`set_mirror_mood` with calm, stressed, emotionally_broken, or focused), control the ambient music (`control_soundscape`), adjust brightness (`adjust_lighting`), or add a calendar event (`add_calendar_event`).",
    ]
      .filter(Boolean)
      .join(" ");

    clientWs.on("error", () => {
      closed = true;
    });

    try {
      session = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: MIRROR_TOOLS }],
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            sendWsJson(clientWs, { type: "ready", voice: voiceName, model: "gemini-4-live" });
          },
          onmessage: async (message: LiveServerMessage) => {
            if (closed) return;
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              sendWsJson(clientWs, {
                type: "input_transcript",
                text: sc.inputTranscription.text,
              });
            }
            if (sc?.outputTranscription?.text) {
              sendWsJson(clientWs, {
                type: "output_transcript",
                text: sc.outputTranscription.text,
              });
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendWsJson(clientWs, {
                  type: "audio",
                  data: part.inlineData.data,
                });
              }
            }
            if (sc?.interrupted) {
              sendWsJson(clientWs, { type: "interrupted" });
            }
            if (sc?.turnComplete) {
              sendWsJson(clientWs, { type: "turn_complete" });
            }

            for (const call of message.toolCall?.functionCalls ?? []) {
              const callId = call.id || `${call.name}-${Date.now()}`;
              // Persist calendar additions directly through Python backend
              if (call.name === "add_calendar_event") {
                const args = (call.args || {}) as Record<string, unknown>;
                const title = String(args.title || "Mirror reminder");
                const time = String(args.time || "17:00");
                const category = String(args.category || "Personal");
                let created: { event?: unknown } | null = null;
                let ok = false;

                if (pythonAvailable) {
                  try {
                    const pyRes = await fetch(`${PY_BASE}/api/calendar`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ title, time, category }),
                    });
                    if (pyRes.ok) {
                      created = (await pyRes.json()) as { event?: unknown };
                      ok = true;
                    }
                  } catch {
                    pythonAvailable = false;
                  }
                }
                if (!ok) {
                  created = { event: fallbackAddCalendarEvent({ title, time, category }) };
                  ok = true;
                }

                sendWsJson(clientWs, {
                  type: "tool_event",
                  name: call.name,
                  args,
                  result: created,
                });
                session?.sendToolResponse({
                  functionResponses: [
                    {
                      id: callId,
                      name: call.name,
                      response: { ok, event: created?.event ?? null },
                    },
                  ],
                });
              } else {
                // Forward UI mirror actions to browser and acknowledge
                const args = (call.args || {}) as Record<string, unknown>;
                sendWsJson(clientWs, {
                  type: "tool_event",
                  name: call.name,
                  args,
                });
                session?.sendToolResponse({
                  functionResponses: [
                    {
                      id: callId,
                      name: call.name,
                      response: { ok: true, applied: args },
                    },
                  ],
                });
              }
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : "Live voice session error";
            sendWsJson(clientWs, { type: "error", message: msg });
          },
          onclose: () => {
            if (!closed) {
              sendWsJson(clientWs, { type: "closed" });
            }
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect to gemini-4-live";
      sendWsJson(clientWs, { type: "error", message: msg });
      clientWs.close();
      return;
    }

    clientWs.on("message", (raw) => {
      if (closed || !session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          video?: string;
          context?: string;
        };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.video) {
          session.sendRealtimeInput({
            video: { data: msg.video, mimeType: "image/jpeg" },
          });
        } else if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === "context" && msg.context && typeof session.sendContextUpdate === "function") {
          try {
            session.sendContextUpdate({ systemInstruction: msg.context });
          } catch {
            // Optional API across versions
          }
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    clientWs.on("close", () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore
      }
      session = null;
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send("Build artifacts not found. Run npm run build first.");
      }
    });
  }

  // Bind HTTP port immediately so Cloud Run startup healthchecks pass without waiting on python3
server.listen(PORT, process.env.HOST || "127.0.0.1", () => {
    console.log(`[server] Lumina Smart Mirror listening on http://localhost:${PORT}`);
  });

  // Start Python backend asynchronously (non-fatal if python3 is unavailable in deployment)
  ensurePythonBackend().catch(() => {
    pythonAvailable = false;
  });
}

startServer().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  cleanupChild();
  process.exit(1);
});
