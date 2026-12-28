/**
 * 삼국지 천하결전 Artlist 드롭인 + 듀얼데크 크로스페이드 + 하이브리드 오케스트라 오디오 엔진 v4
 * - 최우선 음원: `/assets/audio/artlist/manifest.json`에 등록된 Artlist.io 정품 음원 자동 로드
 * - 폴백 음원: Artlist 미등록 슬롯은 `/assets/audio/*.mp3`로 안전 폴백
 * - 듀얼데크 크로스페이드(850ms) + 첫 상호작용 자동 BGM 페이드인 + 화면 맥락별 동적 BGM 전환
 * - Web Audio 절차적 국악/오케스트라 레이어(고쟁 아르페지오·북소리·징 충격파·영웅패 스냅)
 */

export type BgmTrackMode = "OFF" | "PEACE" | "WAR" | "CALM" | "LAST_STAND";

export type SfxKey =
  | "click"
  | "warDrum"
  | "swordClash"
  | "rallyHorn"
  | "bossRoar"
  | "treasure"
  | "heal"
  | "fanfare"
  | "conscriptDone"
  | "marchCavalry"
  | "catapultHit"
  | "wallBreach"
  | "lastStandHorn"
  | "levelupChime";

interface ArtlistSlotEntry {
  readonly file?: string | null;
  readonly artlistTitle?: string;
  readonly artist?: string;
  readonly licenseId?: string;
}

interface ArtlistAudioManifest {
  readonly provider?: string;
  readonly version?: number;
  readonly basePath?: string;
  readonly bgm?: Partial<Record<Exclude<BgmTrackMode, "OFF"> | "GACHA_SUMMON", ArtlistSlotEntry>>;
  readonly sfx?: Partial<Record<SfxKey, ArtlistSlotEntry>>;
}

export interface ArtlistAudioStatus {
  readonly loaded: boolean;
  readonly appliedBgmCount: number;
  readonly totalBgmCount: number;
  readonly appliedSfxCount: number;
  readonly totalSfxCount: number;
}

const ARTLIST_MANIFEST_URL = "/assets/audio/artlist/manifest.json";

const DEFAULT_BGM_URLS: Record<Exclude<BgmTrackMode, "OFF">, string> = {
  PEACE: "/assets/audio/bgm-middle-plains.mp3?v=4",
  WAR: "/assets/audio/bgm-war-siege.mp3?v=4",
  CALM: "/assets/audio/bgm-castle-calm.mp3?v=4",
  LAST_STAND: "/assets/audio/bgm-last-stand.mp3?v=4",
};

const DEFAULT_GACHA_URL = "/assets/audio/gacha-summon-epic.mp3?v=4";

const DEFAULT_SFX_URLS: Record<SfxKey, string> = {
  click: "/assets/audio/sfx-click-jade.mp3?v=4",
  warDrum: "/assets/audio/sfx-war-drum.mp3?v=4",
  swordClash: "/assets/audio/sfx-sword-clash.mp3?v=4",
  rallyHorn: "/assets/audio/sfx-rally-horn.mp3?v=4",
  bossRoar: "/assets/audio/sfx-boss-roar.mp3?v=4",
  treasure: "/assets/audio/sfx-treasure-chime.mp3?v=4",
  heal: "/assets/audio/sfx-heal-chime.mp3?v=4",
  fanfare: "/assets/audio/sfx-fanfare-victory.mp3?v=4",
  conscriptDone: "/assets/audio/sfx-conscript-done.mp3?v=4",
  marchCavalry: "/assets/audio/sfx-march-cavalry.mp3?v=4",
  catapultHit: "/assets/audio/sfx-catapult-hit.mp3?v=4",
  wallBreach: "/assets/audio/sfx-wall-breach.mp3?v=4",
  lastStandHorn: "/assets/audio/sfx-last-stand-horn.mp3?v=4",
  levelupChime: "/assets/audio/sfx-levelup-chime.mp3?v=4",
};

class SlgSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private userUnlocked = false;
  private bgmVolume = 0.5;
  private sfxVolume = 0.8;
  private bgmMode: BgmTrackMode = "OFF";
  private desiredSceneBgm: Exclude<BgmTrackMode, "OFF"> = "PEACE";
  private bgmDisabledByUser = false;
  private manualBgmPinned = false;
  private duckMultiplier = 1;
  private bgmAudio: HTMLAudioElement | null = null;
  private gachaAudio: HTMLAudioElement | null = null;
  private gachaAudioUrl = "";
  private restoreTimer: number | null = null;
  private fadeTimers = new Map<HTMLAudioElement, number>();
  private sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private loadingSfx = new Map<SfxKey, Promise<AudioBuffer | null>>();
  private artlistManifest: ArtlistAudioManifest | null = null;
  private artlistLoaded = false;
  private manifestPromise: Promise<void> | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("posmul_slg_audio_prefs_v1");
        if (raw) {
          const parsed = JSON.parse(raw) as {
            muted?: boolean;
            bgmVolume?: number;
            sfxVolume?: number;
            bgmDisabledByUser?: boolean;
          };
          if (typeof parsed.muted === "boolean") this.muted = parsed.muted;
          if (typeof parsed.bgmVolume === "number") this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
          if (typeof parsed.sfxVolume === "number") this.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
          if (typeof parsed.bgmDisabledByUser === "boolean") this.bgmDisabledByUser = parsed.bgmDisabledByUser;
        }
      } catch {
        // 기본값 유지
      }
      // 브라우저 자동재생 정책 준수 — 첫 사용자 클릭/키입력 순간 사운드 잠금 해제 및 맥락 BGM 자동 페이드인
      const unlock = () => {
        this.userUnlocked = true;
        this.preloadCoreSfx();
        if (!this.muted && !this.bgmDisabledByUser && this.bgmMode === "OFF") {
          this.startBgmWithCrossfade(this.desiredSceneBgm, 1100);
        }
      };
      window.addEventListener("pointerdown", unlock, { once: true, capture: true });
      window.addEventListener("keydown", unlock, { once: true, capture: true });
      void this.loadArtlistManifest();
    }
  }

  /** 오디오 상태 변경 구독 (HUD BGM 표시·설정창 동기화용) */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // 리스너 예외 격리
      }
    });
  }

  private loadArtlistManifest(): Promise<void> {
    if (this.manifestPromise) return this.manifestPromise;
    if (typeof window === "undefined" || typeof fetch === "undefined") {
      this.artlistLoaded = true;
      return Promise.resolve();
    }
    this.manifestPromise = fetch(ARTLIST_MANIFEST_URL)
      .then((res) => (res.ok ? (res.json() as Promise<ArtlistAudioManifest>) : null))
      .then((manifest) => {
        if (manifest) {
          this.artlistManifest = manifest;
          this.sfxBuffers.clear();
        }
        this.artlistLoaded = true;
      })
      .catch(() => {
        this.artlistLoaded = true;
      });
    return this.manifestPromise;
  }

  private buildArtlistUrl(fileName: string | null | undefined): string | null {
    if (!fileName || !fileName.trim()) return null;
    const base = (this.artlistManifest?.basePath ?? "/assets/audio/artlist").replace(/\/+$/, "");
    const clean = fileName.trim().replace(/^\/+/, "");
    const ver = this.artlistManifest?.version ?? 1;
    return `${base}/${clean}?artlist_v=${ver}`;
  }

  private resolveBgmUrl(mode: Exclude<BgmTrackMode, "OFF">): string {
    const artlistUrl = this.buildArtlistUrl(this.artlistManifest?.bgm?.[mode]?.file);
    return artlistUrl ?? DEFAULT_BGM_URLS[mode];
  }

  private resolveGachaUrl(): string {
    const artlistUrl = this.buildArtlistUrl(this.artlistManifest?.bgm?.GACHA_SUMMON?.file);
    return artlistUrl ?? DEFAULT_GACHA_URL;
  }

  private resolveSfxUrl(key: SfxKey): string {
    const artlistUrl = this.buildArtlistUrl(this.artlistManifest?.sfx?.[key]?.file);
    return artlistUrl ?? DEFAULT_SFX_URLS[key];
  }

  getArtlistStatus(): ArtlistAudioStatus {
    const bgmKeys: ReadonlyArray<Exclude<BgmTrackMode, "OFF"> | "GACHA_SUMMON"> = [
      "PEACE",
      "WAR",
      "CALM",
      "LAST_STAND",
      "GACHA_SUMMON",
    ];
    const sfxKeys = Object.keys(DEFAULT_SFX_URLS) as SfxKey[];
    const appliedBgmCount = bgmKeys.filter((k) =>
      Boolean(this.artlistManifest?.bgm?.[k]?.file?.trim())
    ).length;
    const appliedSfxCount = sfxKeys.filter((k) =>
      Boolean(this.artlistManifest?.sfx?.[k]?.file?.trim())
    ).length;
    return {
      loaded: this.artlistLoaded,
      appliedBgmCount,
      totalBgmCount: bgmKeys.length,
      appliedSfxCount,
      totalSfxCount: sfxKeys.length,
    };
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (this.bgmAudio) this.bgmAudio.muted = next;
    if (this.gachaAudio) this.gachaAudio.muted = next;
    if (!next && this.userUnlocked && !this.bgmDisabledByUser && this.bgmMode === "OFF") {
      this.startBgmWithCrossfade(this.desiredSceneBgm, 700);
    }
    this.persistAudioPrefs();
    this.emitChange();
  }

  toggleMute(): boolean {
    this.userUnlocked = true;
    this.setMuted(!this.muted);
    return this.muted;
  }

  private persistAudioPrefs(): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        "posmul_slg_audio_prefs_v1",
        JSON.stringify({
          muted: this.muted,
          bgmVolume: this.bgmVolume,
          sfxVolume: this.sfxVolume,
          bgmDisabledByUser: this.bgmDisabledByUser,
        })
      );
    } catch {
      // 스토리지 제한 무시
    }
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    if (this.bgmAudio) this.bgmAudio.volume = this.computeEffectiveBgmVolume();
    this.persistAudioPrefs();
    this.emitChange();
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.gachaAudio) this.gachaAudio.volume = Math.min(1, this.sfxVolume + 0.1);
    this.persistAudioPrefs();
    this.emitChange();
  }

  private computeEffectiveBgmVolume(): number {
    return Math.max(0, Math.min(1, this.bgmVolume * this.duckMultiplier));
  }

  private cancelFade(audio: HTMLAudioElement): void {
    const existing = this.fadeTimers.get(audio);
    if (existing !== undefined && typeof window !== "undefined") {
      window.clearInterval(existing);
      this.fadeTimers.delete(audio);
    }
  }

  /** 부드러운 선형 볼륨 페이드 (크로스페이드 및 덕킹용) */
  private fadeAudioVolume(
    audio: HTMLAudioElement,
    toVolume: number,
    durationMs: number,
    onDone?: () => void
  ): void {
    if (typeof window === "undefined") return;
    this.cancelFade(audio);
    const clampedTo = Math.max(0, Math.min(1, toVolume));
    const fromVolume = Math.max(0, Math.min(1, audio.volume));
    if (durationMs <= 30 || Math.abs(clampedTo - fromVolume) < 0.005) {
      audio.volume = clampedTo;
      onDone?.();
      return;
    }
    const stepMs = 30;
    const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / totalSteps);
      // 부드러운 ease-out 커브
      const eased = 1 - Math.pow(1 - ratio, 2);
      audio.volume = Math.max(0, Math.min(1, fromVolume + (clampedTo - fromVolume) * eased));
      if (ratio >= 1) {
        this.cancelFade(audio);
        audio.volume = clampedTo;
        onDone?.();
      }
    }, stepMs);
    this.fadeTimers.set(audio, timer);
  }

  private getContext(): AudioContext | null {
    if (this.muted || !this.userUnlocked || typeof window === "undefined") return null;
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

    const primaryUrl = this.resolveSfxUrl(key);
    const fallbackUrl = DEFAULT_SFX_URLS[key];

    const fetchAndDecode = (url: string): Promise<AudioBuffer | null> =>
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
        .catch(() => null);

    const task = fetchAndDecode(primaryUrl)
      .then((buf) => (buf ? buf : primaryUrl !== fallbackUrl ? fetchAndDecode(fallbackUrl) : null))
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
    const scaled = Math.max(0, Math.min(1, volume * this.sfxVolume));

    const cached = this.sfxBuffers.get(key);
    if (cached) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = cached;
      gain.gain.value = scaled;
      src.connect(gain).connect(ctx.destination);
      src.start();
      return;
    }

    void this.loadSfxBuffer(key).then((buf) => {
      if (!buf || this.muted || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      gain.gain.value = scaled;
      src.connect(gain).connect(this.ctx.destination);
      src.start();
    });
  }

  preloadCoreSfx(): void {
    if (typeof window === "undefined") return;
    (["click", "warDrum", "swordClash", "fanfare", "treasure"] as SfxKey[]).forEach((k) => {
      void this.loadSfxBuffer(k);
    });
  }

  isBgmPlaying(): boolean {
    return this.bgmMode !== "OFF";
  }

  getBgmMode(): BgmTrackMode {
    return this.bgmMode;
  }

  /** 화면 맥락별 자동 크로스페이드 BGM 활성화 여부 */
  isAutoSceneBgmEnabled(): boolean {
    return !this.bgmDisabledByUser && !this.manualBgmPinned;
  }

  /** 화면 맥락(내성·월드·전장·배수진) 변화 시 자동 BGM 크로스페이드 요청 */
  setSceneBgm(mode: Exclude<BgmTrackMode, "OFF">): void {
    this.desiredSceneBgm = mode;
    if (this.bgmDisabledByUser || this.manualBgmPinned) return;
    if (!this.userUnlocked || this.muted) return;
    if (this.bgmMode === mode) return;
    this.startBgmWithCrossfade(mode, 850);
  }

  /** BGM 4트랙 순환: OFF → 주성 평온(CALM) → 중원 서사(PEACE) → 전장 군악(WAR) → 배수진 결전(LAST_STAND) → OFF */
  cycleBgmMode(): BgmTrackMode {
    this.userUnlocked = true;
    const order: ReadonlyArray<BgmTrackMode> = ["OFF", "CALM", "PEACE", "WAR", "LAST_STAND"];
    const idx = order.indexOf(this.bgmMode);
    const next = order[(idx + 1) % order.length] ?? "OFF";
    this.setBgmMode(next);
    return this.bgmMode;
  }

  /** 수동 고정 해제 후 화면 맥락 자동 BGM 모드로 복귀 */
  enableAutoSceneBgm(): void {
    this.userUnlocked = true;
    this.bgmDisabledByUser = false;
    this.manualBgmPinned = false;
    this.persistAudioPrefs();
    if (!this.muted) {
      this.startBgmWithCrossfade(this.desiredSceneBgm, 750);
    }
    this.emitChange();
  }

  toggleBgm(): boolean {
    this.userUnlocked = true;
    this.setBgmMode(this.bgmMode === "OFF" ? this.desiredSceneBgm : "OFF");
    return this.bgmMode !== "OFF";
  }

  setBgmMode(mode: BgmTrackMode): void {
    if (typeof window === "undefined") return;
    this.userUnlocked = true;
    if (mode === "OFF") {
      this.bgmDisabledByUser = true;
      this.manualBgmPinned = false;
      this.persistAudioPrefs();
      if (this.bgmAudio) {
        const outgoing = this.bgmAudio;
        this.fadeAudioVolume(outgoing, 0, 420, () => {
          outgoing.pause();
        });
      }
      this.bgmMode = "OFF";
      this.emitChange();
      return;
    }

    this.bgmDisabledByUser = false;
    this.manualBgmPinned = true;
    this.persistAudioPrefs();
    this.startBgmWithCrossfade(mode, 750);
  }

  private startBgmWithCrossfade(mode: Exclude<BgmTrackMode, "OFF">, fadeMs: number): void {
    if (typeof window === "undefined") return;
    const targetUrl = this.resolveBgmUrl(mode);
    const fallbackUrl = DEFAULT_BGM_URLS[mode];
    const targetVol = this.computeEffectiveBgmVolume();

    // 이미 같은 트랙이 재생 중이면 볼륨만 목표치로 부드럽게 보정
    if (this.bgmAudio && this.bgmAudio.src.endsWith(targetUrl)) {
      this.bgmAudio.muted = this.muted;
      this.bgmMode = mode;
      if (this.bgmAudio.paused) {
        this.bgmAudio.volume = 0;
        void this.bgmAudio
          .play()
          .then(() => {
            if (this.bgmAudio) this.fadeAudioVolume(this.bgmAudio, targetVol, fadeMs);
          })
          .catch(() => {
            this.bgmMode = "OFF";
            this.emitChange();
          });
      } else {
        this.fadeAudioVolume(this.bgmAudio, targetVol, fadeMs);
      }
      this.emitChange();
      return;
    }

    // 기존 트랙 페이드아웃 (듀얼데크 크로스페이드)
    const previous = this.bgmAudio;
    if (previous) {
      this.fadeAudioVolume(previous, 0, Math.min(600, fadeMs), () => {
        previous.pause();
      });
    }

    const nextAudio = new Audio(targetUrl);
    nextAudio.loop = true;
    nextAudio.volume = 0;
    nextAudio.muted = this.muted;

    if (targetUrl !== fallbackUrl) {
      nextAudio.addEventListener(
        "error",
        () => {
          if (this.bgmAudio === nextAudio && this.bgmMode === mode) {
            nextAudio.src = fallbackUrl;
            void nextAudio.play().catch(() => undefined);
          }
        },
        { once: true }
      );
    }

    this.bgmAudio = nextAudio;
    this.bgmMode = mode;
    this.preloadCoreSfx();
    this.emitChange();

    void nextAudio
      .play()
      .then(() => {
        if (this.bgmAudio === nextAudio) {
          this.fadeAudioVolume(nextAudio, this.computeEffectiveBgmVolume(), fadeMs);
        }
      })
      .catch(() => {
        if (this.bgmAudio === nextAudio) {
          this.bgmMode = "OFF";
          this.emitChange();
        }
      });
  }

  /** 무장 뽑기(명장 등용) 시네마틱 테마 재생 (메인 BGM 부드러운 덕킹 후 원복) */
  playGachaSummonEpic(): void {
    if (this.muted || typeof window === "undefined") return;
    this.userUnlocked = true;

    const targetUrl = this.resolveGachaUrl();
    if (this.gachaAudio && this.gachaAudioUrl === targetUrl) {
      this.gachaAudio.pause();
      this.gachaAudio.currentTime = 0;
    } else {
      if (this.gachaAudio) this.gachaAudio.pause();
      const audio = new Audio(targetUrl);
      if (targetUrl !== DEFAULT_GACHA_URL) {
        audio.addEventListener(
          "error",
          () => {
            audio.src = DEFAULT_GACHA_URL;
            void audio.play().catch(() => undefined);
          },
          { once: true }
        );
      }
      this.gachaAudio = audio;
      this.gachaAudioUrl = targetUrl;
    }

    this.duckMultiplier = 0.16;
    if (this.bgmAudio && this.bgmMode !== "OFF") {
      this.fadeAudioVolume(this.bgmAudio, this.computeEffectiveBgmVolume(), 280);
    }
    if (this.restoreTimer !== null) {
      window.clearTimeout(this.restoreTimer);
    }

    this.gachaAudio.volume = Math.min(1, Math.max(0.75, this.sfxVolume + 0.12));
    this.gachaAudio.muted = this.muted;
    this.gachaAudio.currentTime = 0;
    void this.gachaAudio.play().catch(() => undefined);

    this.restoreTimer = window.setTimeout(() => {
      this.duckMultiplier = 1;
      if (this.bgmAudio && this.bgmMode !== "OFF") {
        this.fadeAudioVolume(this.bgmAudio, this.computeEffectiveBgmVolume(), 700);
      }
      this.restoreTimer = null;
    }, 9200);
  }

  /** 3D 시네마틱 영상의 네이티브 오케스트라 사운드 재생 시 메인 BGM 부드러운 덕킹 */
  setCinematicDucking(active: boolean): void {
    this.duckMultiplier = active ? 0.16 : 1;
    if (!this.bgmAudio || this.bgmMode === "OFF") return;
    this.fadeAudioVolume(this.bgmAudio, this.computeEffectiveBgmVolume(), active ? 260 : 600);
  }

  stopGachaPreview(): void {
    if (this.gachaAudio) {
      const g = this.gachaAudio;
      this.fadeAudioVolume(g, 0, 220, () => {
        g.pause();
        g.currentTime = 0;
      });
    }
    if (this.restoreTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(this.restoreTimer);
      this.restoreTimer = null;
    }
    this.duckMultiplier = 1;
    if (this.bgmAudio && this.bgmMode !== "OFF") {
      this.fadeAudioVolume(this.bgmAudio, this.computeEffectiveBgmVolume(), 550);
    }
  }

  // =========================================================================
  // 절차적 Web Audio 하이브리드 가챠·전장 연출 사운드 (0ms 레이턴시)
  // =========================================================================

  /** 20연차 용문장 응집(CHARGING): 저음 대고 롤 + 상승 청동 징 배음 스웰 */
  playGachaChargeRise(): void {
    this.playSample("warDrum", 0.72);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.exponentialRampToValueAtTime(0.24 * this.sfxVolume, now + 0.44);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    master.connect(ctx.destination);

    // 저음 텐션 라이저 (68Hz -> 136Hz)
    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(136, now + 0.48);
    sub.connect(master);
    sub.start(now);
    sub.stop(now + 0.56);

    // 청동 징 배음 쉬머 (220Hz -> 440Hz)
    const shimmer = ctx.createOscillator();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(220, now);
    shimmer.frequency.exponentialRampToValueAtTime(440, now + 0.48);
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.45;
    shimmer.connect(shimmerGain).connect(master);
    shimmer.start(now);
    shimmer.stop(now + 0.56);
  }

  /** 20연차 용문장 폭발(BLAZE): 서브베이스 충격파 + D장조 웅장한 브라스/징 파워코드 */
  playGachaBlazeImpact(): void {
    this.playSample("warDrum", 0.92);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 서브베이스 충격파 (115Hz -> 38Hz 급강하)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(115, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.42);
    boomGain.gain.setValueAtTime(0.42 * this.sfxVolume, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    boom.connect(boomGain).connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.6);

    // 웅장한 동양 5음계 브라스·징 화음 (D3, A3, D4, F#4, A4)
    const chord = [146.83, 220.0, 293.66, 369.99, 440.0];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq, now);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.95);

      const amp = (i < 2 ? 0.08 : 0.06) * this.sfxVolume;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.08);
    });
  }

  /** 5★ 전설 명장 강림: 국악 고쟁(Guzheng) 5음계 아르페지오 글리산도 + 오케스트라 팡파르 */
  playGachaLegendReveal(): void {
    this.playSample("fanfare", 0.86);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // D 장조 동양 5음계(궁상각치우) 상승 고쟁 아르페지오
    const pentatonic = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
    pentatonic.forEach((freq, idx) => {
      const t = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11 * this.sfxVolume, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  /** 5×4 결과판 영웅패 착지 스냅 (5★ 황금종 / 4★ 옥패 차임 / 3★ 목탁 스냅) */
  playGachaCardSlam(index: number, rarity: number): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const baseFreq = rarity >= 5 ? 880 : rarity === 4 ? 659.25 : 340 + (index % 5) * 24;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = rarity >= 5 ? "sine" : "triangle";
    osc.frequency.setValueAtTime(baseFreq, now);
    if (rarity < 4) {
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.055);
    }

    const peak = (rarity >= 5 ? 0.14 : rarity === 4 ? 0.09 : 0.055) * this.sfxVolume;
    const decay = rarity >= 5 ? 0.45 : rarity === 4 ? 0.22 : 0.065;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + decay);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + decay + 0.02);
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

  playConscriptDone(): void {
    this.playSample("conscriptDone", 0.78);
  }

  playMarchCavalry(): void {
    this.playSample("marchCavalry", 0.72);
  }

  playCatapultHit(): void {
    this.playSample("catapultHit", 0.8);
  }

  playWallBreach(): void {
    this.playSample("wallBreach", 0.86);
  }

  playLastStandHorn(): void {
    this.playSample("lastStandHorn", 0.82);
  }

  playLevelupChime(): void {
    this.playSample("levelupChime", 0.72);
  }

  playKillStreak(count: number, isMusou: boolean): void {
    if (isMusou || count >= 10) {
      this.playSample("warDrum", 0.88);
      this.playSample("fanfare", 0.85);
    } else if (count >= 5) {
      this.playSample("warDrum", 0.82);
    } else if (count >= 3) {
      this.playSample("rallyHorn", 0.76);
    }
  }

  playShutdownReverse(): void {
    this.playSample("lastStandHorn", 0.86);
  }

  playSiegeImpact(isFinalTick = false): void {
    if (isFinalTick) {
      this.playSample("wallBreach", 0.9);
    } else {
      this.playSample("catapultHit", 0.8);
    }
  }
}

export const soundEngine = new SlgSoundEngine();
