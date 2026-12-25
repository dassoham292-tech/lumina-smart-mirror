import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, Sun } from "lucide-react";
import type { WeatherData } from "../types/mirror";

interface WeatherWidgetProps {
  weather: WeatherData | null;
  onOpenWeather: () => void;
}

function WeatherGlyph({ code }: { code: number }) {
  const cls = "h-5 w-5 text-white/80 stroke-[1.5]";
  if (code === 0 || code === 1) return <Sun className={cls} />;
  if (code === 2 || code === 3) return <Cloud className={cls} />;
  if (code === 45 || code === 48) return <CloudFog className={cls} />;
  if (code >= 51 && code <= 55) return <CloudDrizzle className={cls} />;
  if ((code >= 61 && code <= 65) || (code >= 80 && code <= 82)) return <CloudRain className={cls} />;
  if (code >= 71 && code <= 75) return <CloudSnow className={cls} />;
  if (code >= 95) return <CloudLightning className={cls} />;
  return <Cloud className={cls} />;
}

export function WeatherWidget({ weather, onOpenWeather }: WeatherWidgetProps) {
  if (!weather) {
    return (
      <div className="text-right text-sm text-white/45" aria-live="polite">
        Loading weather...
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenWeather}
      aria-label={`Open weather settings for ${weather.city}, currently ${weather.temp} degrees ${weather.unit}`}
      className="group text-right shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-lg px-2 py-1 -mr-2 transition-colors hover:bg-white/[0.04]"
    >
      <div className="flex items-center justify-end gap-2">
        <WeatherGlyph code={weather.code} />
        <span className="font-mono-tabular text-3xl md:text-4xl font-normal tracking-tight text-white">
          {weather.temp}°
        </span>
      </div>
      <div className="mt-1 flex items-center justify-end gap-1.5 text-xs md:text-[13px] text-white/70 whitespace-nowrap">
        <span className="hidden sm:inline">{weather.condition}</span>
        <span aria-hidden="true" className="hidden sm:inline text-white/30">·</span>
        <span>{weather.city}</span>
      </div>
      <div className="hidden sm:flex mt-0.5 items-center justify-end gap-1.5 font-mono-tabular text-[11px] text-white/45 whitespace-nowrap">
        <span>H {weather.high}°</span>
        <span aria-hidden="true">/</span>
        <span>L {weather.low}°</span>
        <span aria-hidden="true">·</span>
        <span>{weather.humidity}% humidity</span>
      </div>
    </button>
  );
}
