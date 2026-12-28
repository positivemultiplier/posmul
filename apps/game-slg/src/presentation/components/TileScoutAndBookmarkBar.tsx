"use client";

import { evaluateAutoRoadStaminaPlan } from "@/domain/services/auto-road-stamina-policy";

import { ArrowRight, Bookmark, Eye, RefreshCw, Shield, Target } from "lucide-react";
import type {
  BookmarkKind,
  HexTileEntity,
  MapBookmark,
  ScoutReportEntry,
} from "@/domain/entities/game-models";
import type { MainCastleEligibility } from "@/domain/services/map-footprint-policy";
import type { ScoutDifficultyBadge } from "@/domain/services/scheduled-siege-policy";
import { isScoutReportValid } from "@/domain/services/slg-depth-systems";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

const TROOP_ICON_SRC: Readonly<Record<TroopType, string>> = {
  CAVALRY: "/assets/ui/units/unit-cavalry.svg",
  SHIELD: "/assets/ui/units/unit-shield.svg",
  ARCHER: "/assets/ui/units/unit-archer.svg",
  SPEAR: "/assets/ui/units/unit-spear.svg",
  SIEGE: "/assets/ui/units/unit-siege.svg",
};

const DIFFICULTY_BADGE_STYLE: Readonly<Record<ScoutDifficultyBadge["tier"], string>> = {
  FOG: "border-amber-400/75 bg-amber-950/75 text-amber-200",
  EASY: "border-emerald-400/75 bg-emerald-950/75 text-emerald-200",
  FAVORABLE: "border-sky-400/75 bg-sky-950/75 text-sky-200",
  EVEN: "border-amber-400/75 bg-amber-950/70 text-amber-200",
  HARD: "border-rose-400/80 bg-rose-950/80 text-rose-200",
};

interface TileScoutCardProps {
  readonly tile: HexTileEntity;
  readonly scoutEntry: ScoutReportEntry | null | undefined;
  readonly isFoggedHighRisk?: boolean;
  readonly difficultyBadge?: ScoutDifficultyBadge | null;
  readonly activeSquadTroop?: TroopType | null;
  readonly troopCounterMultiplier?: number | null;
  readonly canQuickSwitchTroop?: boolean;
  readonly onQuickSwitchTroop?: (troop: TroopType) => void;
  readonly isPending: boolean;
  readonly onScoutTile: (q: number, r: number) => void;
}

/** 적/중립 타일 정찰 파견 및 수비군 난이도·병종 상성 배지 보고 카드 */
export function TileScoutCard({
  tile,
  scoutEntry,
  isFoggedHighRisk = false,
  difficultyBadge = null,
  activeSquadTroop = null,
  troopCounterMultiplier = null,
  canQuickSwitchTroop = false,
  onQuickSwitchTroop,
  isPending,
  onScoutTile,
}: TileScoutCardProps) {
  const valid = isScoutReportValid(scoutEntry);
  const isCounterMatched = Boolean(
    valid && scoutEntry && activeSquadTroop && activeSquadTroop === scoutEntry.counterTroop
  );
  const isDisadvantaged = Boolean(
    valid && typeof troopCounterMultiplier === "number" && troopCounterMultiplier < 0.99
  );

  return (
    <div
      className={`mt-2 rounded-[2px] border p-2.5 text-xs ${
        isFoggedHighRisk && !valid
          ? "border-amber-400/75 bg-amber-950/40"
          : "border-sky-400/45 bg-[#131C26]/95"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 font-bold text-sky-200">
            <Eye className={`h-3.5 w-3.5 ${isFoggedHighRisk && !valid ? "text-amber-300" : "text-sky-300"}`} />
            {valid ? "정찰 완료" : isFoggedHighRisk ? "미정찰" : "정찰 전"}
          </span>
          {difficultyBadge && (
            <span
              className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black leading-none ${DIFFICULTY_BADGE_STYLE[difficultyBadge.tier]}`}
            >
              {difficultyBadge.label} · {difficultyBadge.shortHint}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            soundEngine.playClick();
            onScoutTile(tile.q, tile.r);
          }}
          className={`shrink-0 rounded-[2px] border px-2.5 py-0.5 text-[10px] font-black disabled:opacity-45 ${
            isFoggedHighRisk && !valid
              ? "border-amber-300 bg-amber-500/90 text-ink-950 hover:bg-amber-400"
              : "border-sky-400/60 bg-sky-950/70 text-sky-200 hover:bg-sky-900/70"
          }`}
        >
          {valid ? "재정찰 (🌾50)" : "🦅 정찰 (🌾50)"}
        </button>
      </div>

      {valid && scoutEntry ? (
        <div className="mt-2 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400/50 bg-rose-950/45 px-1.5 py-0.5 font-bold text-rose-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={TROOP_ICON_SRC[scoutEntry.troopType]}
                alt={TROOP_LABELS[scoutEntry.troopType]}
                className="h-3.5 w-3.5"
              />
              수비 {scoutEntry.defenderName} · {TROOP_LABELS[scoutEntry.troopType]}
            </span>
            <ArrowRight className="h-3 w-3 text-[#9EB0C4]" />
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/65 bg-emerald-950/60 px-1.5 py-0.5 font-black text-emerald-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={TROOP_ICON_SRC[scoutEntry.counterTroop]}
                alt={TROOP_LABELS[scoutEntry.counterTroop]}
                className="h-3.5 w-3.5"
              />
              추천 {TROOP_LABELS[scoutEntry.counterTroop]} (+34%)
            </span>
          </div>

          {activeSquadTroop && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
              {isCounterMatched ? (
                <span className="rounded border border-emerald-400/70 bg-emerald-950/70 px-1.5 py-0.5 font-black text-emerald-200">
                  🔥 현재 부대 상성 압도 ({TROOP_LABELS[activeSquadTroop]})
                </span>
              ) : isDisadvantaged ? (
                <span className="rounded border border-rose-400/75 bg-rose-950/70 px-1.5 py-0.5 font-black text-rose-200">
                  ⚠️ 현재 역상성 ({TROOP_LABELS[activeSquadTroop]})
                </span>
              ) : (
                <span className="rounded border border-slate-600/70 bg-slate-900/75 px-1.5 py-0.5 font-bold text-slate-300">
                  ⚖️ 현재 {TROOP_LABELS[activeSquadTroop]}
                </span>
              )}

              {!isCounterMatched && canQuickSwitchTroop && onQuickSwitchTroop && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    onQuickSwitchTroop(scoutEntry.counterTroop);
                  }}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-300/80 bg-emerald-700/80 px-2 py-0.5 text-[10px] font-black text-white hover:bg-emerald-600 disabled:opacity-45"
                >
                  <RefreshCw className="h-3 w-3" />
                  {TROOP_LABELS[scoutEntry.counterTroop]} 전환
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="mt-1 text-[10px] text-[#B8C7D6]">
          {isFoggedHighRisk
            ? "정찰 시 수비 병종 공개 · 카운터 출진 +34%"
            : "정찰 후 추천 병종 출진 시 기습 +14%"}
        </p>
      )}
    </div>
  );
}

interface TileBookmarkButtonProps {
  readonly q: number;
  readonly r: number;
  readonly defaultLabel: string;
  readonly defaultKind: BookmarkKind;
  readonly bookmarks: ReadonlyArray<MapBookmark>;
  readonly isPending: boolean;
  readonly onToggleBookmark: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
}

/** 타일 헤더 원클릭 전략 좌표 북마크 토글 버튼 */
export function TileBookmarkButton({
  q,
  r,
  defaultLabel,
  defaultKind,
  bookmarks,
  isPending,
  onToggleBookmark,
}: TileBookmarkButtonProps) {
  const isSaved = bookmarks.some((b) => b.q === q && b.r === r);
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        soundEngine.playClick();
        onToggleBookmark(bookmarks, { q, r, label: defaultLabel, kind: defaultKind });
      }}
      title={isSaved ? "좌표 북마크 해제" : "전략 좌표 북마크 저장"}
      className={`rounded p-1 transition ${
        isSaved
          ? "bg-[#3A301D] text-[#F0D395]"
          : "text-[#9EB0C4] hover:bg-[#2B3746] hover:text-[#F0D395]"
      }`}
    >
      <Bookmark className={`h-4 w-4 ${isSaved ? "fill-[#F0D395]" : ""}`} />
    </button>
  );
}

interface FieldStructuresBarProps {
  readonly tile: HexTileEntity;
  readonly isPending: boolean;
  readonly castleEligibility?: MainCastleEligibility | null;
  readonly onBuildStructure: (action: "BUILD_WATCHTOWER" | "BUILD_BARRICADE") => void;
  readonly onRelocateCapital?: (q: number, r: number) => void;
}

/** 야전 전략 축성물 2종(화살탑 · 거마책) 건설 + 본성 7타일 천도 바 */
export function FieldStructuresBar({
  tile,
  isPending,
  castleEligibility = null,
  onBuildStructure,
  onRelocateCapital,
}: FieldStructuresBarProps) {
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={isPending || tile.buildingType === "WATCHTOWER"}
          onClick={() => onBuildStructure("BUILD_WATCHTOWER")}
          className="flex items-center justify-center gap-1.5 rounded-[2px] border border-amber-400/50 bg-amber-950/40 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/45 disabled:opacity-40"
        >
          <Target className="h-3.5 w-3.5" />
          <span>{tile.buildingType === "WATCHTOWER" ? "화살탑 완공" : "화살탑 (인접+12%)"}</span>
        </button>

        <button
          type="button"
          disabled={isPending || tile.buildingType === "BARRICADE"}
          onClick={() => onBuildStructure("BUILD_BARRICADE")}
          className="flex items-center justify-center gap-1.5 rounded-[2px] border border-indigo-400/50 bg-indigo-950/45 px-2 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-900/45 disabled:opacity-40"
        >
          <Shield className="h-3.5 w-3.5" />
          <span>{tile.buildingType === "BARRICADE" ? "거마책 완공" : "거마책 (방어+35%)"}</span>
        </button>
      </div>

      {onRelocateCapital && (
        <div className="space-y-1">
          <button
            type="button"
            disabled={isPending || Boolean(castleEligibility && !castleEligibility.canEstablish)}
            onClick={() => onRelocateCapital(tile.q, tile.r)}
            title={castleEligibility?.reason ?? "중심 포함 인접 7타일을 모두 점령해야 주성 건설·천도 가능"}
            className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-[#DFC186]/50 bg-[#2A2317] px-3 py-1.5 text-[11px] font-bold text-[#F0D395] hover:bg-[#3A301F] disabled:opacity-45"
          >
            {castleEligibility
              ? castleEligibility.canEstablish
                ? "★ 주성 7타일 천도(遷都) 실행 · 식/목/석 1,500 · 금 300"
                : `주성 천도 불가 (${castleEligibility.ownedCount}/${castleEligibility.requiredCount}타일 점령 필요)`
              : "이 좌표로 주성 천도(遷都 · 7타일 필수)"}
          </button>
          {castleEligibility && !castleEligibility.canEstablish && (
            <p className="text-[10px] text-amber-300/80">{castleEligibility.reason}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** 원거리 자동 도로 개척 안내(총 체력 완주 진단 포함) + 영지 만석 저레벨 자동 교체 예고 배너 */
export function TileRoadAndReplaceNotice({
  roadStepCount,
  autoReplaceVictim,
  currentStamina = null,
}: {
  readonly roadStepCount: number;
  readonly autoReplaceVictim: HexTileEntity | null;
  readonly currentStamina?: number | null;
}) {
  if (roadStepCount <= 0 && !autoReplaceVictim) return null;
  const staminaPlan =
    roadStepCount > 0 && currentStamina !== null
      ? evaluateAutoRoadStaminaPlan({ roadStepCount, currentStamina })
      : null;
  return (
    <div className="space-y-1 text-[11px]">
      {roadStepCount > 0 && (
        <div className="space-y-1 rounded-[2px] border border-amber-400/55 bg-amber-950/45 px-2.5 py-1.5 font-semibold text-amber-200">
          <div>
            자동 도로 개척 경로: 중간 {roadStepCount}칸에 도로를 자동으로 채우며 즉시 출진합니다! (식량 {roadStepCount * 30})
          </div>
          {staminaPlan && (
            <div
              className={`rounded-[2px] border px-2 py-0.5 text-[10.5px] ${
                staminaPlan.canCompleteFullChain
                  ? "border-emerald-400/45 bg-emerald-950/45 text-emerald-200"
                  : "border-rose-400/60 bg-rose-950/55 text-rose-200"
              }`}
            >
              {staminaPlan.summaryText}
            </div>
          )}
        </div>
      )}
      {autoReplaceVictim && (
        <div className="rounded-[2px] border border-sky-400/50 bg-sky-950/45 px-2.5 py-1.5 text-sky-200">
          영지 만석 · 점령 성공 시 가장 낮은 <strong>Lv.{autoReplaceVictim.resourceLevel} ({autoReplaceVictim.q},{autoReplaceVictim.r})</strong> 토지가 자동 교체됩니다.
        </div>
      )}
    </div>
  );
}
