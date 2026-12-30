import type { Events } from "../nui/schema";

type Vec3 = [number, number, number];
interface Playing { audio: HTMLAudioElement; panner: PannerNode; filter: BiquadFilterNode; wall: GainNode; volume: GainNode }

const OPEN_HZ = 20000;
/** Walls remove high frequencies first, and some volume. */
const WALL_HZ = 700;
const WALL_GAIN = 0.55;
/** Slightly longer than the 100 ms between updates, which hides the steps. */
const GLIDE = 0.12;

/** Plays sounds at world positions. The game sends the camera and sound positions while anything plays. */
export class SpatialAudio {
  private context: AudioContext | undefined;
  private playing = new Map<string, Playing>();

  private onEnded: (id: string) => void;
  private createContext: () => AudioContext;

  constructor(onEnded: (id: string) => void, createContext = () => new AudioContext()) {
    this.onEnded = onEnded;
    this.createContext = createContext;
  }

  play(s: Events["playSound"]) {
    this.stop(s.id);
    const ctx = (this.context ??= this.createContext());
    if (ctx.state === "suspended") void ctx.resume();

    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.src = s.url;
    audio.loop = s.loop;
    // `linear` is the only model that really reaches silence at maxDistance.
    const panner = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "linear", refDistance: s.refDistance, maxDistance: Math.max(s.distance, s.refDistance + 0.01), rolloffFactor: 1 });
    const filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: OPEN_HZ });
    const wall = new GainNode(ctx);
    const volume = new GainNode(ctx, { gain: s.volume });
    ctx.createMediaElementSource(audio).connect(filter).connect(wall).connect(volume).connect(panner).connect(ctx.destination);
    this.playing.set(s.id, { audio, panner, filter, wall, volume });
    this.place(panner, s.position, 0);

    const end = () => { if (this.playing.get(s.id)?.audio === audio) { this.stop(s.id); this.onEnded(s.id); } };
    audio.addEventListener("ended", end);
    audio.addEventListener("error", () => { console.warn(`ox_lib: could not play '${s.url}'`); end(); });
    audio.play().catch((e: Error) => { if (e.name !== "AbortError") { console.warn(`ox_lib: could not play '${s.url}': ${e.message}`); end(); } });
  }

  update({ position, forward, sounds }: Events["updateSounds"]) {
    const ctx = this.context;
    if (!ctx) return;
    const t = ctx.currentTime + GLIDE;
    const l = ctx.listener;
    // World axes are used as they are: x east, y north, z up.
    const set = (p: AudioParam, v: number) => p.linearRampToValueAtTime(v, t);
    set(l.positionX, position[0]); set(l.positionY, position[1]); set(l.positionZ, position[2]);
    set(l.forwardX, forward[0]); set(l.forwardY, forward[1]); set(l.forwardZ, forward[2]);
    set(l.upX, 0); set(l.upY, 0); set(l.upZ, 1);
    for (const s of sounds) {
      const p = this.playing.get(s.id);
      if (!p) continue;
      this.place(p.panner, s.position, t);
      p.filter.frequency.linearRampToValueAtTime(s.occluded ? WALL_HZ : OPEN_HZ, t);
      p.wall.gain.linearRampToValueAtTime(s.occluded ? WALL_GAIN : 1, t);
    }
  }

  setVolume(id: string, volume: number) {
    const p = this.playing.get(id);
    if (p) p.volume.gain.linearRampToValueAtTime(volume, this.context!.currentTime + GLIDE);
  }

  stop(id: string) {
    const p = this.playing.get(id);
    if (!p) return;
    this.playing.delete(id);
    p.audio.pause();
    p.audio.removeAttribute("src");
    [p.filter, p.wall, p.volume, p.panner].forEach((n) => n.disconnect());
  }

  private place(panner: PannerNode, [x, y, z]: Vec3, t: number) {
    const set = (p: AudioParam, v: number) => (t ? p.linearRampToValueAtTime(v, t) : (p.value = v));
    set(panner.positionX, x); set(panner.positionY, y); set(panner.positionZ, z);
  }
}
