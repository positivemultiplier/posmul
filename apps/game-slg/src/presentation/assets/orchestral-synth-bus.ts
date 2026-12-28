/**
 * 삼국지 천하결전 콘서트홀 심포니 마스터링 버스 & 멀티보이스 오케스트라 합성 엔진
 * - 2.6초 스테레오 콘서트홀 컨볼루션 리버브 (초기 반사음 + 따뜻한 저역 감쇠 잔향)
 * - 마스터 웜 EQ (+5.5dB 저역 115Hz, +2.5dB 첼로·브라스 바디 320Hz, 고역 치찰음 완화) + 컴프레서
 * - 얇은 단일 사인/삼각파 제거 → 멀티 디튠 금관(호른·트롬본)·현악 앙상블·대고(Taiko)·청동 징·풍성한 고쟁 레이어링
 */

export interface OrchestralMasterBus {
  readonly sfxDry: GainNode;
  readonly sfxReverbSend: GainNode;
  readonly bgmInput: GainNode;
  readonly warmBus: GainNode;
  readonly connectedElements: WeakSet<HTMLMediaElement>;
}

/** 절차적 스테레오 콘서트홀 임펄스 응답 생성 (2.6초, 따뜻한 궁정·대강당 잔향) */
function createConcertHallImpulse(ctx: AudioContext, durationSec = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lpState = 0;
    // 채널별 약간 다른 감쇠 계수로 자연스러운 스테레오 공간감 형성
    const decayPower = ch === 0 ? 2.55 : 2.68;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const white = Math.random() * 2 - 1;
      // 부드러운 1차 로우패스 필터로 차가운 디지털 노이즈 제거 (따뜻한 홀 잔향)
      lpState = lpState * 0.84 + white * 0.16;
      const env = Math.pow(1 - t, decayPower);
      // 18~65ms 초기 반사음(Early Reflections) 살짝 강조
      const earlyBoost = i > sampleRate * 0.018 && i < sampleRate * 0.065 ? 1.35 : 1.0;
      data[i] = lpState * env * earlyBoost * 0.72;
    }
  }
  return impulse;
}

/** 공용 오케스트라 마스터링 버스 생성 (Dry + Concert Hall Reverb → Warm EQ → Compressor → Destination) */
export function createOrchestralMasterBus(ctx: AudioContext): OrchestralMasterBus {
  const warmBus = ctx.createGain();
  warmBus.gain.value = 1.0;

  // 1. 저역 웅장함 보강 (콘트라베이스·대고·튜바 바디감)
  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = "lowshelf";
  lowShelf.frequency.value = 115;
  lowShelf.gain.value = 5.5;

  // 2. 중저역 오케스트라 바디감 (호른·첼로 따뜻함)
  const bodyPeak = ctx.createBiquadFilter();
  bodyPeak.type = "peaking";
  bodyPeak.frequency.value = 310;
  bodyPeak.Q.value = 0.85;
  bodyPeak.gain.value = 2.5;

  // 3. 고역 거친 디지털 톤 부드럽게 완화
  const highShelf = ctx.createBiquadFilter();
  highShelf.type = "highshelf";
  highShelf.frequency.value = 5600;
  highShelf.gain.value = -1.8;

  // 4. 시네마틱 글루 컴프레서 (폭발력 + 클리핑 방지)
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 4.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.19;

  warmBus
    .connect(lowShelf)
    .connect(bodyPeak)
    .connect(highShelf)
    .connect(compressor)
    .connect(ctx.destination);

  // 스테레오 콘서트홀 컨볼루션 리버브 리턴
  const convolver = ctx.createConvolver();
  convolver.buffer = createConcertHallImpulse(ctx, 2.6);

  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.42;
  convolver.connect(reverbReturn).connect(warmBus);

  const sfxDry = ctx.createGain();
  sfxDry.gain.value = 0.92;
  sfxDry.connect(warmBus);

  const sfxReverbSend = ctx.createGain();
  sfxReverbSend.gain.value = 0.52;
  sfxReverbSend.connect(convolver);

  // BGM 전용 웜 EQ + 미세 홀 글루 입력
  const bgmInput = ctx.createGain();
  bgmInput.gain.value = 1.0;
  const bgmReverbTap = ctx.createGain();
  bgmReverbTap.gain.value = 0.14;
  bgmInput.connect(warmBus);
  bgmInput.connect(bgmReverbTap).connect(convolver);

  return {
    sfxDry,
    sfxReverbSend,
    bgmInput,
    warmBus,
    connectedElements: new WeakSet<HTMLMediaElement>(),
  };
}

/** HTMLAudioElement(BGM/가챠 테마)를 오케스트라 마스터링 버스에 안전하게 연결 */
export function attachMediaElementToOrchestralBus(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  audioEl: HTMLAudioElement
): void {
  if (bus.connectedElements.has(audioEl)) return;
  try {
    const src = ctx.createMediaElementSource(audioEl);
    src.connect(bus.bgmInput);
    bus.connectedElements.add(audioEl);
  } catch {
    // 이미 연결되었거나 브라우저 제약 시 네이티브 출력 유지
  }
}

/** 1. 제국 전고(Taiko War Drum): 서브베이스 + 가죽 막 울림 + 북채 어택 + 콘서트홀 잔향 */
export function triggerTaikoDrum(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  power = 0.85
): void {
  // 서브베이스 흉부 타격감 (64Hz -> 36Hz)
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = "sine";
  sub.frequency.setValueAtTime(66, startTime);
  sub.frequency.exponentialRampToValueAtTime(36, startTime + 0.34);
  subGain.gain.setValueAtTime(0.001, startTime);
  subGain.gain.linearRampToValueAtTime(0.55 * power, startTime + 0.006);
  subGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.62);
  sub.connect(subGain);
  subGain.connect(bus.sfxDry);
  subGain.connect(bus.sfxReverbSend);
  sub.start(startTime);
  sub.stop(startTime + 0.65);

  // 가죽 막 바디 울림 (148Hz -> 62Hz 로우패스)
  const body = ctx.createOscillator();
  const bodyFilter = ctx.createBiquadFilter();
  const bodyGain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(148, startTime);
  body.frequency.exponentialRampToValueAtTime(62, startTime + 0.24);
  bodyFilter.type = "lowpass";
  bodyFilter.frequency.setValueAtTime(360, startTime);
  bodyGain.gain.setValueAtTime(0.001, startTime);
  bodyGain.gain.linearRampToValueAtTime(0.38 * power, startTime + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.38);
  body.connect(bodyFilter).connect(bodyGain);
  bodyGain.connect(bus.sfxDry);
  bodyGain.connect(bus.sfxReverbSend);
  body.start(startTime);
  body.stop(startTime + 0.42);

  // 북채 타격 노이즈 트랜지언트 (28ms)
  const noiseLen = Math.floor(ctx.sampleRate * 0.045);
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i += 1) {
    ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.011));
  }
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 780;
  bp.Q.value = 1.2;
  const nGain = ctx.createGain();
  nGain.gain.value = 0.32 * power;
  noiseSrc.connect(bp).connect(nGain);
  nGain.connect(bus.sfxDry);
  nGain.connect(bus.sfxReverbSend);
  noiseSrc.start(startTime);
}

/** 2. 웅장한 오케스트라 금관(호른·트롬본·튜바 앙상블): 3중 디튠 톱니파 + 브라스 필터 블룸 */
export function triggerOrchestralBrass(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  freqs: ReadonlyArray<number>,
  durationSec: number,
  volume = 0.65
): void {
  const detunes = [-9, 0, 9];
  const perVoiceAmp = (volume * 0.14) / Math.max(1, freqs.length);

  freqs.forEach((freq) => {
    const voiceFilter = ctx.createBiquadFilter();
    voiceFilter.type = "lowpass";
    voiceFilter.Q.value = 1.6;
    voiceFilter.frequency.setValueAtTime(240, startTime);
    voiceFilter.frequency.exponentialRampToValueAtTime(Math.min(2400, freq * 5.2), startTime + 0.14);
    voiceFilter.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 2.1), startTime + durationSec);

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.001, startTime);
    voiceGain.gain.linearRampToValueAtTime(perVoiceAmp, startTime + 0.09);
    voiceGain.gain.setValueAtTime(perVoiceAmp * 0.88, startTime + Math.max(0.12, durationSec * 0.65));
    voiceGain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec + 0.18);

    voiceFilter.connect(voiceGain);
    voiceGain.connect(bus.sfxDry);
    voiceGain.connect(bus.sfxReverbSend);

    detunes.forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(cents, startTime);
      osc.connect(voiceFilter);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.22);
    });
  });
}

/** 3. 심포니 현악 앙상블(첼로·비올라·바이올린 스웰): 부드러운 활 어택 + 콘서트홀 잔향 */
export function triggerSymphonicStrings(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  freqs: ReadonlyArray<number>,
  durationSec: number,
  volume = 0.55
): void {
  const detunes = [-6.5, 6.5];
  const perVoiceAmp = (volume * 0.11) / Math.max(1, freqs.length);

  freqs.forEach((freq) => {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1450, startTime);
    lp.frequency.exponentialRampToValueAtTime(1950, startTime + durationSec * 0.45);
    lp.frequency.exponentialRampToValueAtTime(980, startTime + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(perVoiceAmp, startTime + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec + 0.35);

    lp.connect(gain);
    gain.connect(bus.sfxDry);
    gain.connect(bus.sfxReverbSend);

    detunes.forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(cents, startTime);
      osc.connect(lp);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.38);
    });
  });
}

/** 4. 황실 청동 징(Bronze Imperial Gong) + 심벌즈 워시 */
export function triggerBronzeGong(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  volume = 0.65
): void {
  const partials = [73.42, 114.5, 169.2, 238.4, 331.0, 472.6];
  partials.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? "sine" : "triangle";
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.988, startTime + 2.1);

    const amp = (volume * 0.15) / (1 + idx * 0.55);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(amp, startTime + 0.025 + idx * 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 2.2 - idx * 0.14);

    osc.connect(gain);
    gain.connect(bus.sfxDry);
    gain.connect(bus.sfxReverbSend);
    osc.start(startTime);
    osc.stop(startTime + 2.3);
  });

  // 따뜻한 심벌즈·징 금속 워시
  const len = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400;
  bp.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, startTime);
  g.gain.linearRampToValueAtTime(0.14 * volume, startTime + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + 1.35);
  src.connect(bp).connect(g);
  g.connect(bus.sfxReverbSend);
  g.connect(bus.sfxDry);
  src.start(startTime);
}

/** 5. 풍성한 국악 고쟁(Guzheng) + 첼로 저음 드론 아르페지오 (절대 얇지 않은 울림) */
export function triggerGrandGuzhengCascade(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  volume = 0.75
): void {
  // D 장조 5음계 (저역 D3부터 A5까지 풍성한 음역)
  const notes = [146.83, 220.0, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 880.0];
  notes.forEach((freq, idx) => {
    const t = startTime + idx * 0.044;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(3400, freq * 6), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.6), t + 0.65);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.1 * volume, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);

    lp.connect(gain);
    gain.connect(bus.sfxDry);
    gain.connect(bus.sfxReverbSend);

    // 기본음(톱니파 필터링) + 따뜻한 옥타브 배음
    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(freq, t);
    osc1.connect(lp);
    osc1.start(t);
    osc1.stop(t + 1.0);

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, t);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.35;
    osc2.connect(overtoneGain).connect(lp);
    osc2.start(t);
    osc2.stop(t + 0.85);
  });
}

/** 6. 묵직한 영웅패 착지 타격 (얇은 삐 소리 제거 → 석재/목탁 저음 턱 + 등급별 금관/하프 공명) */
export function triggerGrandSealSlam(
  ctx: AudioContext,
  bus: OrchestralMasterBus,
  startTime: number,
  index: number,
  rarity: number,
  volume = 0.7
): void {
  // 묵직한 목탁/석재 착지음 (118Hz -> 48Hz)
  const thud = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thud.type = "triangle";
  thud.frequency.setValueAtTime(118 + (index % 4) * 8, startTime);
  thud.frequency.exponentialRampToValueAtTime(48, startTime + 0.09);
  thudGain.gain.setValueAtTime(0.001, startTime);
  thudGain.gain.linearRampToValueAtTime(0.24 * volume, startTime + 0.004);
  thudGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.13);
  thud.connect(thudGain);
  thudGain.connect(bus.sfxDry);
  thudGain.connect(bus.sfxReverbSend);
  thud.start(startTime);
  thud.stop(startTime + 0.15);

  if (rarity >= 5) {
    // 5★: 웅장한 호른 5도 + 청동 종 공명
    triggerOrchestralBrass(ctx, bus, startTime, [146.83, 220.0, 293.66], 0.55, volume * 0.55);
  } else if (rarity === 4) {
    // 4★: 따뜻한 현악 피치카토 5도 (D4 + A4)
    [293.66, 440.0].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, startTime);
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(0.08 * volume, startTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.34);
      osc.connect(g);
      g.connect(bus.sfxDry);
      g.connect(bus.sfxReverbSend);
      osc.start(startTime);
      osc.stop(startTime + 0.38);
    });
  }
}
