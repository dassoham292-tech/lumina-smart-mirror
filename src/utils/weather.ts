import type { WeatherData } from "../types/mirror";

// Weather is fetched by the browser, so Open-Meteo sees the visitor's IP, not Render's.
const CITIES: Record<string, { name: string; region: string; lat: number; lon: number }> = {
  "san-francisco": { name: "San Francisco", region: "CA", lat: 37.7749, lon: -122.4194 },
  tokyo: { name: "Tokyo", region: "JP", lat: 35.6762, lon: 139.6503 },
  london: { name: "London", region: "UK", lat: 51.5072, lon: -0.1276 },
  "new-york": { name: "New York", region: "NY", lat: 40.7128, lon: -74.006 },
  bengaluru: { name: "Bengaluru", region: "IN", lat: 12.9716, lon: 77.5946 },
};

const CONDITIONS: Record<number, string> = {
  0: "Clear Sky", 1: "Mostly Clear", 2: "Partly Cloudy", 3: "Overcast",
  45: "Fog", 48: "Rime Fog", 51: "Light Drizzle", 53: "Drizzle", 55: "Heavy Drizzle",
  61: "Light Rain", 63: "Rain", 65: "Heavy Rain", 71: "Light Snow", 73: "Snow", 75: "Heavy Snow",
  80: "Showers", 81: "Showers", 82: "Heavy Showers", 95: "Thunderstorm",
};

let lastGps: { lat: number; lon: number } | null = null;

export async function fetchWeather(params: {
  city?: string;
  unit?: "C" | "F";
  lat?: number;
  lon?: number;
}): Promise<{ weather: WeatherData }> {
  const unit = params.unit ?? "C";
  if (params.lat !== undefined && params.lon !== undefined) {
    lastGps = { lat: params.lat, lon: params.lon };
  }
  const gps = params.city === "gps" ? lastGps : null;
  const city = CITIES[params.city ?? ""] ?? CITIES["san-francisco"];
  const { lat, lon } = gps ?? city;

  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m" +
      "&daily=temperature_2m_max,temperature_2m_min&timezone=auto"
  );
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  const data = await res.json();
  const convert = (c: number) => Math.round(unit === "F" ? (c * 9) / 5 + 32 : c);

  return {
    weather: {
      cityId: gps ? "gps" : params.city ?? "san-francisco",
      city: gps ? "Current Location" : city.name,
      region: gps ? "" : city.region,
      temp: convert(data.current.temperature_2m),
      high: convert(data.daily.temperature_2m_max[0]),
      low: convert(data.daily.temperature_2m_min[0]),
      unit,
      humidity: data.current.relative_humidity_2m,
      windKmh: Math.round(data.current.wind_speed_10m),
      code: data.current.weather_code,
      condition: CONDITIONS[data.current.weather_code] ?? "Unknown",
      source: "open-meteo",
      updatedAt: new Date().toISOString(),
    },
  };
}
