/**
 * 삼국지 오케스트라 BGM + 무장 등용 시네마틱 오디오 디렉터 + WebAudio 효과음 엔진
 * - 메인 BGM: /assets/audio/bgm-middle-plains.wav (24초 심리스 루프)
 * - 무장 등용 하이라이트: /assets/audio/gacha-summon-epic.wav (2.4초 대북 빌드업 → 대징 폭발)
 */
class SlgSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmPlaying = false;
  private bgmAudio: HTMLAudioElement | null = null;
  private gachaAudio: HTMLAudioElement | null = null;
  private restoreTimer: number | null = null;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isBgmPlaying(): boolean {
    return this.bgmPlaying;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.bgmAudio) this.bgmAudio.muted = this.muted;
    if (this.gachaAudio) this.gachaAudio.muted = this.muted;
    return this.muted;
  }

  /** 메인 삼국지 오케스트라 BGM ON/OFF */
  toggleBgm(): boolean {
    if (typeof window === "undefined") return false;
    if (!this.bgmAudio) {
      this.bgmAudio = new Audio("/assets/audio/bgm-middle-plains.wav");
      this.bgmAudio.loop = true;
      this.bgmAudio.volume = 0.42;
      this.bgmAudio.muted = this.muted;
    }

    if (this.bgmPlaying) {
      this.bgmAudio.pause();
      this.bgmPlaying = false;
    } else {
      this.bgmAudio.muted = this.muted;
      void this.bgmAudio.play().catch(() => {
        this.bgmPlaying = false;
      });
      this.bgmPlaying = true;
    }
    return this.bgmPlaying;
  }

  /** 무장 뽑기(명장 등용) 웅장한 9초 시네마틱 테마 재생 (메인 BGM 자동 덕킹) */
  playGachaSummonEpic(): void {
    if (this.muted || typeof window === "undefined") return;

    if (this.gachaAudio) {
      this.gachaAudio.pause();
      this.gachaAudio.currentTime = 0;
    } else {
      this.gachaAudio = new Audio("/assets/audio/gacha-summon-epic.wav");
    }

    if (this.bgmAudio && this.bgmPlaying) {
      this.bgmAudio.volume = 0.1;
    }
    if (this.restoreTimer !== null) {
      window.clearTimeout(this.restoreTimer);
    }

    this.gachaAudio.volume = 0.85;
    this.gachaAudio.muted = this.muted;
    this.gachaAudio.currentTime = 0;
    void this.gachaAudio.play().catch(() => undefined);

    this.restoreTimer = window.setTimeout(() => {
      if (this.bgmAudio && this.bgmPlaying) {
        this.bgmAudio.volume = 0.42;
      }
      this.restoreTimer = null;
    }, 8800);
  }

  stopGachaPreview(): void {
    if (this.gachaAudio) {
      this.gachaAudio.pause();
      this.gachaAudio.currentTime = 0;
    }
    if (this.bgmAudio && this.bgmPlaying) {
      this.bgmAudio.volume = 0.42;
    }
  }

  playClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.06);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playWarDrum(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.19].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(idx === 0 ? 115 : 95, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.28);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  /** 금속 검격 충돌 효과음 (밴드패스 노이즈 + 고주파 금속 공명) */
  playSwordClash(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.24));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2600, now);
    filter.Q.setValueAtTime(3.6, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    [1980, 3140].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const ringGain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.13);
      ringGain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.05, now);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(ringGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    });
  }

  /** 중원 보스 격돌 묵직한 저음 굉음 */
  playBossRoar(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.62);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.26, now + 0.06);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    filter.connect(masterGain).connect(ctx.destination);

    [86, 62].forEach((startFreq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.48, now + 0.65);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.7);
    });
  }

  /** 전설 보물 획득 영롱한 동양 오음계 차임 */
  playTreasureDrop(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      harmonic.type = "triangle";
      harmonic.frequency.setValueAtTime(freq * 2, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      harmonic.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      harmonic.start(t);
      osc.stop(t + 0.44);
      harmonic.stop(t + 0.44);
    });
  }

  /** 장엄한 연맹 집결 뿔나팔 */
  playRallyHorn(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.linearRampToValueAtTime(1150, now + 0.25);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.82);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.18, now + 0.16);
    masterGain.gain.setValueAtTime(0.16, now + 0.52);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    filter.connect(masterGain).connect(ctx.destination);

    [196, 293.66].forEach((baseFreq) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(baseFreq * 0.96, now);
      osc.frequency.linearRampToValueAtTime(baseFreq, now + 0.14);
      osc.frequency.setValueAtTime(baseFreq, now + 0.84);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.9);
    });
  }

  /** 의관 치유 맑은 종소리 */
  playHealChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 880, 1318.5].forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playFanfare(epic = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = epic ? [392, 440, 523.25, 587.33, 783.99] : [392, 523.25, 659.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }
}

export const soundEngine = new SlgSoundEngine();
