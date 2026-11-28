/**
 * 삼국지 천하결전 AAA 심포니 오케스트라 BGM & 고품격 샘플 SFX 엔진 v2
 * - 8비트 전자 Oscillator 효과음을 전면 폐기하고, 44.1kHz 스테레오 콘서트홀 리버브 마스터링 WAV 샘플 재생
 * - BGM 2트랙 전환 지원:
 *   - "PEACE": 중원 대서사시 심포니 오케스트라 (bgm-middle-plains.wav?v=2)
 *   - "WAR":   적벽·공성 전장 군악 교향곡 (bgm-war-siege.wav?v=2)
 * - 무장 등용 시네마틱 테마: gacha-summon-epic.wav?v=2 (자동 덕킹)
 */

export type BgmTrackMode = "OFF" | "PEACE" | "WAR";

type SfxKey =
  | "click"
  | "warDrum"
  | "swordClash"
  | "rallyHorn"
  | "bossRoar"
  | "treasure"
  | "heal"
  | "fanfare";

const BGM_URLS: Record<Exclude<BgmTrackMode, "OFF">, string> = {
  PEACE: "/assets/audio/bgm-middle-plains.wav?v=2",
  WAR: "/assets/audio/bgm-war-siege.wav?v=2",
};

const SFX_URLS: Record<SfxKey, string> = {
  click: "/assets/audio/sfx-click-jade.wav?v=2",
  warDrum: "/assets/audio/sfx-war-drum.wav?v=2",
  swordClash: "/assets/audio/sfx-sword-clash.wav?v=2",
  rallyHorn: "/assets/audio/sfx-rally-horn.wav?v=2",
  bossRoar: "/assets/audio/sfx-boss-roar.wav?v=2",
  treasure: "/assets/audio/sfx-treasure-chime.wav?v=2",
  heal: "/assets/audio/sfx-heal-chime.wav?v=2",
  fanfare: "/assets/audio/sfx-fanfare-victory.wav?v=2",
};

class SlgSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmMode: BgmTrackMode = "OFF";
  private bgmAudio: HTMLAudioElement | null = null;
  private gachaAudio: HTMLAudioElement | null = null;
  private restoreTimer: number | null = null;
  private sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private loadingSfx = new Map<SfxKey, Promise<AudioBuffer | null>>();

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

  private async loadSfxBuffer(key: SfxKey): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers.get(key);
    if (cached) return cached;
    const inflight = this.loadingSfx.get(key);
    if (inflight) return inflight;

    const ctx = this.getContext();
    if (!ctx) return null;

    const task = fetch(SFX_URLS[key])
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.sfxBuffers.set(key, buf);
        this.loadingSfx.delete(key);
        return buf;
      })
      .catch(() => {
        this.loadingSfx.delete(key);
        return null;
      });

    this.loadingSfx.set(key, task);
    return task;
  }

  private playSample(key: SfxKey, volume = 0.72): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const cached = this.sfxBuffers.get(key);
    if (cached) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = cached;
      gain.gain.value = volume;
      src.connect(gain).connect(ctx.destination);
      src.start();
      return;
    }

    // 최초 호출 시 비동기 디코드 후 즉시 재생 (이후 호출은 0ms 지연!)
    void this.loadSfxBuffer(key).then((buf) => {
      if (!buf || this.muted || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      gain.gain.value = volume;
      src.connect(gain).connect(this.ctx.destination);
      src.start();
    });
  }

  /** 자주 쓰는 오케스트라 효과음 사전 프리로드 */
  preloadCoreSfx(): void {
    if (typeof window === "undefined") return;
    (["click", "warDrum", "swordClash", "fanfare"] as SfxKey[]).forEach((k) => {
      void this.loadSfxBuffer(k);
    });
  }

  isMuted(): boolean {
    return this.muted;
  }

  isBgmPlaying(): boolean {
    return this.bgmMode !== "OFF";
  }

  getBgmMode(): BgmTrackMode {
    return this.bgmMode;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.bgmAudio) this.bgmAudio.muted = this.muted;
    if (this.gachaAudio) this.gachaAudio.muted = this.muted;
    return this.muted;
  }

  /** BGM 트랙 순환: OFF → 중원 심포니(PEACE) → 전장 군악(WAR) → OFF */
  cycleBgmMode(): BgmTrackMode {
    const next: BgmTrackMode =
      this.bgmMode === "OFF" ? "PEACE" : this.bgmMode === "PEACE" ? "WAR" : "OFF";
    this.setBgmMode(next);
    return this.bgmMode;
  }

  /** 기존 호출 호환용 토글 (OFF ↔ PEACE) */
  toggleBgm(): boolean {
    this.setBgmMode(this.bgmMode === "OFF" ? "PEACE" : "OFF");
    return this.bgmMode !== "OFF";
  }

  setBgmMode(mode: BgmTrackMode): void {
    if (typeof window === "undefined") return;
    if (mode === "OFF") {
      if (this.bgmAudio) {
        this.bgmAudio.pause();
      }
      this.bgmMode = "OFF";
      return;
    }

    const targetUrl = BGM_URLS[mode];
    if (!this.bgmAudio || !this.bgmAudio.src.endsWith(targetUrl)) {
      if (this.bgmAudio) this.bgmAudio.pause();
      this.bgmAudio = new Audio(targetUrl);
      this.bgmAudio.loop = true;
    }

    this.bgmAudio.volume = mode === "WAR" ? 0.44 : 0.48;
    this.bgmAudio.muted = this.muted;
    this.bgmMode = mode;
    this.preloadCoreSfx();
    void this.bgmAudio.play().catch(() => {
      this.bgmMode = "OFF";
    });
  }

  /** 무장 뽑기(명장 등용) 웅장한 9.2초 심포니 시네마틱 테마 재생 (메인 BGM 자동 덕킹) */
  playGachaSummonEpic(): void {
    if (this.muted || typeof window === "undefined") return;

    if (this.gachaAudio) {
      this.gachaAudio.pause();
      this.gachaAudio.currentTime = 0;
    } else {
      this.gachaAudio = new Audio("/assets/audio/gacha-summon-epic.wav?v=2");
    }

    if (this.bgmAudio && this.bgmMode !== "OFF") {
      this.bgmAudio.volume = 0.08;
    }
    if (this.restoreTimer !== null) {
      window.clearTimeout(this.restoreTimer);
    }

    this.gachaAudio.volume = 0.88;
    this.gachaAudio.muted = this.muted;
    this.gachaAudio.currentTime = 0;
    void this.gachaAudio.play().catch(() => undefined);

    this.restoreTimer = window.setTimeout(() => {
      if (this.bgmAudio && this.bgmMode !== "OFF") {
        this.bgmAudio.volume = this.bgmMode === "WAR" ? 0.44 : 0.48;
      }
      this.restoreTimer = null;
    }, 9200);
  }

  stopGachaPreview(): void {
    if (this.gachaAudio) {
      this.gachaAudio.pause();
      this.gachaAudio.currentTime = 0;
    }
    if (this.bgmAudio && this.bgmMode !== "OFF") {
      this.bgmAudio.volume = this.bgmMode === "WAR" ? 0.44 : 0.48;
    }
  }

  playClick(): void {
    this.playSample("click", 0.48);
  }

  playWarDrum(): void {
    this.playSample("warDrum", 0.78);
  }

  playSwordClash(): void {
    this.playSample("swordClash", 0.72);
  }

  playBossRoar(): void {
    this.playSample("bossRoar", 0.8);
  }

  playTreasureDrop(): void {
    this.playSample("treasure", 0.75);
  }

  playRallyHorn(): void {
    this.playSample("rallyHorn", 0.8);
  }

  playHealChime(): void {
    this.playSample("heal", 0.68);
  }

  playFanfare(epic = false): void {
    this.playSample("fanfare", epic ? 0.82 : 0.62);
  }
}

export const soundEngine = new SlgSoundEngine();
