// ── performance reports from the owner's own devices (opt-in; docs/PERF.md "Reports from real devices") ──
// The cloud has no GPU, so 41 performance passes were judged blind. With Settings → Performance reports on, every 30 s
// of play sends one small record to this site's own Worker (worker/index.ts): frame times as a histogram, the worst
// frames and what was on screen, GPU time where the browser has a timer, and the start-up's phases. Feedback (F9, or the
// pause card's row) sends a note with a screenshot and the save. Off by default; nothing personal is sent: the reports
// sit under a random key made on the device, and only someone holding that key can read them (/reports).

const ON_KEY = 'wayward.reports';
const OWNER_KEY = 'wayward.reportKey';
/** Seconds of play in one record. */
export const WINDOW_S = 30;
/** Upper edges of the frame-interval buckets, in ms; the last bucket is everything slower. */
export const BUCKETS = [8.5, 12, 17.5, 25, 34, 50, 67, 100, 250] as const;
/** The worst frames kept per window, with what was on screen. */
const WORST = 5;
/** A feedback record must fit one storage row (worker/index.ts MAX_BODY). */
export const MAX_NOTE_BYTES = 1_900_000;

export type LoadPhase = 'script' | 'title' | 'warm' | 'launch' | 'ready' | 'flight';

/** What the frame was showing, for the worst frames and each record. */
export interface Scene {
  mode: string;
  where: string;
  phase: string;
  tier: string;
  scale: number;
  dpr: number;
  size: string;
  paused: boolean;
  /** Who holds the frame rate at 30: the game's governor (an even 30 it chose), the battery saver setting, or nobody (a 30 then is the device's own cap, iOS Low Power Mode). */
  thirty?: 'governor' | 'saver' | null;
  /** The highest tier the governor may still try this visit. */
  ceiling?: string;
}

export interface Window {
  /** Frames counted, and their intervals in the `BUCKETS` histogram. */
  frames: number;
  hist: number[];
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  /** Frames over 50 ms (a visible hitch). */
  hitches: number;
  /** CPU time of our own frame work, mean ms. */
  cpuMs: number;
  /** GPU time per frame from the timer query, mean ms; null where the browser has none. */
  gpuMs: number | null;
  draws: number;
  tris: number;
  worst: Array<{ ms: number; at: number; scene: Scene }>;
}

/** The percentile of a sorted list (nearest rank). */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i]!;
}

/** Frame intervals (ms) as one record: the histogram, the percentiles and the hitch count. Pure, for the tests. */
export function summarise(ms: readonly number[]): Pick<Window, 'frames' | 'hist' | 'meanMs' | 'p50Ms' | 'p95Ms' | 'p99Ms' | 'hitches'> {
  const hist = new Array<number>(BUCKETS.length + 1).fill(0);
  let sum = 0, hitches = 0;
  for (const v of ms) {
    let b = BUCKETS.findIndex((edge) => v <= edge);
    if (b < 0) b = BUCKETS.length;
    hist[b]!++;
    sum += v;
    if (v > 50) hitches++;
  }
  const sorted = [...ms].sort((a, b) => a - b);
  const r = (v: number) => Math.round(v * 10) / 10;
  return { frames: ms.length, hist, meanMs: r(ms.length ? sum / ms.length : 0), p50Ms: r(percentile(sorted, 50)), p95Ms: r(percentile(sorted, 95)), p99Ms: r(percentile(sorted, 99)), hitches };
}

/** A fresh report key: 32 hex characters from the browser's random source. */
export function newKey(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const validKey = (k: string | null | undefined): k is string => !!k && /^[0-9a-f]{32}$/.test(k);

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };

interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
interface Info { render: { calls: number; triangles: number }; autoReset: boolean; reset(): void }

export interface TelemetryHooks {
  gl: WebGL2RenderingContext;
  info: Info;
  scene(): Scene;
  /** Another GPU timer is running (the `?perf` readout): ours stays off, as the queries may not nest. */
  timerBusy: boolean;
}

export class Telemetry {
  on = read(ON_KEY) === '1';
  private readonly session = newKey().slice(0, 12);
  private readonly loads: Partial<Record<LoadPhase, number>> = {};
  private loadSent = false;
  private intervals: number[] = [];
  private worst: Window['worst'] = [];
  private cpuSum = 0;
  private gpuSum = 0;
  private gpuN = 0;
  private draws = 0;
  private tris = 0;
  private started = 0;
  private last = 0;
  private cpuStart = 0;
  private hooks: TelemetryHooks | null = null;
  private ext: TimerExt | null = null;
  private query: WebGLQuery | null = null;
  private readonly pending: WebGLQuery[] = [];
  /** The last two records, for a feedback note. */
  private readonly recent: Window[] = [];
  private device: Record<string, unknown> = {};

  constructor() {
    this.mark('script');
    addEventListener('pagehide', () => this.flush(true));
    document.addEventListener('visibilitychange', () => {
      // a hidden tab draws nothing: its gap is not a frame, and the window so far goes now
      if (document.hidden) this.flush(true);
      this.last = 0;
    });
  }

  /** The report key on this device, made the first time reports are turned on. */
  get key(): string {
    let k = read(OWNER_KEY);
    if (!validKey(k)) { k = newKey(); keep(OWNER_KEY, k); }
    return k;
  }

  toggle(): boolean {
    this.on = !this.on;
    keep(ON_KEY, this.on ? '1' : '0');
    if (this.on) { void this.key; this.reset(); }
    return this.on;
  }

  /** The renderer is up: the GPU timer and the device's description. */
  attach(hooks: TelemetryHooks): void {
    this.hooks = hooks;
    const gl = hooks.gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.device = {
      ua: navigator.userAgent.slice(0, 200),
      gpu: String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? '?').slice(0, 120),
      cores: navigator.hardwareConcurrency ?? 0,
      memory: nav.deviceMemory ?? 0,
      screen: `${screen.width}x${screen.height}@${(devicePixelRatio || 1).toFixed(2)}`,
      touch: matchMedia('(pointer: coarse)').matches,
      timer: !!this.ext,
      // which build played: a change's before and after, side by side on the reports page
      build: typeof __COMMIT__ === 'string' ? __COMMIT__ : 'dev',
    };
  }

  /** A start-up phase reached, in ms since the page began (the first time only, per page). */
  mark(phase: LoadPhase): void {
    if (this.loads[phase] === undefined) this.loads[phase] = Math.round(performance.now());
  }

  /** Just before the frame's own work. */
  begin(): void {
    if (!this.on || !this.hooks) return;
    this.cpuStart = performance.now();
    const h = this.hooks;
    if (!h.timerBusy) {
      h.info.autoReset = false;
      h.info.reset();
      this.collect();
      if (this.ext && !this.query && this.pending.length < 4) {
        this.query = h.gl.createQuery();
        if (this.query) h.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.query);
      }
    }
  }

  /** Just after it. `drawn` is false for a frame that drew no world (the title, a covering panel): not counted. */
  end(drawn: boolean): void {
    if (!this.on || !this.hooks) return;
    const now = performance.now();
    const h = this.hooks;
    if (this.ext && this.query) {
      h.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending.push(this.query);
      this.query = null;
    }
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    if (!drawn) return;
    this.mark('flight');
    if (!this.started) this.started = now;
    if (dt > 0 && dt < 2000) {
      this.intervals.push(dt);
      this.cpuSum += now - this.cpuStart;
      this.draws += h.info.render.calls;
      this.tris += h.info.render.triangles;
      const least = this.worst.length < WORST ? 0 : this.worst[this.worst.length - 1]!.ms;
      if (dt > least && dt > 34) {
        this.worst.push({ ms: Math.round(dt), at: Math.round(now), scene: h.scene() });
        this.worst.sort((a, b) => b.ms - a.ms);
        this.worst.length = Math.min(this.worst.length, WORST);
      }
    }
    if (now - this.started >= WINDOW_S * 1000) this.flush(false);
  }

  /** Send the window so far now (Race, at a finish: each race's frames go in records of their own). */
  cut(): void {
    this.flush(false);
  }

  private collect(): void {
    const gl = this.hooks?.gl;
    if (!gl || !this.ext || !this.pending.length) return;
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    while (this.pending.length) {
      const q = this.pending[0]!;
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      if (!disjoint) { this.gpuSum += ns / 1e6; this.gpuN++; }
      gl.deleteQuery(q);
      this.pending.shift();
    }
  }

  private reset(): void {
    this.intervals = [];
    this.worst = [];
    this.cpuSum = this.gpuSum = this.gpuN = this.draws = this.tris = 0;
    this.started = 0;
  }

  /** The window so far as a record (null when it holds too few frames to say anything). */
  private window(): Window | null {
    const n = this.intervals.length;
    if (n < 30) return null;
    return {
      ...summarise(this.intervals),
      cpuMs: Math.round((this.cpuSum / n) * 100) / 100,
      gpuMs: this.gpuN ? Math.round((this.gpuSum / this.gpuN) * 100) / 100 : null,
      draws: Math.round(this.draws / n),
      tris: Math.round(this.tris / n),
      worst: this.worst,
    };
  }

  private flush(leaving: boolean): void {
    if (!this.on) return;
    const w = this.window();
    const scene = this.hooks?.scene();
    this.reset();
    const body: Record<string, unknown> = { kind: 'perf', session: this.session, t: Date.now(), device: this.device };
    if (w) { body.window = w; body.scene = scene; this.recent.push(w); if (this.recent.length > 2) this.recent.shift(); }
    if (!this.loadSent && this.loads.ready !== undefined) { body.load = { ...this.loads }; this.loadSent = true; }
    if (!body.window && !body.load) return;
    this.send(body, leaving);
  }

  private send(body: Record<string, unknown>, beacon: boolean): void {
    const url = `/api/report/${this.key}`;
    const text = JSON.stringify(body);
    try {
      if (beacon && navigator.sendBeacon) { navigator.sendBeacon(url, new Blob([text], { type: 'application/json' })); return; }
      void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text, keepalive: text.length < 60_000 }).catch(() => { /* offline: dropped */ });
    } catch { /* dropped */ }
  }

  /**
   * A feedback note: what the player typed, a picture of the frame, the save, and the last minute of numbers. Resolves
   * true when the site took it.
   */
  async note(text: string, shot: string | null, save: string | null): Promise<boolean> {
    const body: Record<string, unknown> = {
      kind: 'note', session: this.session, t: Date.now(), device: this.device, note: text.slice(0, 4000),
      scene: this.hooks?.scene() ?? null, recent: this.recent, load: this.loads, shot, save,
    };
    let json = JSON.stringify(body);
    // the save goes first when the row would be too big, then the picture: the note itself always goes
    if (json.length > MAX_NOTE_BYTES) { body.save = null; json = JSON.stringify(body); }
    if (json.length > MAX_NOTE_BYTES) { body.shot = null; json = JSON.stringify(body); }
    try {
      const r = await fetch(`/api/report/${this.key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json });
      return r.ok;
    } catch { return false; }
  }
}

/** The frame on the canvas as a JPEG, at most `width` wide. Call right after a render, before the browser clears it. */
export function snapshot(canvas: HTMLCanvasElement, width = 1280): string | null {
  try {
    const k = Math.min(1, width / canvas.width);
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * k);
    c.height = Math.round(canvas.height * k);
    c.getContext('2d')?.drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } catch { return null; }
}
