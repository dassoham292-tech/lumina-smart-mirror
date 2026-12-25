import type { SoundTrack } from "../types/mirror";

/**
 * Web Audio API ambient soundscape engine.
 * Synthesizes warm harmonic pads, soft filtered pink rain texture, and slow shimmer LFO
 * completely in-browser with zero external audio assets required.
 */
class AmbientSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfos: OscillatorNode[] = [];
  private noiseSource: AudioBufferSourceNode | null = null;
  private isPlaying = false;
  private currentVolume = 0.52;
  private currentTrackId: string | null = null;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private clearNodes() {
    this.oscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    });
    this.lfos.forEach((lfo) => {
      try {
        lfo.stop();
        lfo.disconnect();
      } catch {
        // ignore
      }
    });
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
        this.noiseSource.disconnect();
      } catch {
        // ignore
      }
      this.noiseSource = null;
    }
    this.oscillators = [];
    this.lfos = [];
  }

  play(track: SoundTrack, volume = this.currentVolume) {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    if (this.isPlaying && this.currentTrackId === track.id) {
      this.setVolume(this.currentVolume);
      return;
    }

    const now = this.ctx.currentTime;
    this.clearNodes();
    this.currentTrackId = track.id;

    // Warm low-pass filter for organic pad warmth
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 540;
    filter.Q.value = 0.85;
    filter.connect(this.masterGain);

    // Subtle shimmer modulation on filter cutoff
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = track.shimmerRate;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    this.lfos.push(lfo);

    // Layered chord oscillators
    track.chordRatios.forEach((ratio, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = track.baseFreq * ratio;
      osc.detune.value = (idx - 1.5) * 4.5;
      voiceGain.gain.value = idx === 0 ? 0.12 : 0.055;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      this.oscillators.push(osc);
    });

    // Optional filtered rain / room texture
    if (track.noiseLevel > 0) {
      const noiseBuf = this.createPinkNoiseBuffer(this.ctx);
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.value = 620;
      noiseFilter.Q.value = 0.6;

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = track.noiseLevel;

      src.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      src.start(now);
      this.noiseSource = src;
    }

    // Smooth fade-in
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(Math.max(this.currentVolume * 0.65, 0.001), now + 1.4);
    this.isPlaying = true;
  }

  setVolume(volume: number) {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(this.currentVolume * 0.65, 0.0001), now, 0.12);
  }

  pause() {
    if (!this.ctx || !this.masterGain) {
      this.isPlaying = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    this.isPlaying = false;
    window.setTimeout(() => {
      if (!this.isPlaying) {
        this.clearNodes();
      }
    }, 900);
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }
}

export const soundscapeEngine = new AmbientSoundscapeEngine();
