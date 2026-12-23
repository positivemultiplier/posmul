"use client";

import Link from "next/link";
import {
  Castle,
  Clock,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type { BowlingStrikeScenario } from "@/domain/services/bowling-strike-scatter.service";
import type { AllowedSpeedMultiplier } from "@/domain/services/season-clock.service";
import {
  DEFEAT_BRAND_SKINS,
  KILL_STREAK_SKINS,
  type DefeatBrandSkinId,
  type KillStreakSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { soundEngine } from "../assets/sound-engine";

interface DevTestSuiteDrawerProps {
  readonly open: boolean;
  readonly speedMultiplier: number;
  readonly isPending: boolean;
  readonly selectedCoord: { readonly q: number; readonly r: number } | null;
  readonly killStreakSkin: KillStreakSkinId;
  readonly defeatBrandSkin: DefeatBrandSkinId;
  readonly activeStatusText: string | null;
  readonly onChangeSpeed: (speed: AllowedSpeedMultiplier) => void;
  readonly onTriggerAiTick: () => void;
  readonly onSpawnFrontlineGarrison: () => void;
  readonly onSpawnGarrisonAtSelected: (q: number, r: number) => void;
  readonly onChangeKillStreakSkin: (id: KillStreakSkinId) => void;
  readonly onChangeDefeatBrandSkin: (id: DefeatBrandSkinId) => void;
  readonly onLaunchBowling: (siteKind: BowlingStrikeScenario["siteKind"]) => void;
  readonly onLaunchCitySiege: () => void;
  readonly onLaunchStreakMoment?: (moment: "TRIPLE_IGNITE" | "MUSOU") => void;
  readonly onJumpSeasonPreviewDay?: (elapsedSec: number | null, openFinale?: boolean) => void;
  readonly onClearArena: () => void;
  readonly onClose: () => void;
}

const STREAK_SKIN_LIST = Object.values(KILL_STREAK_SKINS);
const BRAND_SKIN_LIST = Object.values(DEFEAT_BRAND_SKINS).filter((b) => b.id !== "NONE");

/**
 * 개발·테스트 기능 단일 통합 컨트롤 패널 (Dev Test Suite)
 * - 실제 게임 HUD(상단 바·우측 툴바·타일 인스펙터·설정 모달)에 혼란을 주지 않도록
 *   배속 / AI 진군 / 적 주둔 소환 / 공성·볼링 시연 / 스킨 테스트 / 가챠 랩을 모두 한 곳에 집결!
 */
export function DevTestSuiteDrawer({
  open,
  speedMultiplier,
  isPending,
  selectedCoord,
  killStreakSkin,
  defeatBrandSkin,
  activeStatusText,
  onChangeSpeed,
  onTriggerAiTick,
  onSpawnFrontlineGarrison,
  onSpawnGarrisonAtSelected,
  onChangeKillStreakSkin,
  onChangeDefeatBrandSkin,
  onLaunchBowling,
  onLaunchCitySiege,
  onLaunchStreakMoment,
  onJumpSeasonPreviewDay,
  onClearArena,
  onClose,
}: DevTestSuiteDrawerProps) {
  if (!open) return null;

  return (
    <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex items-start justify-end p-3 pt-16 sm:pt-14">
      <aside className="pointer-events-auto flex max-h-[calc(100vh-88px)] w-[332px] flex-col overflow-hidden rounded-[5px] border-2 border-slate-500/80 bg-[#0F141D]/96 text-xs text-slate-100 shadow-[0_18px_60px_rgba(0,0,0,0.92)] backdrop-blur-md">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-slate-700/80 bg-slate-900/95 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-300" />
            <div>
              <h2 className="text-[12px] font-black tracking-wide text-amber-200">
                DEV 통합 테스트실
              </h2>
              <p className="text-[9.5px] text-slate-400">
                실제 게임 UI와 분리된 개발·시연 전용 패널
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="테스트실 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-3.5">
          {activeStatusText && (
            <div className="rounded border border-amber-400/45 bg-amber-950/55 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-200">
              {activeStatusText}
            </div>
          )}

          {/* 섹션 1: 시즌 가상 시계 & AI 군단 시뮬레이터 */}
          <section className="space-y-2 rounded border border-slate-700/70 bg-slate-900/65 p-2.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-black text-emerald-300">
              <Clock className="h-3.5 w-3.5" />
              1. 시즌 배속 &amp; AI 전장 시뮬레이터
            </p>
            <div className="grid grid-cols-4 gap-1">
              {([1, 5, 10, 30] as const).map((spd) => {
                const active = Math.round(speedMultiplier) === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      onChangeSpeed(spd);
                    }}
                    className={`rounded-[3px] border py-1.5 font-mono text-[11px] font-black transition ${
                      active
                        ? spd >= 30
                          ? "border-amber-300 bg-amber-500 text-slate-950"
                          : "border-emerald-300 bg-emerald-500 text-slate-950"
                        : "border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {spd}x
                  </button>
                );
              })}
            </div>

            {onJumpSeasonPreviewDay && (
              <div className="space-y-1 border-t border-slate-700/60 pt-2">
                <p className="text-[9.5px] font-bold text-amber-300">
                  72시간 3일천하 시점 확인 (Day 1/2/3 · 종료)
                </p>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { label: "Day 1", sec: 2 * 3600, fin: false },
                      { label: "Day 2", sec: 30 * 3600, fin: false },
                      { label: "Day 3", sec: 58 * 3600, fin: false },
                      { label: "종료", sec: 72 * 3600, fin: true },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpSeasonPreviewDay(d.sec, d.fin);
                        onClose();
                      }}
                      className="rounded border border-amber-400/45 bg-amber-950/45 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/60"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onTriggerAiTick();
                }}
                className="flex items-center justify-center gap-1 rounded-[3px] border border-purple-400/55 bg-purple-950/75 px-2 py-1.5 text-[10.5px] font-bold text-purple-200 hover:bg-purple-900/80 disabled:opacity-45"
              >
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                AI 1턴 진군
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onSpawnFrontlineGarrison();
                  onClose();
                }}
                className="flex items-center justify-center gap-1 rounded-[3px] border border-rose-400/60 bg-rose-950/75 px-2 py-1.5 text-[10.5px] font-bold text-rose-200 hover:bg-rose-900/80 disabled:opacity-45"
              >
                <Shield className="h-3.5 w-3.5 text-orange-300" />
                전선 적 소환
              </button>
            </div>

            {selectedCoord && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playWarDrum();
                  onSpawnGarrisonAtSelected(selectedCoord.q, selectedCoord.r);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-orange-400/55 bg-orange-950/55 px-2 py-1.5 text-[10.5px] font-bold text-orange-200 hover:bg-orange-900/65"
              >
                <Target className="h-3.5 w-3.5" />
                선택 타일 ({selectedCoord.q}, {selectedCoord.r})에 적 5부대 소환
              </button>
            )}
          </section>

          {/* 섹션 2: 공성 · 도로 · 볼링 스트라이크 라이브 시연 */}
          <section className="space-y-2 rounded border border-slate-700/70 bg-slate-900/65 p-2.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-black text-amber-300">
              <Swords className="h-3.5 w-3.5 text-orange-400" />
              2. 공성 · 볼링 스트라이크 라이브 시연
            </p>
            <button
              type="button"
              onClick={() => {
                onLaunchCitySiege();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-orange-400/80 bg-gradient-to-r from-[#7C2D12] via-[#9A3412] to-[#7C2D12] px-2.5 py-2 text-[11px] font-black text-[#FEF9C3] shadow hover:brightness-110"
            >
              <Castle className="h-3.5 w-3.5" />
              낙양 공성전 + 수비병 NPC 성내 귀환
            </button>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  onLaunchBowling("ROAD_CONSTRUCTION");
                  onClose();
                }}
                className="rounded-[3px] border border-amber-500/60 bg-slate-950/90 px-1.5 py-1.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-950/60"
              >
                도로 공병
                <span className="block text-[8.5px] text-amber-400">×12연참</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLaunchBowling("SIEGE_CONVOY");
                  onClose();
                }}
                className="rounded-[3px] border border-orange-500/60 bg-slate-950/90 px-1.5 py-1.5 text-[10px] font-extrabold text-orange-200 hover:bg-orange-950/60"
              >
                충차 운송
                <span className="block text-[8.5px] text-orange-400">×14연참</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLaunchBowling("PIER_CHOKE");
                  onClose();
                }}
                className="rounded-[3px] border border-sky-400/70 bg-slate-950/90 px-1.5 py-1.5 text-[10px] font-extrabold text-sky-200 hover:bg-sky-950/60"
              >
                부두 병목
                <span className="block text-[8.5px] text-sky-300">×16+전선</span>
              </button>
            </div>

            {onLaunchStreakMoment && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onLaunchStreakMoment("TRIPLE_IGNITE");
                    onClose();
                  }}
                  className="rounded-[3px] border border-cyan-400/70 bg-cyan-950/60 px-2 py-1.5 text-[10px] font-black text-cyan-200 hover:bg-cyan-900/70"
                >
                  🔥 3연참 점화 순간
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLaunchStreakMoment("MUSOU");
                    onClose();
                  }}
                  className="rounded-[3px] border border-yellow-400/75 bg-amber-950/70 px-2 py-1.5 text-[10px] font-black text-yellow-200 hover:bg-amber-900/70"
                >
                  👑 천하무쌍 순간
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onClearArena();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-1 rounded-[3px] border border-slate-700 bg-slate-950/80 py-1.5 text-[10px] font-bold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <Trash2 className="h-3 w-3" />
              시연 오버레이 초기화
            </button>
          </section>

          {/* 섹션 3: 치장(Cosmetic) 스킨 & 가챠 실험실 */}
          <section className="space-y-2 rounded border border-slate-700/70 bg-slate-900/65 p-2.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-black text-sky-300">
              <Sparkles className="h-3.5 w-3.5" />
              3. 치장 스킨(P2W 0%) &amp; 연출 랩
            </p>
            <div>
              <p className="mb-1 text-[9.5px] font-bold text-slate-400">인-월드 연참 테마 스킨</p>
              <div className="flex flex-wrap gap-1">
                {STREAK_SKIN_LIST.map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => onChangeKillStreakSkin(sk.id)}
                    className={`rounded-[3px] border px-1.5 py-1 text-[9.5px] font-bold transition ${
                      killStreakSkin === sk.id
                        ? "border-[#FEF08A] bg-amber-900/75 text-[#FEF9C3]"
                        : "border-slate-700 bg-slate-950/85 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {sk.emblemText} {sk.label.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[9.5px] font-bold text-slate-400">산개 퇴각 &apos;패배 낙인&apos; 스킨</p>
              <div className="grid grid-cols-2 gap-1">
                {BRAND_SKIN_LIST.map((br) => (
                  <button
                    key={br.id}
                    type="button"
                    onClick={() => onChangeDefeatBrandSkin(br.id)}
                    className={`rounded-[3px] border px-1.5 py-1 text-[9.5px] font-bold transition ${
                      defeatBrandSkin === br.id
                        ? "border-rose-300 bg-rose-950/80 text-rose-100"
                        : "border-slate-700 bg-slate-950/85 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {br.icon} {br.tagText}
                  </button>
                ))}
              </div>
            </div>

            <Link
              href="/gacha-lab"
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-purple-400/50 bg-purple-950/70 px-2.5 py-1.5 text-[10.5px] font-bold text-purple-100 hover:bg-purple-900/80"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-300" />
              5단계 가챠 · 사운드 연출 랩 (/gacha-lab)
            </Link>

            <Link
              href="/battle-lab"
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-[3px] border border-amber-400/55 bg-amber-950/70 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-100 hover:bg-amber-900/80"
            >
              <Swords className="h-3.5 w-3.5 text-amber-300" />
              v3 전투 생태계 실험실 (/battle-lab)
            </Link>
          </section>
        </div>
      </aside>
    </div>
  );
}
