import type { RefObject } from "react";
import type { MoodId } from "../types/mirror";
import { MOOD_BACKDROPS, MOOD_ORDER } from "../utils/mirrorLogic";

interface MirrorBackdropProps {
  mood: MoodId;
  glowRgb: string;
  brightness: number;
  cameraActive: boolean;
  cameraOpacity: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  voiceLive: boolean;
  voiceSpeaking: boolean;
  audioLevel: number;
  hideAmbientRing?: boolean;
}

export function MirrorBackdrop({
  mood,
  glowRgb,
  brightness,
  cameraActive,
  cameraOpacity,
  videoRef,
  voiceLive,
  voiceSpeaking,
  audioLevel,
  hideAmbientRing = false,
}: MirrorBackdropProps) {
  const glowAlpha = Math.max(0.18, Math.min(0.75, (brightness / 100) * 0.68));
  const ringScale = voiceLive
    ? 1 + (voiceSpeaking ? 0.14 : audioLevel * 0.24)
    : 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#06070A]" aria-hidden="true">
      {/* Cross-fading architectural mood glass artwork (opacity-only compositor transitions) */}
      {MOOD_ORDER.map((id) => {
        const isActive = id === mood;
        return (
          <img
            key={id}
            src={MOOD_BACKDROPS[id]}
            alt=""
            referrerPolicy="no-referrer"
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out ${
              isActive ? "opacity-65" : "opacity-0"
            }`}
          />
        );
      })}

      {/* Live mirrored webcam feed softly blended into the smoked glass */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{ opacity: cameraActive ? cameraOpacity : 0 }}
        className="absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-500"
      />

      {/* Deep optical vignette scrim ensuring strong WCAG contrast for mirror text */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 62% at 50% 46%, rgba(6,7,10,0.32) 0%, rgba(6,7,10,0.68) 66%, rgba(6,7,10,0.9) 100%)",
        }}
      />

      {/* Bottom and top readability gradients */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(6,7,10,0.72) 0%, rgba(6,7,10,0.08) 28%, rgba(6,7,10,0.16) 62%, rgba(6,7,10,0.92) 100%)",
        }}
      />

      {/* Ambient corner color washes (compositor-friendly gradients, no heavy box-shadow animation) */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          opacity: glowAlpha,
          background: `radial-gradient(circle at 12% 16%, rgba(${glowRgb}, 0.36), transparent 44%), radial-gradient(circle at 88% 82%, rgba(${glowRgb}, 0.3), transparent 46%), linear-gradient(180deg, rgba(${glowRgb}, 0.12) 0%, transparent 18%, transparent 82%, rgba(${glowRgb}, 0.14) 100%)`,
        }}
      />

      {/* Static subtle perimeter frame hairline */}
      <div
        className="absolute inset-4 md:inset-6 rounded-[28px] border transition-colors duration-700"
        style={{
          borderColor: `rgba(${glowRgb}, ${Math.max(0.14, glowAlpha * 0.42)})`,
        }}
      />

      {/* Quiet breathing focal ring (responds to voice activity when live; hidden while guided breathing ring is open) */}
      {(!hideAmbientRing || voiceLive) && (
        <div className="absolute inset-0 flex items-center justify-center pb-14">
          <div
            className={`rounded-full border transition-all duration-300 ${
              voiceLive ? "border-white/30" : "border-white/[0.08]"
            }`}
            style={{
              width: voiceLive ? "280px" : "240px",
              height: voiceLive ? "280px" : "240px",
              transform: `scale(${ringScale})`,
              background: `radial-gradient(circle, rgba(${glowRgb}, ${voiceLive ? 0.14 : 0.05}) 0%, transparent 70%)`,
            }}
          />
        </div>
      )}
    </div>
  );
}
