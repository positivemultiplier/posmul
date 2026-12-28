"use client";

import { useEffect, useState } from "react";
import { Cpu, Map, Music, Settings, ShieldCheck, Volume2, VolumeX, X } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import { soundEngine, type BgmTrackMode } from "../assets/sound-engine";
import {
  loadPerfPreference,
  PERF_TIER_LABELS,
  savePerfPreference,
  type ClientPerfPreference,
} from "../canvas/client-perf-profile";
import { slgClientApm, type ClientApmSnapshot } from "../canvas/client-apm-telemetry";
import type { QolUpdatePayload } from "./QolSettingsPopover";

interface GameSettingsModalProps {
  readonly player: PlayerEntity | null;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly isPending: boolean;
  readonly isGuestPreview?: boolean;
  readonly onResetGuestData?: () => void;
  readonly onToggleTileLevels: () => void;
  readonly onToggleSupplyRange: () => void;
  readonly onUpdateQol?: (input: QolUpdatePayload) => void;
  readonly onClose: () => void;
}

const BGM_OPTIONS: ReadonlyArray<{ readonly mode: BgmTrackMode; readonly label: string; readonly desc: string }> = [
  { mode: "CALM", label: "주성 내정 평화", desc: "차분한 전략 오케스트라" },
  { mode: "PEACE", label: "중원 심포니", desc: "웅장한 대서사 테마" },
  { mode: "WAR", label: "전장 군악", desc: "공성전 · 출진 군악" },
  { mode: "LAST_STAND", label: "배수진 결전", desc: "긴장감 넘치는 방어 결전" },
  { mode: "OFF", label: "BGM 끄기", desc: "배경음악 정지" },
];

const UI_PREFS_KEY = "posmul_slg_ui_options_v1";

/** 정통 삼국지 SLG 통합 환경 설정 모달 (표준 창 규격 .slg-modal-shell) */
export function GameSettingsModal({
  player,
  showTileLevels,
  showSupplyRange,
  isPending,
  isGuestPreview = false,
  onResetGuestData,
  onToggleTileLevels,
  onToggleSupplyRange,
  onUpdateQol,
  onClose,
}: GameSettingsModalProps) {
  const [section, setSection] = useState<"AUDIO" | "DISPLAY" | "QOL">("AUDIO");
  const [bgmMode, setBgmMode] = useState<BgmTrackMode>(() => soundEngine.getBgmMode());
  const [autoSceneBgm, setAutoSceneBgm] = useState<boolean>(() => soundEngine.isAutoSceneBgmEnabled());
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [bgmVol, setBgmVol] = useState<number>(() => Math.round(soundEngine.getBgmVolume() * 100));
  const [sfxVol, setSfxVol] = useState<number>(() => Math.round(soundEngine.getSfxVolume() * 100));

  useEffect(() => {
    const sync = () => {
      setBgmMode(soundEngine.getBgmMode());
      setAutoSceneBgm(soundEngine.isAutoSceneBgmEnabled());
      setMuted(soundEngine.isMuted());
      setBgmVol(Math.round(soundEngine.getBgmVolume() * 100));
      setSfxVol(Math.round(soundEngine.getSfxVolume() * 100));
    };
    sync();
    return soundEngine.subscribe(sync);
  }, []);
  const [screenShake, setScreenShake] = useState(true);
  const [autoSkipWeakAnim, setAutoSkipWeakAnim] = useState(false);
  const [perfPref, setPerfPref] = useState<ClientPerfPreference>(() => loadPerfPreference());
  const [apmSnap, setApmSnap] = useState<ClientApmSnapshot>(() => slgClientApm.getSnapshot());

  useEffect(() => {
    if (section !== "DISPLAY") return;
    setApmSnap(slgClientApm.getSnapshot());
    const timer = window.setInterval(() => {
      setApmSnap(slgClientApm.getSnapshot());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [section]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(UI_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { screenShake?: boolean; autoSkipWeakAnim?: boolean };
        if (typeof parsed.screenShake === "boolean") setScreenShake(parsed.screenShake);
        if (typeof parsed.autoSkipWeakAnim === "boolean") setAutoSkipWeakAnim(parsed.autoSkipWeakAnim);
      }
    } catch {
      // 기본값 유지
    }
  }, []);

  const saveUiPref = (patch: { screenShake?: boolean; autoSkipWeakAnim?: boolean }) => {
    const next = { screenShake, autoSkipWeakAnim, ...patch };
    setScreenShake(next.screenShake);
    setAutoSkipWeakAnim(next.autoSkipWeakAnim);
    try {
      window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
    } catch {
      // 무시
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-2 backdrop-blur-md">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/50">
        {/* 상단 수묵 군사 서재 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/settings-warscroll-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 52%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/54 via-[#121926]/16 to-[#1B1510]/46" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Settings className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <h2 className="text-sm font-black tracking-wider text-[#FFF7E2] drop-shadow">
                게임 옵션 · 환경 설정
              </h2>
              <span className="rounded-[2px] border border-[#DFC186]/55 bg-[#241E14]/85 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#F0D395]">
                {muted ? "🔇 음소거" : `🔊 BGM ${bgmVol}%`}
              </span>
              <span className="rounded-[2px] border border-sky-400/50 bg-sky-950/80 px-2 py-0.5 font-mono text-[10.5px] font-bold text-sky-200">
                {showTileLevels ? "🗺️ 토지Lv ON" : "🗺️ 토지Lv OFF"}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 2단 레이아웃: 좌측 옵션 카테고리 + 우측 설정 내용 */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          <aside className="flex flex-row gap-1.5 border-b border-[#3A4757]/60 bg-[#131921] p-3 md:col-span-3 md:flex-col md:border-b-0 md:border-r">
            {(
              [
                { id: "AUDIO", label: "사운드 · BGM", icon: <Music className="h-4 w-4" /> },
                { id: "DISPLAY", label: "화면 · 월드맵", icon: <Map className="h-4 w-4" /> },
                { id: "QOL", label: "자동화 · 편의", icon: <ShieldCheck className="h-4 w-4" /> },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSection(tab.id);
                }}
                className={`flex flex-1 items-center gap-2 rounded-[2px] border px-3 py-2.5 text-left text-xs font-bold transition md:flex-none ${
                  section === tab.id
                    ? "tactics-btn-gold border-[#E8CFA0]"
                    : "border-[#3C4A5B]/60 bg-[#18202B] text-[#C8D1DC] hover:border-[#BDA06E]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}

          </aside>

          <div className="space-y-4 overflow-y-auto p-5 text-xs md:col-span-9">
            {section === "AUDIO" && (
              <>
                <div className="rounded border border-[#465567]/60 bg-[#151C24] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#F0D395]">전체 사운드 출력</p>
                      <p className="text-[11px] text-slate-400">BGM과 모든 전투·등용 효과음을 일괄 제어합니다</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMuted(soundEngine.toggleMute())}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black ${
                        muted ? "bg-red-900/70 text-red-200" : "bg-emerald-600 text-white"
                      }`}
                    >
                      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      {muted ? "음소거됨" : "사운드 ON"}
                    </button>
                  </div>

                  {/* BGM 볼륨 슬라이더 */}
                  <div className="mt-5 space-y-4">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-bold text-[#EFE7D6]">배경음악 (BGM) 볼륨</span>
                        <span className="font-mono font-bold text-amber-300">{bgmVol}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bgmVol}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setBgmVol(v);
                          soundEngine.setBgmVolume(v / 100);
                        }}
                        className="h-2 w-full cursor-pointer accent-[#DFC186]"
                      />
                    </div>

                    {/* SFX 볼륨 슬라이더 */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-bold text-[#EFE7D6]">효과음 (SFX · 등용 · 전투) 볼륨</span>
                        <span className="font-mono font-bold text-amber-300">{sfxVol}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={sfxVol}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setSfxVol(v);
                          soundEngine.setSfxVolume(v / 100);
                        }}
                        onMouseUp={() => soundEngine.playLevelupChime()}
                        className="h-2 w-full cursor-pointer accent-[#DFC186]"
                      />
                    </div>
                  </div>
                </div>

                {/* 동적 BGM 자동 크로스페이드 + 수동 트랙 선택 */}
                <div className="rounded border border-[#465567]/60 bg-[#151C24] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#F0D395]">오케스트라 BGM 트랙</h3>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        soundEngine.enableAutoSceneBgm();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-black transition ${
                        autoSceneBgm
                          ? "border-amber-300 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.28)]"
                          : "border-[#4B5C70] bg-[#1A222C] text-slate-300 hover:border-[#DFC186] hover:text-amber-200"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          autoSceneBgm ? "animate-pulse bg-emerald-400" : "bg-slate-500"
                        }`}
                      />
                      장면별 자동 크로스페이드 {autoSceneBgm ? "ON" : "켜기"}
                    </button>
                  </div>
                  <p className="mb-3 text-[11px] text-slate-400">
                    자동 모드에서는 내성(평온) · 월드맵(중원 서사) · 교전/공성(전장 군악) · Day 3(배수진)에 맞춰 850ms 크로스페이드로 자동 전환됩니다.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {BGM_OPTIONS.map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          soundEngine.setBgmMode(opt.mode);
                          setBgmMode(opt.mode);
                        }}
                        className={`rounded border p-3 text-left transition ${
                          bgmMode === opt.mode
                            ? "border-[#E8CFA0] bg-[#2C2418]"
                            : "border-[#3E4B5C] bg-[#1A222C] hover:border-[#BDA06E]"
                        }`}
                      >
                        <p className="font-bold text-[#FFF7E2]">{opt.label}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 서양 심포니 오케스트라 효과음 미리듣기 테스트 보드 */}
                <div className="rounded border border-[#465567]/60 bg-[#151C24] p-4">
                  <h3 className="mb-2 text-sm font-bold text-[#F0D395]">효과음 미리듣기</h3>
                  <p className="mb-3 text-[11px] text-slate-400">
                    등용·전투·내성 증축 시 재생되는 콘서트홀 금관·현악·팀파니 심포니 밸런스를 즉시 확인할 수 있습니다.
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => soundEngine.playGachaLegendReveal()}
                      className="rounded border border-amber-400/50 bg-amber-950/35 px-2.5 py-2 text-[11px] font-bold text-amber-200 transition hover:border-amber-300 hover:bg-amber-900/50"
                    >
                      🎺 심포니 전설 강림
                    </button>
                    <button
                      type="button"
                      onClick={() => soundEngine.playGachaBlazeImpact()}
                      className="rounded border border-orange-400/50 bg-orange-950/35 px-2.5 py-2 text-[11px] font-bold text-orange-200 transition hover:border-orange-300 hover:bg-orange-900/50"
                    >
                      🔥 대고·청동징 충격파
                    </button>
                    <button
                      type="button"
                      onClick={() => soundEngine.playBuildingGrandComplete()}
                      className="rounded border border-emerald-400/50 bg-emerald-950/35 px-2.5 py-2 text-[11px] font-bold text-emerald-200 transition hover:border-emerald-300 hover:bg-emerald-900/50"
                    >
                      🏰 내성 증축 호른
                    </button>
                    <button
                      type="button"
                      onClick={() => soundEngine.playSwordClash()}
                      className="rounded border border-sky-400/50 bg-sky-950/35 px-2.5 py-2 text-[11px] font-bold text-sky-200 transition hover:border-sky-300 hover:bg-sky-900/50"
                    >
                      ⚔️ 콘서트홀 검격
                    </button>
                  </div>
                </div>
              </>
            )}

            {section === "DISPLAY" && (
              <div className="space-y-3 rounded border border-[#465567]/60 bg-[#151C24] p-4">
                <h3 className="text-sm font-bold text-[#F0D395]">월드맵 · 시각 연출 설정</h3>
                <ToggleRow
                  label="자원지 토지 레벨 배지 표시"
                  desc="지도 위 각 자원지의 Lv.1~10 숫자를 표시합니다."
                  active={showTileLevels}
                  onToggle={() => {
                    soundEngine.playClick();
                    onToggleTileLevels();
                  }}
                />
                <ToggleRow
                  label="연지 · 출진 가능 보급 경계선 표시"
                  desc="아군·동맹 영토와 인접한 개척 가능 구역을 녹색 테두리로 표시합니다."
                  active={showSupplyRange}
                  onToggle={() => {
                    soundEngine.playClick();
                    onToggleSupplyRange();
                  }}
                />
                <ToggleRow
                  label="전투 · 명장 등용 화면 진동(Shake) 연출"
                  desc="5★ 강림 및 성벽 타격 시 타격감 진동 효과를 사용합니다."
                  active={screenShake}
                  onToggle={() => {
                    soundEngine.playClick();
                    saveUiPref({ screenShake: !screenShake });
                  }}
                />
                <ToggleRow
                  label="3★~4★ 등용 결과 빠른 확인 모드"
                  desc="일반 등용 결과 확인 시 연출 전환을 간결하게 유지합니다."
                  active={autoSkipWeakAnim}
                  onToggle={() => {
                    soundEngine.playClick();
                    saveUiPref({ autoSkipWeakAnim: !autoSkipWeakAnim });
                  }}
                />

                {/* AAA 클라이언트 그래픽 품질 & 크래시 자동 복구 APM */}
                <div className="mt-4 space-y-2.5 border-t border-[#34404F] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Cpu className="h-4 w-4 text-[#F0D395]" />
                      <span className="text-xs font-bold text-[#F0D395]">
                        그래픽 성능 · 자동 크래시 보호 (60fps / 안전 30fps)
                      </span>
                    </div>
                    <span className="rounded bg-[#0E141B] px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                      현재: {PERF_TIER_LABELS[apmSnap.tier]}
                      {apmSnap.currentFps !== null ? ` · ${apmSnap.currentFps} FPS` : ""}
                      {apmSnap.bootTotalMs !== null ? ` · 부팅 ${apmSnap.bootTotalMs}ms` : ""}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    자동 권장 모드에서는 보급형 기기·WebGL 비정상 종료 감지 시 안전 30fps·파티클 축소로 자동 전환됩니다.
                    {apmSnap.recoveredFromCrash ? " (직전 크래시 감지 → 안전 모드 자동 복구됨)" : ""}
                  </p>

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(
                      [
                        { id: "AUTO", label: "자동 권장", desc: "기기·FPS 자동" },
                        { id: "HIGH", label: "고화질 60fps", desc: "풀 연출·LUT 1x" },
                        { id: "BALANCED", label: "균형 60fps", desc: "중급 모바일" },
                        { id: "SAFE_LOW", label: "안전 30fps", desc: "저발열·보급형" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setPerfPref(opt.id);
                          savePerfPreference(opt.id);
                          setApmSnap(slgClientApm.getSnapshot());
                        }}
                        className={`rounded border px-2.5 py-2 text-left transition ${
                          perfPref === opt.id
                            ? "border-[#E8CFA0] bg-[#2C2418] text-[#FFF7E2]"
                            : "border-[#3E4B5C] bg-[#1A222C] text-[#C8D1DC] hover:border-[#BDA06E]"
                        }`}
                      >
                        <p className="text-[11px] font-bold">{opt.label}</p>
                        <p className="mt-0.5 text-[9.5px] text-slate-400">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {section === "QOL" && (
              <div className="space-y-3 rounded border border-[#465567]/60 bg-[#151C24] p-4">
                <h3 className="text-sm font-bold text-[#F0D395]">부대 자동화 · 내정 편의 (QoL)</h3>
                {player && onUpdateQol ? (
                  <>
                    <ToggleRow
                      label="자동 예비병 징병"
                      desc="식량이 여유 있을 때 예비병이 자동으로 보충됩니다."
                      active={Boolean(player.autoRecruit)}
                      disabled={isPending}
                      onToggle={() => onUpdateQol({ autoRecruit: !player.autoRecruit })}
                    />
                    <ToggleRow
                      label="부대 귀환 시 부상병 자동 치료"
                      desc="전투 후 본성으로 귀환하면 부상병을 자동으로 회복합니다."
                      active={Boolean(player.autoHeal)}
                      disabled={isPending}
                      onToggle={() => onUpdateQol({ autoHeal: !player.autoHeal })}
                    />
                    <ToggleRow
                      label="영토 상한 도달 시 최저레벨 자동 포기"
                      desc="고레벨 자원지 점령 시 가장 낮은 레벨 땅을 자동으로 비워 줍니다."
                      active={Boolean(player.autoAbandonLowest)}
                      disabled={isPending}
                      onToggle={() => onUpdateQol({ autoAbandonLowest: !player.autoAbandonLowest })}
                    />
                  </>
                ) : (
                  <p className="py-6 text-center text-slate-400">
                    군주를 생성하고 참전하면 자동화 편의 옵션을 설정할 수 있습니다.
                  </p>
                )}

                {isGuestPreview && onResetGuestData && (
                  <div className="mt-4 rounded border border-amber-400/45 bg-amber-950/35 p-3.5">
                    <p className="font-bold text-amber-200">
                      게스트 플레이 기록 관리 (이 기기 로컬 전용)
                    </p>
                    <p className="mt-1 text-[11px] text-amber-100/80">
                      게스트 플레이 중, 기록은 이 기기에만 저장되며 서버·로그인 계정에 영향을 주지 않습니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onResetGuestData();
                        onClose();
                      }}
                      className="mt-2.5 rounded border border-rose-400/60 bg-rose-950/75 px-3 py-1.5 text-[11px] font-black text-rose-100 hover:bg-rose-800/80"
                    >
                      ↺ 게스트 기록 초기화 (처음부터 다시 플레이)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  active,
  disabled,
  onToggle,
}: {
  readonly label: string;
  readonly desc: string;
  readonly active: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#2A3340] pb-3 last:border-b-0 last:pb-0">
      <div>
        <p className="font-bold text-[#EFE7D6]">{label}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">{desc}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={`shrink-0 rounded-full px-3.5 py-1 text-[11px] font-black transition disabled:opacity-50 ${
          active ? "bg-emerald-600 text-white" : "bg-slate-700 text-slate-300"
        }`}
      >
        {active ? "ON" : "OFF"}
      </button>
    </div>
  );
}
