/**
 * 삼국지 대서사 오케스트라 사운드트랙 (.wav) 작곡·렌더링 엔진
 * - 44.1kHz 16-bit Stereo PCM WAV 직접 생성 (외부 ffmpeg 불필요)
 * - 악기 구성:
 *   1. Karplus-Strong 물리 모델링 고쟁(Guzheng) 아르페지오 & 글리산도
 *   2. 디튠 스테레오 현악/금관 오케스트라 패드 (D 마이너 동양 5음계)
 *   3. 비브라토 해금/에르후 영웅 멜로디
 *   4. 다층 타이코(대북) 전장 북소리 & 크레센도 롤
 *   5. 대징(Tam-tam Gong) 폭발 + 멀티탭 스테레오 홀 리버브 마스터링
 */
import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 44100;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 16-bit Stereo PCM WAV 저장 */
function writeStereoWav(filePath: string, left: Float32Array, right: Float32Array) {
  const numSamples = left.length;
  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20); // Linear PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  // 소프트 리미터 + 16bit 변환
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.tanh((left[i] ?? 0) * 0.92);
    const r = Math.tanh((right[i] ?? 0) * 0.92);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
  console.log(`[AUDIO OK] ${filePath} (${Math.round(buf.length / 1024)} KB, ${(numSamples / SAMPLE_RATE).toFixed(1)}s)`);
}

/** 멀티탭 스테레오 콘서트홀 리버브 */
function applyStereoReverb(left: Float32Array, right: Float32Array, wet = 0.28) {
  const tapsL = [
    { delay: Math.floor(SAMPLE_RATE * 0.037), gain: 0.42 },
    { delay: Math.floor(SAMPLE_RATE * 0.089), gain: 0.30 },
    { delay: Math.floor(SAMPLE_RATE * 0.173), gain: 0.21 },
    { delay: Math.floor(SAMPLE_RATE * 0.291), gain: 0.14 },
  ];
  const tapsR = [
    { delay: Math.floor(SAMPLE_RATE * 0.043), gain: 0.42 },
    { delay: Math.floor(SAMPLE_RATE * 0.103), gain: 0.30 },
    { delay: Math.floor(SAMPLE_RATE * 0.197), gain: 0.21 },
    { delay: Math.floor(SAMPLE_RATE * 0.317), gain: 0.14 },
  ];
  const outL = new Float32Array(left.length);
  const outR = new Float32Array(right.length);

  for (let i = 0; i < left.length; i++) {
    let revL = 0;
    let revR = 0;
    for (const t of tapsL) {
      if (i >= t.delay) revL += (left[i - t.delay] ?? 0) * t.gain;
    }
    for (const t of tapsR) {
      if (i >= t.delay) revR += (right[i - t.delay] ?? 0) * t.gain;
    }
    outL[i] = (left[i] ?? 0) * (1 - wet) + (revL * 0.7 + revR * 0.3) * wet;
    outR[i] = (right[i] ?? 0) * (1 - wet) + (revR * 0.7 + revL * 0.3) * wet;
  }
  left.set(outL);
  right.set(outR);
}

/** 물리 모델링 고쟁(Guzheng) 플럭 추가 */
function addGuzheng(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midi: number,
  durationSec: number,
  amp: number,
  pan = 0
) {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const period = Math.max(8, Math.round(SAMPLE_RATE / freq));
  const ring = new Float32Array(period);

  // 초기 발현 버스트 (화이트 노이즈 + 밝은 하모닉)
  let seed = (midi * 9973 + start) >>> 0;
  for (let i = 0; i < period; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 4294967296) * 2 - 1;
    ring[i] = noise * 0.65 + Math.sin((2 * Math.PI * i) / period) * 0.35;
  }

  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);

  let idx = 0;
  for (let n = 0; n < len; n++) {
    const pos = start + n;
    if (pos >= left.length) break;
    const nextIdx = (idx + 1) % period;
    const sample = ring[idx] ?? 0;
    ring[idx] = 0.994 * 0.5 * (sample + (ring[nextIdx] ?? 0));
    idx = nextIdx;

    const env = Math.min(1, n / 120) * Math.exp(-n / (SAMPLE_RATE * durationSec * 0.55));
    const v = sample * amp * env;
    left[pos] = (left[pos] ?? 0) + v * panL;
    right[pos] = (right[pos] ?? 0) + v * panR;
  }
}

/** 웅장한 스테레오 오케스트라 스트링/호른 화음 */
function addOrchestraChord(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midis: number[],
  durationSec: number,
  amp: number,
  brass = false
) {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const attack = Math.floor(SAMPLE_RATE * (brass ? 0.14 : 0.45));
  const release = Math.floor(SAMPLE_RATE * (brass ? 0.45 : 0.65));

  for (let n = 0; n < len; n++) {
    const pos = start + n;
    if (pos >= left.length) break;
    const t = n / SAMPLE_RATE;

    let env = 1;
    if (n < attack) env = n / Math.max(1, attack);
    else if (n > len - release) env = Math.max(0, (len - n) / Math.max(1, release));

    let sumL = 0;
    let sumR = 0;
    for (let mIdx = 0; mIdx < midis.length; mIdx++) {
      const f = midiToFreq(midis[mIdx] ?? 60);
      const detune = 1 + (mIdx % 2 === 0 ? 0.0028 : -0.0028);
      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 4.8 * t);
      const fL = f * vib;
      const fR = f * detune * vib;

      const sL =
        Math.sin(2 * Math.PI * fL * t) * 0.55 +
        Math.sin(2 * Math.PI * fL * 2 * t) * (brass ? 0.32 : 0.2) +
        Math.sin(2 * Math.PI * fL * 3 * t) * (brass ? 0.2 : 0.09) +
        Math.sin(2 * Math.PI * fL * 4 * t) * (brass ? 0.12 : 0.04);

      const sR =
        Math.sin(2 * Math.PI * fR * t) * 0.55 +
        Math.sin(2 * Math.PI * fR * 2 * t) * (brass ? 0.32 : 0.2) +
        Math.sin(2 * Math.PI * fR * 3 * t) * (brass ? 0.2 : 0.09) +
        Math.sin(2 * Math.PI * fR * 4 * t) * (brass ? 0.12 : 0.04);

      sumL += sL;
      sumR += sR;
    }

    const scale = (amp * env) / Math.max(1, midis.length);
    left[pos] = (left[pos] ?? 0) + sumL * scale;
    right[pos] = (right[pos] ?? 0) + sumR * scale;
  }
}

/** 비브라토 에르후(해금) 영웅 리드 멜로디 */
function addErhuNote(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  midi: number,
  durationSec: number,
  amp: number
) {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(SAMPLE_RATE * 0.12);
  const release = Math.floor(SAMPLE_RATE * 0.18);
  let phase = 0;

  for (let n = 0; n < len; n++) {
    const pos = start + n;
    if (pos >= left.length) break;
    const t = n / SAMPLE_RATE;
    const vibDepth = Math.min(1, t / 0.35) * 0.011;
    const instFreq = freq * (1 + vibDepth * Math.sin(2 * Math.PI * 5.6 * t));
    phase += (2 * Math.PI * instFreq) / SAMPLE_RATE;

    let env = 1;
    if (n < attack) env = n / Math.max(1, attack);
    else if (n > len - release) env = Math.max(0, (len - n) / Math.max(1, release));

    const sig =
      Math.sin(phase) * 0.52 +
      Math.sin(phase * 2) * 0.28 +
      Math.sin(phase * 3) * 0.16 +
      Math.sin(phase * 5) * 0.06;

    const v = sig * amp * env;
    left[pos] = (left[pos] ?? 0) + v * 0.78;
    right[pos] = (right[pos] ?? 0) + v * 0.68;
  }
}

/** 묵직한 전장 타이코(대북) 타격 */
function addWarDrum(left: Float32Array, right: Float32Array, startSec: number, amp: number, pitch = 88) {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(SAMPLE_RATE * 0.65);
  let phase = 0;
  let seed = (start * 1337) >>> 0;

  for (let n = 0; n < len; n++) {
    const pos = start + n;
    if (pos >= left.length) break;
    const t = n / SAMPLE_RATE;
    const f = 38 + (pitch - 38) * Math.exp(-t * 11);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;

    seed = (seed * 1664525 + 1013904223) >>> 0;
    const slap = ((seed / 4294967296) * 2 - 1) * Math.exp(-t * 36) * 0.45;
    const body = Math.sin(phase) * Math.exp(-t * 5.2);
    const v = (body + slap) * amp;
    left[pos] = (left[pos] ?? 0) + v;
    right[pos] = (right[pos] ?? 0) + v;
  }
}

/** 거대한 동양 대징(Tam-tam Gong) 폭발 */
function addEpicGong(left: Float32Array, right: Float32Array, startSec: number, amp: number) {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(SAMPLE_RATE * 4.5);
  const partials = [110, 147, 196, 261, 311, 415, 587, 740, 1046];
  let seed = 88881;

  for (let n = 0; n < len; n++) {
    const pos = start + n;
    if (pos >= left.length) break;
    const t = n / SAMPLE_RATE;

    seed = (seed * 1664525 + 1013904223) >>> 0;
    const shimmer = ((seed / 4294967296) * 2 - 1) * Math.exp(-t * 2.1) * 0.35;

    let metal = 0;
    for (let i = 0; i < partials.length; i++) {
      const f = (partials[i] ?? 200) * (1 + 0.004 * Math.sin(t * (2.3 + i)));
      metal += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * (0.55 + i * 0.16)) * (1 / (i + 1.4));
    }

    const attack = Math.min(1, t / 0.015);
    const v = (metal * 1.4 + shimmer) * amp * attack;
    left[pos] = (left[pos] ?? 0) + v * 0.95;
    right[pos] = (right[pos] ?? 0) + v * 1.05;
  }
}

/** 트랙 1: 중원 대서사 오케스트라 메인 BGM (24초 심리스 루프, BPM 80) */
function composeMainBgm(outPath: string) {
  const durationSec = 24;
  const total = Math.floor(SAMPLE_RATE * durationSec);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  // D 마이너 동양 서사 진행: Dm - Bb - C - Dm (각 3초 × 2회전 = 24초)
  const chords = [
    { start: 0, notes: [38, 50, 57, 62, 65] }, // Dm
    { start: 3, notes: [34, 46, 53, 58, 62] }, // Bb
    { start: 6, notes: [36, 48, 55, 60, 64] }, // C
    { start: 9, notes: [38, 50, 57, 62, 69] }, // Dm (높은 A)
    { start: 12, notes: [38, 50, 57, 62, 65] }, // Dm
    { start: 15, notes: [34, 46, 53, 58, 65] }, // Bb
    { start: 18, notes: [36, 48, 55, 60, 67] }, // C
    { start: 21, notes: [38, 50, 57, 62, 65] }, // Dm
  ];

  for (const c of chords) {
    addOrchestraChord(left, right, c.start, c.notes, 3.25, 0.34, false);
    addOrchestraChord(left, right, c.start, c.notes.slice(0, 3), 2.9, 0.2, true);
  }

  // 전장 타이코 대북 패턴 (장엄한 3/4 + 4/4 행진감)
  for (let bar = 0; bar < 8; bar++) {
    const t0 = bar * 3;
    addWarDrum(left, right, t0 + 0.0, 0.42, 86);
    addWarDrum(left, right, t0 + 1.12, 0.24, 98);
    addWarDrum(left, right, t0 + 1.5, 0.34, 82);
    addWarDrum(left, right, t0 + 2.25, 0.26, 94);
    if (bar === 3 || bar === 7) {
      addWarDrum(left, right, t0 + 2.62, 0.32, 102);
      addWarDrum(left, right, t0 + 2.81, 0.36, 108);
    }
  }

  // 고쟁 아르페지오 (동양 5음계 D-E-F-A-C)
  const guzhengScale = [62, 64, 65, 69, 72, 74, 77, 81];
  for (let i = 0; i < 64; i++) {
    const t = i * 0.375;
    const note = guzhengScale[(i * 3 + Math.floor(i / 8)) % guzhengScale.length] ?? 69;
    addGuzheng(left, right, t, note, 1.35, 0.16, (i % 2 === 0 ? -0.45 : 0.45));
  }

  // 에르후 영웅 주제 멜로디
  const melody: Array<[number, number, number]> = [
    [0.0, 69, 1.4], [1.5, 74, 1.4],
    [3.0, 77, 1.0], [4.1, 74, 0.8], [5.0, 72, 0.9],
    [6.0, 74, 1.4], [7.5, 72, 1.4],
    [9.0, 69, 2.6],
    [12.0, 74, 1.4], [13.5, 77, 1.4],
    [15.0, 81, 1.3], [16.5, 77, 1.3],
    [18.0, 79, 1.4], [19.5, 76, 1.4],
    [21.0, 74, 2.7],
  ];
  for (const [start, midi, dur] of melody) {
    addErhuNote(left, right, start, midi, dur, 0.26);
  }

  addEpicGong(left, right, 0.0, 0.22);
  addEpicGong(left, right, 12.0, 0.25);
  applyStereoReverb(left, right, 0.32);

  // 루프 끝 0.15초 크로스페이드 페이드아웃으로 클릭 노이즈 방지
  const fade = Math.floor(SAMPLE_RATE * 0.15);
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    left[i] = (left[i] ?? 0) * g;
    right[i] = (right[i] ?? 0) * g;
    left[total - 1 - i] = (left[total - 1 - i] ?? 0) * g;
    right[total - 1 - i] = (right[total - 1 - i] ?? 0) * g;
  }

  writeStereoWav(outPath, left, right);
}

/** 트랙 2: 무장 뽑기(명장 등용) 웅장한 시네마틱 하이라이트 (9초) */
function composeGachaEpic(outPath: string) {
  const durationSec = 9.0;
  const total = Math.floor(SAMPLE_RATE * durationSec);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  // [0.0s ~ 2.3s] 긴장감 빌드업: 점점 빨라지는 전장 대북 롤 + 상승 고쟁 글리산도
  const drumHits = [0.0, 0.45, 0.85, 1.2, 1.48, 1.72, 1.92, 2.08, 2.2, 2.3];
  drumHits.forEach((t, idx) => {
    addWarDrum(left, right, t, 0.22 + idx * 0.045, 84 + idx * 3);
  });

  // 고쟁 폭포수 상승 글리산도 (D3 → A5)
  const glissNotes = [50, 52, 53, 57, 60, 62, 64, 65, 69, 72, 74, 76, 77, 81, 84, 86];
  glissNotes.forEach((m, idx) => {
    addGuzheng(left, right, 0.9 + idx * 0.095, m, 1.4, 0.2, (idx / glissNotes.length) * 1.4 - 0.7);
  });

  // 저음 서스펜스 드론
  addOrchestraChord(left, right, 0.0, [38, 45, 50], 2.5, 0.3, false);

  // [2.4s] ★ 클라이맥스 폭발: 대징 + 대북 강타 + 영웅 금관 브라스 팡파르!!
  addEpicGong(left, right, 2.4, 0.65);
  addWarDrum(left, right, 2.4, 0.7, 74);
  addOrchestraChord(left, right, 2.42, [38, 50, 57, 62, 69, 74], 2.4, 0.55, true); // 장엄 D5 파워 코드
  addOrchestraChord(left, right, 4.5, [34, 46, 53, 62, 69, 77], 1.7, 0.48, true); // Bbmaj7 영웅 전환
  addOrchestraChord(left, right, 6.0, [36, 48, 55, 64, 72, 79], 1.2, 0.48, true); // C
  addOrchestraChord(left, right, 7.0, [38, 50, 57, 66, 74, 81], 2.0, 0.52, true); // D 장조 피카르디 종지(승리감!)

  // 영웅 개선 에르후 멜로디
  addErhuNote(left, right, 2.5, 74, 1.8, 0.34);
  addErhuNote(left, right, 4.4, 77, 1.3, 0.32);
  addErhuNote(left, right, 5.8, 79, 1.1, 0.32);
  addErhuNote(left, right, 7.0, 81, 1.9, 0.36);

  // 클라이맥스 장식 고쟁 화음
  [74, 77, 81, 86].forEach((m, i) => addGuzheng(left, right, 2.45 + i * 0.05, m, 2.4, 0.25, -0.5 + i * 0.33));
  [74, 78, 81, 86].forEach((m, i) => addGuzheng(left, right, 7.05 + i * 0.05, m, 1.9, 0.25, -0.5 + i * 0.33));

  applyStereoReverb(left, right, 0.36);

  // 끝 0.4초 부드러운 페이드아웃
  const fadeOut = Math.floor(SAMPLE_RATE * 0.45);
  for (let i = 0; i < fadeOut; i++) {
    const g = i / fadeOut;
    left[total - 1 - i] = (left[total - 1 - i] ?? 0) * g;
    right[total - 1 - i] = (right[total - 1 - i] ?? 0) * g;
  }

  writeStereoWav(outPath, left, right);
}

const audioDir = path.resolve(process.cwd(), "public/assets/audio");
composeMainBgm(path.join(audioDir, "bgm-middle-plains.wav"));
composeGachaEpic(path.join(audioDir, "gacha-summon-epic.wav"));
