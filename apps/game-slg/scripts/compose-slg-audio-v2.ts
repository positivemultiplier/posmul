/**
 * PosMul Game-SLG 범용 AAA 전략 오케스트라 사운드 팩 v2 (.wav)
 * - 과도한 중국풍 악기 배제 → 웅장한 할리우드/AAA 전략 SLG 심포닉 오케스트라 & 실전 전투 SFX
 * - 44.1kHz 16-bit Stereo PCM WAV (외부 ffmpeg/API 비용 0원, 쿼터 제한 없음)
 *
 * 생성 파일 (public/assets/audio/):
 *   [BGM 2종]
 *   1. bgm-castle-calm.wav      : 주성 내정 · 전략 구상 차분한 오케스트라 (24s 심리스 루프)
 *   2. bgm-last-stand.wav       : 배수진 · 성채 방어 결전 긴장 오케스트라 (20s 심리스 루프)
 *   [SFX 6종]
 *   3. sfx-conscript-done.wav   : 내 영웅 단독 징병 완료 (전술 북 + 갑옷 철컥 + 호른)
 *   4. sfx-march-cavalry.wav    : 부대 출진 · 기병 말발굽 질주
 *   5. sfx-catapult-hit.wav     : 공성 투석기 발사 & 성벽 충격 폭발
 *   6. sfx-wall-breach.wav      : 성벽 함락 · 기부 성채 점령 웅장한 울림
 *   7. sfx-last-stand-horn.wav  : 배수진(군세 열세) 발동 결의 호른
 *   8. sfx-levelup-chime.wav    : 장수 레벨업 · 토지 승급 청량한 메탈 하프 차임
 */
import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 44100;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 결정론적 유사 난수 (재현 가능한 타격 노이즈) */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

/** 16-bit Stereo PCM WAV 저장 */
function writeStereoWav(filePath: string, left: Float32Array, right: Float32Array): void {
  const numSamples = left.length;
  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.tanh((left[i] ?? 0) * 0.9);
    const r = Math.tanh((right[i] ?? 0) * 0.9);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
  console.log(
    `[AUDIO v2 OK] ${path.basename(filePath)} (${Math.round(buf.length / 1024)} KB, ${(numSamples / SAMPLE_RATE).toFixed(2)}s)`
  );
}

/** 스테레오 시네마틱 홀 리버브 */
function applyStereoReverb(left: Float32Array, right: Float32Array, wet = 0.28): void {
  const tapsL = [
    { delay: Math.floor(SAMPLE_RATE * 0.031), gain: 0.42 },
    { delay: Math.floor(SAMPLE_RATE * 0.079), gain: 0.30 },
    { delay: Math.floor(SAMPLE_RATE * 0.157), gain: 0.21 },
    { delay: Math.floor(SAMPLE_RATE * 0.263), gain: 0.13 },
  ];
  const tapsR = [
    { delay: Math.floor(SAMPLE_RATE * 0.037), gain: 0.42 },
    { delay: Math.floor(SAMPLE_RATE * 0.091), gain: 0.30 },
    { delay: Math.floor(SAMPLE_RATE * 0.181), gain: 0.21 },
    { delay: Math.floor(SAMPLE_RATE * 0.293), gain: 0.13 },
  ];
  const outL = new Float32Array(left.length);
  const outR = new Float32Array(right.length);

  for (let i = 0; i < left.length; i++) {
    let revL = 0;
    let revR = 0;
    for (const t of tapsL) if (i >= t.delay) revL += (left[i - t.delay] ?? 0) * t.gain;
    for (const t of tapsR) if (i >= t.delay) revR += (right[i - t.delay] ?? 0) * t.gain;
    outL[i] = (left[i] ?? 0) * (1 - wet) + (revL * 0.72 + revR * 0.28) * wet;
    outR[i] = (right[i] ?? 0) * (1 - wet) + (revR * 0.72 + revL * 0.28) * wet;
  }
  left.set(outL);
  right.set(outR);
}

/** 심포닉 현악 패드 (Warm Strings) */
function addStringChord(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midis: ReadonlyArray<number>,
  durationSec: number,
  amp: number
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const attack = Math.max(1, Math.floor(Math.min(0.45, durationSec * 0.25) * SAMPLE_RATE));
  const release = Math.max(1, Math.floor(Math.min(0.55, durationSec * 0.3) * SAMPLE_RATE));

  for (let nIdx = 0; nIdx < midis.length; nIdx++) {
    const f0 = midiToFreq(midis[nIdx]!);
    const pan = midis.length > 1 ? (nIdx / (midis.length - 1)) * 0.8 - 0.4 : 0;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4);
    const gR = Math.sin(((pan + 1) * Math.PI) / 4);

    for (let i = 0; i < len; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= left.length) continue;
      const t = i / SAMPLE_RATE;
      let env = 1;
      if (i < attack) env = i / attack;
      else if (i > len - release) env = (len - i) / release;

      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 5.2 * t);
      const s =
        Math.sin(2 * Math.PI * f0 * vib * t) * 0.52 +
        Math.sin(2 * Math.PI * f0 * 1.003 * t) * 0.28 +
        Math.sin(2 * Math.PI * f0 * 2 * t) * 0.14 +
        Math.sin(2 * Math.PI * f0 * 3 * t) * 0.06;
      const v = (s * env * amp) / Math.sqrt(midis.length);
      left[idx] = (left[idx] ?? 0) + v * gL;
      right[idx] = (right[idx] ?? 0) + v * gR;
    }
  }
}

/** 시네마틱 프렌치 호른 / 브라스 (Epic Horn) */
function addBrassHorn(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midi: number,
  durationSec: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const f0 = midiToFreq(midi);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= left.length) continue;
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.14);
    const rel = i > len - SAMPLE_RATE * 0.28 ? (len - i) / (SAMPLE_RATE * 0.28) : 1;
    const swell = 0.85 + 0.25 * Math.sin(Math.PI * Math.min(1, t / durationSec));
    const bright = 0.5 + 0.5 * Math.min(1, t / 0.25);

    const s =
      Math.sin(2 * Math.PI * f0 * t) * 0.5 +
      Math.sin(2 * Math.PI * f0 * 2 * t) * 0.28 * bright +
      Math.sin(2 * Math.PI * f0 * 3 * t) * 0.14 * bright +
      Math.sin(2 * Math.PI * f0 * 4 * t) * 0.08 * bright;
    const v = s * attack * rel * swell * amp;
    left[idx] = (left[idx] ?? 0) + v * gL;
    right[idx] = (right[idx] ?? 0) + v * gR;
  }
}

/** 전략 하프 / 셀레스타 플럭 (Clean Harp / Bell) */
function addHarpPluck(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midi: number,
  durationSec: number,
  amp: number,
  pan = 0
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const f0 = midiToFreq(midi);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= left.length) continue;
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 3.1);
    const s =
      Math.sin(2 * Math.PI * f0 * t) * 0.65 +
      Math.sin(2 * Math.PI * f0 * 2 * t) * 0.22 * Math.exp(-t * 4.5) +
      Math.sin(2 * Math.PI * f0 * 3 * t) * 0.09 * Math.exp(-t * 7.0);
    const v = s * env * amp;
    left[idx] = (left[idx] ?? 0) + v * gL;
    right[idx] = (right[idx] ?? 0) + v * gR;
  }
}

/** 심포닉 팀파니 / 전장 대북 */
function addTimpaniHit(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  amp: number,
  baseHz = 72,
  pan = 0,
  seed = 101
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.9 * SAMPLE_RATE);
  const rng = createRng(seed);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= left.length) continue;
    const t = i / SAMPLE_RATE;
    const freq = baseHz + baseHz * 0.75 * Math.exp(-t * 22);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const body = Math.sin(phase) * Math.exp(-t * 4.8);
    const punch = rng() * Math.exp(-t * 55) * 0.35;
    const v = (body + punch) * amp;
    left[idx] = (left[idx] ?? 0) + v * gL;
    right[idx] = (right[idx] ?? 0) + v * gR;
  }
}

/** 1. BGM: 주성 내정 · 평화 전략 오케스트라 (24s 루프) */
function composeCastleCalm(outPath: string): void {
  const durationSec = 24.0;
  const total = Math.floor(SAMPLE_RATE * durationSec);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  // D minor → F major → C major → A minor → Bb → C → D minor (유럽+전략 대서사 톤)
  const prog: Array<[number, number[], number]> = [
    [0.0, [50, 57, 62, 65], 4.0],
    [4.0, [53, 57, 60, 65], 4.0],
    [8.0, [48, 55, 60, 64], 4.0],
    [12.0, [45, 52, 57, 60], 4.0],
    [16.0, [46, 53, 58, 62], 4.0],
    [20.0, [48, 55, 60, 64], 2.0],
    [22.0, [50, 57, 62, 65], 2.0],
  ];
  for (const [st, chord, dur] of prog) {
    addStringChord(left, right, st, chord, dur + 0.3, 0.28);
  }

  // 잔잔한 하프 아르페지오
  const harpPattern = [62, 65, 69, 74, 69, 65, 60, 65, 69, 72, 69, 65, 60, 64, 67, 72];
  for (let i = 0; i < 48; i++) {
    const note = harpPattern[i % harpPattern.length]!;
    addHarpPluck(left, right, i * 0.5, note, 1.3, 0.14, Math.sin(i * 0.6) * 0.45);
  }

  // 온화한 프렌치 호른 주제 선율
  const hornMelody: Array<[number, number, number]> = [
    [1.0, 69, 2.5],
    [4.5, 72, 2.8],
    [8.5, 67, 2.5],
    [12.5, 64, 2.8],
    [16.5, 65, 2.8],
    [20.0, 67, 1.8],
    [22.0, 62, 1.8],
  ];
  for (const [st, midi, dur] of hornMelody) {
    addBrassHorn(left, right, st, midi, dur, 0.16, 0.12);
  }

  applyStereoReverb(left, right, 0.36);
  const fade = Math.floor(SAMPLE_RATE * 0.25);
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    left[i] = (left[i] ?? 0) * g;
    right[i] = (right[i] ?? 0) * g;
    left[total - 1 - i] = (left[total - 1 - i] ?? 0) * g;
    right[total - 1 - i] = (right[total - 1 - i] ?? 0) * g;
  }
  writeStereoWav(outPath, left, right);
}

/** 2. BGM: 배수진 · 성채 방어 결전 긴장 오케스트라 (20s 루프) */
function composeLastStand(outPath: string): void {
  const durationSec = 20.0;
  const total = Math.floor(SAMPLE_RATE * durationSec);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  // 긴박한 120 BPM 오스티나토 팀파니 리듬
  for (let beat = 0; beat < 40; beat++) {
    const t = beat * 0.5;
    const accent = beat % 4 === 0 ? 0.52 : beat % 4 === 2 ? 0.36 : 0.22;
    addTimpaniHit(left, right, t, accent, beat % 4 === 0 ? 64 : 82, (beat % 2 === 0 ? -0.25 : 0.25), 500 + beat);
    if (beat % 4 === 3) {
      addTimpaniHit(left, right, t + 0.25, 0.28, 92, 0.2, 900 + beat);
    }
  }

  // 비장한 단조 현악 코드
  const chords: Array<[number, number[], number]> = [
    [0, [38, 50, 57, 62], 4],
    [4, [34, 46, 53, 62], 4],
    [8, [36, 48, 55, 60], 4],
    [12, [33, 45, 52, 57], 4],
    [16, [34, 46, 53, 58], 2],
    [18, [36, 48, 55, 60], 2],
  ];
  for (const [st, c, dur] of chords) {
    addStringChord(left, right, st, c, dur + 0.2, 0.34);
  }

  // 영웅 결전 호른 콜
  const brass: Array<[number, number, number]> = [
    [0.5, 62, 1.4], [2.0, 65, 1.4], [3.5, 69, 2.2],
    [6.5, 65, 1.2], [8.0, 67, 2.5],
    [11.0, 69, 1.4], [12.5, 72, 1.4], [14.0, 74, 2.5],
    [17.0, 70, 1.2], [18.5, 69, 1.3],
  ];
  for (const [st, m, dur] of brass) {
    addBrassHorn(left, right, st, m, dur, 0.28, -0.1);
  }

  applyStereoReverb(left, right, 0.3);
  const fade = Math.floor(SAMPLE_RATE * 0.2);
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    left[i] = (left[i] ?? 0) * g;
    right[i] = (right[i] ?? 0) * g;
    left[total - 1 - i] = (left[total - 1 - i] ?? 0) * g;
    right[total - 1 - i] = (right[total - 1 - i] ?? 0) * g;
  }
  writeStereoWav(outPath, left, right);
}

/** 3. SFX: 단독 징병 완료 (북 2연타 + 갑옷 금속음 + 집결 호른) */
function composeConscriptDone(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 2.2);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  addTimpaniHit(left, right, 0.0, 0.62, 74, -0.2, 11);
  addTimpaniHit(left, right, 0.22, 0.72, 66, 0.2, 12);
  addBrassHorn(left, right, 0.28, 62, 0.45, 0.35, -0.15);
  addBrassHorn(left, right, 0.58, 69, 1.2, 0.42, 0.15);
  addHarpPluck(left, right, 0.58, 81, 0.9, 0.22, 0.3);

  applyStereoReverb(left, right, 0.28);
  writeStereoWav(outPath, left, right);
}

/** 4. SFX: 기병 출진 · 말발굽 질주 (2.4s) */
function composeMarchCavalry(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 2.4);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const rng = createRng(777);

  // 다다닥-다다닥 갤럽 리듬 (좌→우 이동감)
  const gallopOffsets = [0.0, 0.08, 0.17, 0.36, 0.44, 0.53, 0.72, 0.80, 0.89, 1.08, 1.16, 1.25, 1.44, 1.52, 1.61, 1.80, 1.88, 1.97];
  gallopOffsets.forEach((t, idx) => {
    const pan = -0.6 + (idx / gallopOffsets.length) * 1.2;
    const amp = (0.35 + (idx % 3 === 0 ? 0.18 : 0)) * (1 - idx / (gallopOffsets.length * 1.6));
    addTimpaniHit(left, right, t, amp, 130 + (idx % 3) * 24, pan, 300 + idx);
    // 흙/자갈 스침
    const st = Math.floor(t * SAMPLE_RATE);
    for (let i = 0; i < 1800; i++) {
      const k = st + i;
      if (k >= total) break;
      const env = Math.exp(-(i / SAMPLE_RATE) * 45) * amp * 0.22;
      const n = rng() * env;
      left[k] = (left[k] ?? 0) + n * (1 - Math.max(0, pan));
      right[k] = (right[k] ?? 0) + n * (1 + Math.min(0, pan));
    }
  });
  // 출진 단축 호른
  addBrassHorn(left, right, 0.05, 67, 0.6, 0.24, -0.2);

  applyStereoReverb(left, right, 0.18);
  writeStereoWav(outPath, left, right);
}

/** 5. SFX: 공성 투석기 발사 & 성벽 충격 폭발 (2.5s) */
function composeCatapultHit(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 2.5);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const rng = createRng(999);

  // [0.0~0.75s] 투석기 날아가는 휘파람 바람소리
  for (let i = 0; i < Math.floor(0.75 * SAMPLE_RATE); i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.sin((t / 0.75) * Math.PI) * 0.25;
    const whoosh = rng() * env * (0.4 + 0.6 * (t / 0.75));
    const whistle = Math.sin(2 * Math.PI * (520 - 260 * t) * t) * env * 0.15;
    left[i] = (left[i] ?? 0) + whoosh + whistle;
    right[i] = (right[i] ?? 0) + whoosh * 0.9 + whistle;
  }

  // [0.75s] 성벽 강타 폭발 + 돌 파편 붕괴
  addTimpaniHit(left, right, 0.75, 0.95, 52, 0, 1001);
  addTimpaniHit(left, right, 0.79, 0.75, 38, -0.15, 1002);
  const impactStart = Math.floor(0.75 * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < Math.floor(1.5 * SAMPLE_RATE); i++) {
    const idx = impactStart + i;
    if (idx >= total) break;
    const t = i / SAMPLE_RATE;
    const n = rng();
    lp = lp * 0.82 + n * 0.18;
    const rubble = lp * Math.exp(-t * 2.6) * 0.85;
    const crack = n * Math.exp(-t * 18) * 0.5;
    left[idx] = (left[idx] ?? 0) + rubble + crack;
    right[idx] = (right[idx] ?? 0) + rubble * 0.95 - crack * 0.7;
  }

  applyStereoReverb(left, right, 0.34);
  writeStereoWav(outPath, left, right);
}

/** 6. SFX: 성벽 함락 & 기부 성채 점령 웅장한 팡파르 (3.6s) */
function composeWallBreach(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 3.6);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  addTimpaniHit(left, right, 0.0, 0.85, 56, 0, 2001);
  addTimpaniHit(left, right, 0.35, 0.65, 68, -0.25, 2002);
  addStringChord(left, right, 0.25, [50, 57, 62, 66, 69], 3.1, 0.44);
  addBrassHorn(left, right, 0.3, 62, 0.7, 0.38, -0.2);
  addBrassHorn(left, right, 0.85, 69, 0.7, 0.42, 0.2);
  addBrassHorn(left, right, 1.4, 74, 1.9, 0.48, 0);
  [74, 78, 81, 86].forEach((m, i) => addHarpPluck(left, right, 1.42 + i * 0.06, m, 1.8, 0.2, -0.4 + i * 0.26));

  applyStereoReverb(left, right, 0.38);
  writeStereoWav(outPath, left, right);
}

/** 7. SFX: 배수진(군세 열세) 발동 결의 호른 (2.8s) */
function composeLastStandHorn(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 2.8);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  addTimpaniHit(left, right, 0.0, 0.68, 60, 0, 3001);
  // 굵고 깊은 전쟁 호른 화음 (옥타브 + 완전5도)
  addBrassHorn(left, right, 0.08, 50, 2.3, 0.45, -0.25);
  addBrassHorn(left, right, 0.12, 57, 2.2, 0.38, 0.25);
  addBrassHorn(left, right, 0.75, 62, 1.8, 0.4, 0);
  addStringChord(left, right, 0.4, [38, 50, 57], 2.1, 0.28);

  applyStereoReverb(left, right, 0.4);
  writeStereoWav(outPath, left, right);
}

/** 8. SFX: 장수 레벨업 · 토지 승급 청량한 차임 (1.6s) */
function composeLevelupChime(outPath: string): void {
  const total = Math.floor(SAMPLE_RATE * 1.6);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  const notes = [69, 73, 76, 81, 85];
  notes.forEach((m, i) => {
    addHarpPluck(left, right, i * 0.085, m, 1.1, 0.32, -0.4 + i * 0.2);
  });
  addStringChord(left, right, 0.25, [57, 64, 69, 73], 1.15, 0.2);

  applyStereoReverb(left, right, 0.34);
  writeStereoWav(outPath, left, right);
}

const audioDir = path.resolve(process.cwd(), "public/assets/audio");
composeCastleCalm(path.join(audioDir, "bgm-castle-calm.wav"));
composeLastStand(path.join(audioDir, "bgm-last-stand.wav"));
composeConscriptDone(path.join(audioDir, "sfx-conscript-done.wav"));
composeMarchCavalry(path.join(audioDir, "sfx-march-cavalry.wav"));
composeCatapultHit(path.join(audioDir, "sfx-catapult-hit.wav"));
composeWallBreach(path.join(audioDir, "sfx-wall-breach.wav"));
composeLastStandHorn(path.join(audioDir, "sfx-last-stand-horn.wav"));
composeLevelupChime(path.join(audioDir, "sfx-levelup-chime.wav"));
console.log("SLG 신규 오디오 8종 생성 완료!");
