/**
 * PosMul 삼국지 천하결전 — 클래식 심포닉 오케스트라 & 콘서트홀 리버브 마스터링 v3
 * - 저급 단음 신디사이저 완전 폐기 → 60인조 현악 앙상블(멀티 디튠·지연 비브라토·저역통과 필터)
 *   + 프렌치 호른/트럼펫 브라스 스웰 + 물리 모델링 콘서트 하프 + 팀파니 롤 + 2.6초 슈뢰더 콘서트홀 스테레오 리버브
 * - 44.1kHz 16-bit Stereo PCM WAV (외부 의존성 0, 즉시 재생)
 */
import fs from "node:fs";
import path from "node:path";

const SR = 44100;
const OUT_DIR = path.resolve(process.cwd(), "public/assets/audio");

function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

/** 2.4초 콘서트홀 슈뢰더 스테레오 리버브 (4병렬 콤필터 + 2단 올패스 + 고역 댐핑) */
function applyConcertHallReverb(L: Float32Array, R: Float32Array, wet = 0.36, decay = 0.78): void {
  const n = L.length;
  const combDelaysL = [1557, 1617, 1491, 1422];
  const combDelaysR = [1580, 1640, 1514, 1445];
  const apDelays = [225, 556];

  const runChannel = (input: Float32Array, delays: number[]): Float32Array => {
    const acc = new Float32Array(n);
    for (const d of delays) {
      const buf = new Float32Array(d);
      let idx = 0;
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const y = buf[idx] ?? 0;
        lp = lp * 0.32 + y * 0.68; // 고역 댐핑으로 따뜻하고 고급스러운 홀 잔향
        buf[idx] = (input[i] ?? 0) + lp * decay;
        acc[i] = (acc[i] ?? 0) + y * 0.25;
        idx = (idx + 1) % d;
      }
    }
    let stage = acc;
    for (const d of apDelays) {
      const next = new Float32Array(n);
      const buf = new Float32Array(d);
      let idx = 0;
      for (let i = 0; i < n; i++) {
        const x = stage[i] ?? 0;
        const b = buf[idx] ?? 0;
        const y = -0.5 * x + b;
        buf[idx] = x + 0.5 * y;
        next[i] = y;
        idx = (idx + 1) % d;
      }
      stage = next;
    }
    return stage;
  };

  const wetL = runChannel(L, combDelaysL);
  const wetR = runChannel(R, combDelaysR);
  for (let i = 0; i < n; i++) {
    const l = L[i] ?? 0;
    const r = R[i] ?? 0;
    L[i] = l * (1 - wet) + ((wetL[i] ?? 0) * 0.78 + (wetR[i] ?? 0) * 0.22) * wet;
    R[i] = r * (1 - wet) + ((wetR[i] ?? 0) * 0.78 + (wetL[i] ?? 0) * 0.22) * wet;
  }
}

/** 심포닉 1-Pole 로우패스 필터 (전자음 고역 거침 제거) */
function applyWarmMasterFilter(L: Float32Array, R: Float32Array, cutoffHz = 5200): void {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SR;
  const alpha = dt / (rc + dt);
  let yL = 0;
  let yR = 0;
  for (let i = 0; i < L.length; i++) {
    yL += alpha * ((L[i] ?? 0) - yL);
    yR += alpha * ((R[i] ?? 0) - yR);
    L[i] = yL;
    R[i] = yR;
  }
}

function writeWav(filename: string, L: Float32Array, R: Float32Array, loopFadeSec = 0): void {
  const n = L.length;
  if (loopFadeSec > 0) {
    const fadeSamples = Math.min(Math.floor(loopFadeSec * SR), Math.floor(n / 6));
    for (let i = 0; i < fadeSamples; i++) {
      const k = i / fadeSamples;
      const tailIdx = n - fadeSamples + i;
      L[i] = (L[i] ?? 0) * k + (L[tailIdx] ?? 0) * (1 - k);
      R[i] = (R[i] ?? 0) * k + (R[tailIdx] ?? 0) * (1 - k);
      L[tailIdx] = (L[tailIdx] ?? 0) * (1 - k);
      R[tailIdx] = (R[tailIdx] ?? 0) * (1 - k);
    }
  }

  let peak = 0.001;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(L[i] ?? 0), Math.abs(R[i] ?? 0));
  }
  const norm = Math.min(1.8, 0.88 / peak);

  const dataBytes = n * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.tanh((L[i] ?? 0) * norm);
    const r = Math.tanh((R[i] ?? 0) * norm);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), off);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), off + 2);
    off += 4;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const target = path.join(OUT_DIR, filename);
  fs.writeFileSync(target, buf);
  console.log(`[ORCHESTRA v3] ${filename} (${Math.round(buf.length / 1024)} KB, ${(n / SR).toFixed(1)}s)`);
}

/** 1. 60인조 현악 앙상블 (5-Voice 디튠 + 지연 비브라토 + 부드러운 보잉 어택) */
function addSymphonicStrings(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  midi: number,
  durSec: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const atk = Math.max(1, Math.floor(Math.min(0.55, durSec * 0.28) * SR));
  const rel = Math.max(1, Math.floor(Math.min(0.65, durSec * 0.32) * SR));
  const f0 = midiToHz(midi);
  const detunes = [-0.0042, -0.0019, 0, 0.0021, 0.0045];
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= L.length) continue;
    const t = i / SR;
    let env = 1;
    if (i < atk) env = Math.sin((i / atk) * (Math.PI / 2));
    else if (i > len - rel) env = Math.sin(((len - i) / rel) * (Math.PI / 2));

    const vibDepth = Math.min(1, t / 0.45) * 0.0038;
    const vib = 1 + Math.sin(2 * Math.PI * 5.3 * t) * vibDepth;

    let sum = 0;
    for (let v = 0; v < detunes.length; v++) {
      const f = f0 * (1 + (detunes[v] ?? 0)) * vib;
      const p = 2 * Math.PI * f * t + v * 1.13;
      // 따뜻한 첼로/바이올린 배음 스펙트럼 (짝·홀수 자연 감쇠)
      sum +=
        Math.sin(p) * 0.56 +
        Math.sin(p * 2) * 0.24 +
        Math.sin(p * 3) * 0.11 +
        Math.sin(p * 4) * 0.055 +
        Math.sin(p * 5) * 0.025;
    }
    const sample = (sum / detunes.length) * env * amp;
    L[idx] = (L[idx] ?? 0) + sample * gL;
    R[idx] = (R[idx] ?? 0) + sample * gR;
  }
}

/** 2. 영웅 프렌치 호른 & 오케스트라 브라스 (Brass Blare 배음 스웰) */
function addHeroicBrass(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  midi: number,
  durSec: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const atk = Math.max(1, Math.floor(Math.min(0.18, durSec * 0.22) * SR));
  const rel = Math.max(1, Math.floor(Math.min(0.35, durSec * 0.3) * SR));
  const f0 = midiToHz(midi);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= L.length) continue;
    const t = i / SR;
    let env = 1;
    if (i < atk) env = Math.pow(i / atk, 1.35);
    else if (i > len - rel) env = (len - i) / rel;

    // 금관 특유의 브라이트니스 스웰 (초반 따뜻 → 0.15초 뒤 찬란하게 열림)
    const bright = Math.min(1, t / 0.16) * Math.exp(-t * 0.18);
    const vib = 1 + Math.sin(2 * Math.PI * 4.8 * t) * 0.0022 * Math.min(1, t / 0.35);
    const w = 2 * Math.PI * f0 * vib * t;
    const w2 = 2 * Math.PI * f0 * 1.0025 * vib * t;

    const sig =
      (Math.sin(w) + Math.sin(w2)) * 0.32 +
      (Math.sin(2 * w) + Math.sin(2 * w2)) * (0.22 + 0.12 * bright) +
      Math.sin(3 * w) * (0.14 + 0.14 * bright) +
      Math.sin(4 * w) * (0.06 + 0.11 * bright) +
      Math.sin(5 * w) * (0.03 + 0.07 * bright) +
      Math.sin(6 * w) * (0.015 + 0.04 * bright);

    const sample = sig * env * amp;
    L[idx] = (L[idx] ?? 0) + sample * gL;
    R[idx] = (R[idx] ?? 0) + sample * gR;
  }
}

/** 3. 물리 모델링 콘서트 그랜드 하프 (Karplus-Strong 현 진동) */
function addConcertHarp(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  midi: number,
  durSec: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const f0 = midiToHz(midi);
  const period = Math.max(8, Math.round(SR / f0));
  const ring = new Float32Array(period);
  const rng = createRng(midi * 7919 + start);
  for (let k = 0; k < period; k++) {
    // 맑은 하프 탄현 파형 (사인 + 부드러운 핑거 노이즈)
    ring[k] = Math.sin((2 * Math.PI * k) / period) * 0.65 + rng() * 0.35;
  }
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  let idx = 0;
  for (let i = 0; i < len; i++) {
    const outIdx = start + i;
    if (outIdx < 0 || outIdx >= L.length) continue;
    const cur = ring[idx] ?? 0;
    const nxt = ring[(idx + 1) % period] ?? 0;
    ring[idx] = (cur + nxt) * 0.4982;
    const env = Math.min(1, i / 120) * Math.exp((-i / SR) * 1.15);
    const sample = cur * env * amp;
    L[outIdx] = (L[outIdx] ?? 0) + sample * gL;
    R[outIdx] = (R[outIdx] ?? 0) + sample * gR;
    idx = (idx + 1) % period;
  }
}

/** 4. 콘서트 팀파니 & 전장 대북 (서브베이스 피치 드롭 + 룸 공명) */
function addConcertTimpani(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  midi: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(1.45 * SR);
  const fBase = midiToHz(midi);
  const rng = createRng(start + midi * 31);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  let phase = 0;
  let noiseLp = 0;
  for (let i = 0; i < len; i++) {
    const outIdx = start + i;
    if (outIdx < 0 || outIdx >= L.length) continue;
    const t = i / SR;
    const pitchDrop = 1 + 0.38 * Math.exp(-t * 24);
    phase += (2 * Math.PI * fBase * pitchDrop) / SR;
    const body =
      Math.sin(phase) * Math.exp(-t * 2.9) +
      Math.sin(phase * 1.52) * 0.32 * Math.exp(-t * 5.2) +
      Math.sin(phase * 2.02) * 0.16 * Math.exp(-t * 7.8);
    noiseLp = noiseLp * 0.85 + rng() * 0.15;
    const mallet = noiseLp * Math.exp(-t * 42) * 0.45;
    const sample = (body + mallet) * Math.min(1, i / 90) * amp;
    L[outIdx] = (L[outIdx] ?? 0) + sample * gL;
    R[outIdx] = (R[outIdx] ?? 0) + sample * gR;
  }
}

/** 5. 오케스트라 심벌즈 크레센도 스웰 */
function addCymbalSwell(L: Float32Array, R: Float32Array, startSec: number, durSec: number, amp: number): void {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const rng = createRng(start + 999);
  let hpL = 0;
  let prevL = 0;
  let hpR = 0;
  let prevR = 0;
  for (let i = 0; i < len; i++) {
    const outIdx = start + i;
    if (outIdx < 0 || outIdx >= L.length) continue;
    const p = i / len;
    const env = p < 0.78 ? Math.pow(p / 0.78, 2.8) : Math.exp(-((p - 0.78) / 0.22) * 4.5);
    const nL = rng();
    const nR = rng();
    hpL = 0.88 * (hpL + nL - prevL);
    prevL = nL;
    hpR = 0.88 * (hpR + nR - prevR);
    prevR = nR;
    L[outIdx] = (L[outIdx] ?? 0) + hpL * env * amp;
    R[outIdx] = (R[outIdx] ?? 0) + hpR * env * amp;
  }
}

/** BGM 1: 중원 대서사시 클래식 교향곡 (32초 심리스 루프 · D minor → F → Bb → C → Dm → A7) */
function buildMiddlePlainsSymphony(): void {
  const dur = 32;
  const L = new Float32Array(dur * SR);
  const R = new Float32Array(dur * SR);

  const prog: ReadonlyArray<{ t: number; d: number; bass: number; chord: number[] }> = [
    { t: 0, d: 4, bass: 38, chord: [50, 57, 62, 65] }, // Dm
    { t: 4, d: 4, bass: 34, chord: [46, 53, 58, 62] }, // Bb
    { t: 8, d: 4, bass: 36, chord: [48, 55, 60, 64] }, // C
    { t: 12, d: 4, bass: 38, chord: [50, 57, 62, 65] }, // Dm
    { t: 16, d: 4, bass: 41, chord: [53, 57, 60, 65] }, // F
    { t: 20, d: 4, bass: 36, chord: [48, 55, 60, 64] }, // C
    { t: 24, d: 4, bass: 34, chord: [46, 53, 58, 62] }, // Bb
    { t: 28, d: 4, bass: 33, chord: [45, 52, 57, 61] }, // A7
  ];

  for (const b of prog) {
    addSymphonicStrings(L, R, b.t, b.bass, b.d + 0.4, 0.26, -0.15);
    b.chord.forEach((m, idx) => {
      addSymphonicStrings(L, R, b.t, m, b.d + 0.35, 0.14, -0.45 + idx * 0.3);
    });
    // 우아한 클래식 하프 분산 화음
    const arp = [b.bass + 12, ...b.chord, b.chord[1]! + 12];
    arp.forEach((m, i) => {
      addConcertHarp(L, R, b.t + i * 0.5, m, 2.2, 0.11, -0.35 + (i % 3) * 0.35);
    });
    addConcertTimpani(L, R, b.t, b.bass, 0.32, -0.2);
    addConcertTimpani(L, R, b.t + 3.0, b.bass, 0.18, 0.2);
  }

  // 장엄한 프렌치 호른 & 바이올린 영웅 주선율
  const melody: ReadonlyArray<[number, number, number]> = [
    [0.5, 62, 1.5], [2.0, 65, 1.0], [3.0, 67, 1.0],
    [4.0, 69, 2.5], [6.5, 67, 1.5],
    [8.0, 64, 2.0], [10.0, 67, 1.0], [11.0, 65, 1.0],
    [12.0, 62, 3.5],
    [16.0, 69, 2.0], [18.0, 72, 1.5], [19.5, 74, 0.5],
    [20.0, 72, 2.5], [22.5, 67, 1.5],
    [24.0, 65, 2.0], [26.0, 62, 2.0],
    [28.0, 64, 2.5], [30.5, 61, 1.4],
  ];
  for (const [t, m, d] of melody) {
    addHeroicBrass(L, R, t, m - 12, d, 0.14, 0.18);
    addSymphonicStrings(L, R, t, m, d + 0.15, 0.19, -0.22);
  }

  applyConcertHallReverb(L, R, 0.38, 0.78);
  applyWarmMasterFilter(L, R, 4800);
  writeWav("bgm-middle-plains.wav", L, R, 1.5);
}

/** BGM 2: 주성 내정 평화 실내악·하프 교향곡 (28초 심리스 루프) */
function buildCastleCalmChamber(): void {
  const dur = 28;
  const L = new Float32Array(dur * SR);
  const R = new Float32Array(dur * SR);

  const prog: ReadonlyArray<{ t: number; bass: number; notes: number[] }> = [
    { t: 0, bass: 38, notes: [50, 57, 62, 65, 69] },
    { t: 4, bass: 41, notes: [53, 57, 60, 65, 69] },
    { t: 8, bass: 36, notes: [48, 55, 60, 64, 67] },
    { t: 12, bass: 38, notes: [50, 57, 62, 65, 69] },
    { t: 16, bass: 34, notes: [46, 53, 58, 62, 65] },
    { t: 20, bass: 36, notes: [48, 55, 60, 64, 67] },
    { t: 24, bass: 33, notes: [45, 52, 57, 61, 64] },
  ];
  for (const b of prog) {
    addSymphonicStrings(L, R, b.t, b.bass, 4.3, 0.2, -0.2);
    addSymphonicStrings(L, R, b.t, b.notes[1]!, 4.2, 0.13, 0.25);
    addSymphonicStrings(L, R, b.t, b.notes[3]!, 4.2, 0.11, -0.35);
    b.notes.forEach((m, i) => {
      addConcertHarp(L, R, b.t + i * 0.65, m, 2.8, 0.15, -0.4 + i * 0.2);
    });
  }

  applyConcertHallReverb(L, R, 0.44, 0.8);
  applyWarmMasterFilter(L, R, 4600);
  writeWav("bgm-castle-calm.wav", L, R, 1.5);
}

/** BGM 3: 공성 결전 교향곡 (24초 심리스 루프 · 첼로 오스티나토 + 팀파니 + 호른) */
function buildWarSiegeSymphony(): void {
  const dur = 24;
  const L = new Float32Array(dur * SR);
  const R = new Float32Array(dur * SR);

  const roots = [38, 38, 34, 36, 38, 33]; // Dm, Dm, Bb, C, Dm, A
  for (let bar = 0; bar < 6; bar++) {
    const t0 = bar * 4;
    const root = roots[bar]!;
    addSymphonicStrings(L, R, t0, root, 4.2, 0.25, -0.2);
    addSymphonicStrings(L, R, t0, root + 19, 4.2, 0.16, 0.3);
    addHeroicBrass(L, R, t0, root + 12, 1.8, 0.24, 0.15);
    addHeroicBrass(L, R, t0 + 2.0, root + 19, 1.6, 0.22, -0.15);
    for (let step = 0; step < 8; step++) {
      const ts = t0 + step * 0.5;
      addConcertTimpani(L, R, ts, root, step % 4 === 0 ? 0.42 : 0.22, step % 2 === 0 ? -0.25 : 0.25);
    }
  }
  addCymbalSwell(L, R, 21.5, 2.4, 0.14);

  applyConcertHallReverb(L, R, 0.36, 0.76);
  applyWarmMasterFilter(L, R, 5200);
  writeWav("bgm-war-siege.wav", L, R, 1.2);
}

/** 주점 뽑기 웅장한 오케스트라 크레센도 & 5성 전설 팡파르 (9.5초) */
function buildGachaOrchestraEpic(): void {
  const dur = 9.5;
  const L = new Float32Array(Math.floor(dur * SR));
  const R = new Float32Array(Math.floor(dur * SR));

  // 0~3.2초: 팀파니 롤 크레센도 + 현악 긴장감 상승 + 하프 글리산도
  for (let i = 0; i < 22; i++) {
    const t = i * 0.14;
    const grow = 0.08 + Math.pow(i / 21, 1.8) * 0.42;
    addConcertTimpani(L, R, t, 38, grow, (i % 2 === 0 ? -1 : 1) * 0.2);
  }
  addSymphonicStrings(L, R, 0.2, 50, 3.2, 0.22, -0.3);
  addSymphonicStrings(L, R, 0.4, 57, 3.0, 0.2, 0.3);
  addSymphonicStrings(L, R, 1.2, 62, 2.4, 0.22, 0);
  addCymbalSwell(L, R, 1.6, 2.0, 0.2);

  // 2.5~3.4초: 찬란한 콘서트 하프 상승 아르페지오
  const harpRun = [50, 53, 57, 62, 65, 69, 74, 77, 81, 86];
  harpRun.forEach((m, i) => {
    addConcertHarp(L, R, 2.4 + i * 0.095, m, 2.5, 0.18, -0.5 + i * 0.1);
  });

  // 3.5초: 웅장한 풀 오케스트라 D Major 대폭발 팡파르! (D-A-D-F#-A)
  addConcertTimpani(L, R, 3.5, 38, 0.65, 0);
  addConcertTimpani(L, R, 3.52, 45, 0.45, 0.2);
  addCymbalSwell(L, R, 3.45, 2.8, 0.24);
  const fanfareChord = [38, 50, 57, 62, 66, 69, 74];
  fanfareChord.forEach((m, i) => {
    addSymphonicStrings(L, R, 3.5, m, 5.4, 0.16, -0.5 + (i / fanfareChord.length));
    if (m >= 50 && m <= 74) {
      addHeroicBrass(L, R, 3.5, m, 4.6, 0.15, -0.35 + (i / fanfareChord.length) * 0.7);
    }
  });
  // 영웅 브라스 시그니처 멜로디 (D5 → A4 → D5 → E5 → F#5 → A5!)
  const brassLead: ReadonlyArray<[number, number, number]> = [
    [3.5, 62, 0.45],
    [3.95, 57, 0.35],
    [4.3, 62, 0.55],
    [4.85, 64, 0.45],
    [5.3, 66, 0.85],
    [6.15, 69, 2.4],
  ];
  for (const [t, m, d] of brassLead) {
    addHeroicBrass(L, R, t, m, d, 0.26, 0.05);
    addHeroicBrass(L, R, t, m + 12, d, 0.13, -0.05);
  }

  applyConcertHallReverb(L, R, 0.42, 0.8);
  applyWarmMasterFilter(L, R, 5600);
  writeWav("gacha-summon-epic.wav", L, R);
}

/** 핵심 SFX 5종 오케스트라 품격 리마스터 */
function buildOrchestralSfx(): void {
  // 1. 승리/5성 팡파르 (3.6s)
  {
    const L = new Float32Array(Math.floor(3.6 * SR));
    const R = new Float32Array(Math.floor(3.6 * SR));
    addConcertTimpani(L, R, 0.02, 38, 0.55, 0);
    [50, 57, 62, 66, 69].forEach((m, i) => {
      addHeroicBrass(L, R, 0.05, m, 2.4, 0.18, -0.4 + i * 0.2);
      addSymphonicStrings(L, R, 0.05, m + 12, 2.8, 0.14, 0.3 - i * 0.15);
    });
    addConcertHarp(L, R, 0.08, 74, 2.2, 0.22, -0.3);
    addConcertHarp(L, R, 0.18, 78, 2.2, 0.22, 0.0);
    addConcertHarp(L, R, 0.28, 81, 2.4, 0.25, 0.3);
    applyConcertHallReverb(L, R, 0.4, 0.78);
    applyWarmMasterFilter(L, R, 5600);
    writeWav("sfx-fanfare-victory.wav", L, R);
  }

  // 2. 전장 대북 & 호른 (2.0s)
  {
    const L = new Float32Array(Math.floor(2.0 * SR));
    const R = new Float32Array(Math.floor(2.0 * SR));
    addConcertTimpani(L, R, 0.02, 38, 0.7, -0.15);
    addConcertTimpani(L, R, 0.34, 43, 0.55, 0.15);
    addHeroicBrass(L, R, 0.08, 50, 1.3, 0.22, 0);
    applyConcertHallReverb(L, R, 0.38, 0.75);
    applyWarmMasterFilter(L, R, 4800);
    writeWav("sfx-war-drum.wav", L, R);
  }

  // 3. 우아한 옥(Jade) & 하프 클릭 (0.28s)
  {
    const L = new Float32Array(Math.floor(0.28 * SR));
    const R = new Float32Array(Math.floor(0.28 * SR));
    addConcertHarp(L, R, 0.002, 74, 0.25, 0.32, 0);
    addConcertHarp(L, R, 0.015, 81, 0.22, 0.18, 0.15);
    applyConcertHallReverb(L, R, 0.22, 0.55);
    writeWav("sfx-click-jade.wav", L, R);
  }

  // 4. 레벨업·명장 획득 콘서트 하프 차임 (2.0s)
  {
    const L = new Float32Array(Math.floor(2.0 * SR));
    const R = new Float32Array(Math.floor(2.0 * SR));
    [62, 66, 69, 74, 78, 81].forEach((m, i) => {
      addConcertHarp(L, R, i * 0.085, m, 1.4, 0.24, -0.4 + i * 0.16);
    });
    addSymphonicStrings(L, R, 0.2, 62, 1.5, 0.15, 0);
    applyConcertHallReverb(L, R, 0.4, 0.76);
    writeWav("sfx-levelup-chime.wav", L, R);
  }

  // 5. 역전 승급 / 성벽 함락 심포니 호른 (2.6s)
  {
    const L = new Float32Array(Math.floor(2.6 * SR));
    const R = new Float32Array(Math.floor(2.6 * SR));
    addConcertTimpani(L, R, 0.02, 36, 0.72, 0);
    addCymbalSwell(L, R, 0.0, 1.4, 0.22);
    [48, 55, 60, 67].forEach((m, i) => addHeroicBrass(L, R, 0.06, m, 2.0, 0.2, -0.3 + i * 0.2));
    applyConcertHallReverb(L, R, 0.4, 0.78);
    applyWarmMasterFilter(L, R, 5200);
    writeWav("sfx-wall-breach.wav", L, R);
    writeWav("sfx-last-stand-horn.wav", L, R);
  }
}

buildMiddlePlainsSymphony();
buildCastleCalmChamber();
buildWarSiegeSymphony();
buildGachaOrchestraEpic();
buildOrchestralSfx();
console.log("ALL CLASSICAL SYMPHONIC ORCHESTRA v3 AUDIO MASTERED!");
