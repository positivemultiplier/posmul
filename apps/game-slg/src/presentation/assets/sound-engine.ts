/**
 * 삼국지 천하결전 Artlist 드롭인 BGM & SFX 오디오 엔진 v3
 * - 최우선 음원: `/assets/audio/artlist/manifest.json`에 등록된 Artlist.io 정품 음원 자동 로드
 * - 폴백 음원: Artlist 미등록 슬롯은 `/assets/audio/*.mp3`로 안전 폴백
 * - 브라우저 자동재생 정책 준수: 첫 사용자 클릭/키입력 이후에만 재생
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
  private bgmVolume = 0.46;
  private sfxVolume = 0.78;
  private bgmMode: BgmTrackMode = "OFF";
  private bgmAudio: HTMLAudioElement | null = null;
  private gachaAudio: HTMLAudioElement | null = null;
  private gachaAudioUrl = "";
  private restoreTimer: number | null = null;
  private sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private loadingSfx = new Map<SfxKey, Promise<AudioBuffer | null>>();
  private artlistManifest: ArtlistAudioManifest | null = null;
  private artlistLoaded = false;
  private manifestPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("posmul_slg_audio_prefs_v1");
        if (raw) {
          const parsed = JSON.parse(raw) as { muted?: boolean; bgmVolume?: number; sfxVolume?: number };
          if (typeof parsed.muted === "boolean") this.muted = parsed.muted;
          if (typeof parsed.bgmVolume === "number") this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
          if (typeof parsed.sfxVolume === "number") this.sfxVolume = Math.max(0, Math.min(1, parsed.sfxVolume));
        }
      } catch {
        // 기본값 유지
      }
      // 23차 #17: 브라우저 자동재생 정책 준수 — 첫 사용자 클릭/키입력 이후에만 사운드 잠금 해제!
      const unlock = () => {
        this.userUnlocked = true;
      };
      window.addEventListener("pointerdown", unlock, { once: true, capture: true });
      window.addEventListener("keydown", unlock, { once: true, capture: true });
      void this.loadArtlistManifest();
    }
  }

  /** Artlist 드롭인 매니페스트 1회 로드 (실패 시 조용히 기본 폴백 유지) */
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
          // Artlist에 새 SFX가 등록돼 있으면 기존 캐시 무효화해 즉시 반영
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

  /** 현재 Artlist 음원 적용 슬롯 현황 반환 (설정·디버그 확인용) */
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
    this.persistAudioPrefs();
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
        JSON.stringify({ muted: this.muted, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume })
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
    if (this.bgmAudio) this.bgmAudio.volume = this.bgmVolume;
    this.persistAudioPrefs();
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.gachaAudio) this.gachaAudio.volume = Math.min(1, this.sfxVolume + 0.1);
    this.persistAudioPrefs();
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

    // 최초 호출 시 비동기 디코드 후 즉시 재생 (이후 호출은 0ms 지연!)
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

  /** 자주 쓰는 오케스트라 효과음 사전 프리로드 */
  preloadCoreSfx(): void {
    if (typeof window === "undefined") return;
    (["click", "warDrum", "swordClash", "fanfare"] as SfxKey[]).forEach((k) => {
      void this.loadSfxBuffer(k);
    });
  }

  isBgmPlaying(): boolean {
    return this.bgmMode !== "OFF";
  }

  getBgmMode(): BgmTrackMode {
    return this.bgmMode;
  }

  /** BGM 4트랙 순환: OFF → 주성 평화(CALM) → 중원 심포니(PEACE) → 전장 군악(WAR) → 배수진 결전(LAST_STAND) → OFF */
  cycleBgmMode(): BgmTrackMode {
    const order: ReadonlyArray<BgmTrackMode> = ["OFF", "CALM", "PEACE", "WAR", "LAST_STAND"];
    const idx = order.indexOf(this.bgmMode);
    const next = order[(idx + 1) % order.length] ?? "OFF";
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

    const targetUrl = this.resolveBgmUrl(mode);
    const fallbackUrl = DEFAULT_BGM_URLS[mode];
    if (!this.bgmAudio || !this.bgmAudio.src.endsWith(targetUrl)) {
      if (this.bgmAudio) this.bgmAudio.pause();
      const audio = new Audio(targetUrl);
      audio.loop = true;
      // Artlist 파일이 누락/오류 시 기본 폴백 음원으로 자동 전환
      if (targetUrl !== fallbackUrl) {
        audio.addEventListener(
          "error",
          () => {
            if (this.bgmAudio === audio && this.bgmMode === mode) {
              audio.src = fallbackUrl;
              void audio.play().catch(() => undefined);
            }
          },
          { once: true }
        );
      }
      this.bgmAudio = audio;
    }

    this.bgmAudio.volume = this.bgmVolume;
    this.bgmAudio.muted = this.muted;
    this.bgmMode = mode;
    this.preloadCoreSfx();
    void this.bgmAudio.play().catch(() => {
      this.bgmMode = "OFF";
    });
  }

  /** 무장 뽑기(명장 등용) 시네마틱 테마 재생 (Artlist 우선 · 메인 BGM 자동 덕킹) */
  playGachaSummonEpic(): void {
    if (this.muted || typeof window === "undefined") return;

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

  /** 3D 시네마틱 영상의 네이티브 오케스트라 사운드 재생 시 메인 BGM 자동 덕킹 */
  setCinematicDucking(active: boolean): void {
    if (!this.bgmAudio || this.bgmMode === "OFF") return;
    this.bgmAudio.volume = active ? Math.min(0.08, this.bgmVolume * 0.18) : this.bgmVolume;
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

  /** 23차 #17: 연참·천하무쌍 / 저지 역전 / 공성 전용 효과음 */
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
