"use client";

import { AlertTriangle, Award, BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  evaluateGeneralTacticBuild,
  getGeneralBuildProfile,
} from "@/domain/services/general-build-guide";
import { getSeasonHookBadgesForTacticName } from "@/domain/services/cheonha-season-tactic-hooks";
import {
  getKeyTacticForGeneral,
  getTacticByName,
  TACTIC_CATEGORY_META,
  TACTIC_SCALING_META,
  TACTICS_CATALOG,
} from "@/domain/services/tactics-catalog";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface GeneralTacticSlotsCardProps {
  readonly current: PlayerGeneralEntity;
  readonly tactic1: string;
  readonly tactic2: string;
  readonly onChangeTactic1: (val: string) => void;
  readonly onChangeTactic2: (val: string) => void;
  readonly onSaveTacticsNow?: (nextTactic1: string | null, nextTactic2: string | null) => void;
  readonly isPending?: boolean;
  readonly availableTacticPoints?: number;
  readonly onOpenTacticsCodex?: () => void;
}

const TROOP_KEYS: ReadonlyArray<TroopType> = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

const SKILL_TYPE_KR: Record<string, string> = {
  ACTIVE: "액티브",
  COMMAND: "지휘",
  PASSIVE: "패시브",
};

/**
 * 무장 상세 설명 + [1 고유 전법 + 2 보조 전법 슬롯] 조합 보드
 * - 무장 역사/역할/병종적성 해설
 * - 고유 스킬 1개(고정) + 어울리는 보조 전법 2슬롯(각 상세 설명·유형·계열 표시)
 * - 실시간 정답 조합 궁합(S+ / A / B / 계열 불일치 경고) + 원클릭 정석 자동 세팅
 */
export function GeneralTacticSlotsCard({
  current,
  tactic1,
  tactic2,
  onChangeTactic1,
  onChangeTactic2,
  onSaveTacticsNow,
  isPending = false,
  availableTacticPoints,
  onOpenTacticsCodex,
}: GeneralTacticSlotsCardProps) {
  const g = current.general;
  const profile = getGeneralBuildProfile(g);
  const keyTactic = getKeyTacticForGeneral(g.code);
  const hasKeyTacticEquipped = Boolean(
    keyTactic && (tactic1 === keyTactic.name || tactic2 === keyTactic.name)
  );
  const buildEval = evaluateGeneralTacticBuild(g, tactic1, tactic2);
  const scaleMeta = TACTIC_SCALING_META[profile.primaryScaling];
  const spec1 = getTacticByName(tactic1);
  const spec2 = getTacticByName(tactic2);
  const savedT1 = current.equippedTactic1 ?? "";
  const savedT2 = current.equippedTactic2 ?? "";
  const hasUnsavedTacticChange = tactic1 !== savedT1 || tactic2 !== savedT2;
  const pendingTpCost =
    (tactic1 && tactic1 !== savedT1 ? 120 : 0) + (tactic2 && tactic2 !== savedT2 ? 120 : 0);
  const isTpShort =
    availableTacticPoints !== undefined && pendingTpCost > availableTacticPoints;

  // 무장 주 계열에 어울리는 전법을 최상단 정렬해 선택 편의 극대화
  const sortedTactics = [...TACTICS_CATALOG].sort((a, b) => {
    const aBest = profile.bestTactics.includes(a.name) ? 3 : a.scaling === profile.primaryScaling ? 2 : a.scaling === "SUPPORT" ? 1 : 0;
    const bBest = profile.bestTactics.includes(b.name) ? 3 : b.scaling === profile.primaryScaling ? 2 : b.scaling === "SUPPORT" ? 1 : 0;
    return bBest - aBest;
  });

  const evalTone =
    buildEval.grade === "S+"
      ? "border-[#F0D395] bg-[#302715] text-[#FFF3C4]"
      : buildEval.grade === "A"
        ? "border-emerald-400/60 bg-emerald-950/45 text-emerald-200"
        : buildEval.grade === "WARN"
          ? "border-red-400/70 bg-red-950/55 text-red-200"
          : "border-[#4A5B6E] bg-[#18202A] text-[#C8D4E0]";

  return (
    <div className="space-y-2.5">
      {/* 1. 무장 상세 소개 + 주 계열 + 병종 적성 */}
      <div className="rounded-[2px] border border-[#BDA06E]/45 bg-[#151C24] p-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-[#FFF7E2]">{g.name}</span>
            <span className="text-[11px] font-semibold text-[#F0D395]">{profile.roleTitle}</span>
            <span className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${scaleMeta.badgeCls}`}>
              주 계열: {scaleMeta.label}
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono text-[10px]">
            {TROOP_KEYS.map((tk) => (
              <span
                key={tk}
                className={`rounded px-1 py-0.5 ${
                  g.aptitudes[tk] === "S"
                    ? "bg-[#352A17] font-bold text-[#F0D395]"
                    : "bg-[#1D2631] text-[#AEB9C6]"
                }`}
              >
                {TROOP_LABELS[tk].slice(0, 1)}{g.aptitudes[tk]}
              </span>
            ))}
          </div>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#C4D0DC]">{profile.loreDesc}</p>
      </div>

      {/* 2. 슬롯 1 [고유 스킬 · 고정] + 슬롯 2·3 [보조 전법 2개] */}
      <div className="space-y-2 rounded-[2px] border border-[#4A5B6E]/65 bg-[#151C24] p-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-[#DFC186]">전법 3슬롯 (고유 1 + 보조 2 · 교체 시 전법점 120)</span>
          <div className="flex items-center gap-1.5">
            {onOpenTacticsCodex && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenTacticsCodex();
                }}
                className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1C2530] px-2 py-0.5 text-[10px] font-bold text-[#EFE7D6] hover:border-[#DFC186]"
              >
                <BookOpen className="h-3 w-3 text-[#DFC186]" />
                전법 창고 보기
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                const next1 = keyTactic ? keyTactic.name : profile.bestTactics[0];
                const next2 = keyTactic
                  ? (profile.bestTactics.find((t) => t !== keyTactic.name) ?? profile.bestTactics[1])
                  : profile.bestTactics[1];
                onChangeTactic1(next1);
                onChangeTactic2(next2);
                onSaveTacticsNow?.(next1 || null, next2 || null);
              }}
              className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-[10px] font-bold disabled:opacity-45"
            >
              <Sparkles className="h-3 w-3" />
              {keyTactic ? "키전법+콤보 즉시 장착" : "정답 추천 즉시 장착"}
            </button>
          </div>
        </div>

        {/* 전용 키전법 동시해금 공명(+18%) 안내 스트립 */}
        {keyTactic && (
          <div
            className={`flex flex-wrap items-center justify-between gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[10.5px] ${
              hasKeyTacticEquipped
                ? "border-orange-400/75 bg-orange-950/55 text-orange-100"
                : "border-amber-400/45 bg-[#231F16] text-amber-200/90"
            }`}
          >
            <span>
              <strong>★ 전용 키전법 [{keyTactic.name}]</strong>{" "}
              {hasKeyTacticEquipped
                ? "공명 활성! 전투 중 고유전법·키전법 위력 +18% & 극폭발 콤보 해방!"
                : "장착 시 고유전법과 공명해 +18% 폭발 보너스가 열립니다."}
            </span>
            {!hasKeyTacticEquipped && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  onChangeTactic1(keyTactic.name);
                  onSaveTacticsNow?.(keyTactic.name, tactic2 || null);
                }}
                className="rounded border border-amber-300/70 bg-amber-900/60 px-2 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-amber-800/70 disabled:opacity-45"
              >
                슬롯2 즉시 장착
              </button>
            )}
          </div>
        )}

        {/* 슬롯 1: 고유 전법 (고정) */}
        <div className="rounded-[2px] border border-[#DFC186]/50 bg-[#211E17] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#FFF7E2]">
              <span className="rounded bg-[#DFC186] px-1.5 py-0.5 text-[9px] font-black text-[#1B160D]">고유</span>
              {g.skillName}
            </span>
            <span className="font-mono text-[10px] text-[#F0D395]">
              {SKILL_TYPE_KR[g.skillType] ?? g.skillType} · 발동 {Math.round(g.skillRate * 100)}% · 계수 {Math.round(g.skillPower * 100)}%
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#D8D0C0]">{g.skillDesc}</p>
        </div>

        {/* 슬롯 2 & 슬롯 3: 보조 전법 2종 선택 + 실시간 설명 */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          {(
            [
              { label: "보조 전법 1", value: tactic1, spec: spec1, onChange: onChangeTactic1 },
              { label: "보조 전법 2", value: tactic2, spec: spec2, onChange: onChangeTactic2 },
            ] as const
          ).map((slot) => (
            <div key={slot.label} className="min-w-0 space-y-1.5 rounded-[2px] border border-[#3E4C5C] bg-[#1A222C] p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="shrink-0 text-[10px] font-bold text-[#DFC186]">{slot.label}</span>
                {slot.spec && (
                  <div className="flex items-center gap-1">
                    <span className={`rounded-[2px] border px-1 text-[9px] font-bold ${TACTIC_CATEGORY_META[slot.spec.category].badgeCls}`}>
                      {slot.spec.category}
                    </span>
                    <span className={`rounded-[2px] border px-1 text-[9px] font-bold ${TACTIC_SCALING_META[slot.spec.scaling].badgeCls}`}>
                      {TACTIC_SCALING_META[slot.spec.scaling].label}
                    </span>
                  </div>
                )}
              </div>
              <select
                value={slot.value}
                onChange={(e) => slot.onChange(e.target.value)}
                className="w-full min-w-0 truncate rounded-[2px] border border-[#536478] bg-[#121820] px-2 py-1.5 text-[11.5px] text-[#FFF7E2]"
              >
                <option value="">-- 미장착 --</option>
                {sortedTactics.map((t) => {
                  const isBest = profile.bestTactics.includes(t.name);
                  return (
                    <option key={t.id} value={t.name}>
                      {isBest ? "★ " : ""}[{t.category}] {t.name} ({t.triggerRate}%)
                    </option>
                  );
                })}
              </select>
              {slot.spec && getSeasonHookBadgesForTacticName(slot.spec.name).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {getSeasonHookBadgesForTacticName(slot.spec.name).map((badge) => (
                    <span
                      key={badge}
                      className="rounded-[2px] border border-amber-400/55 bg-amber-950/60 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
                    >
                      ⚡ 시즌 훅: {badge}
                    </span>
                  ))}
                </div>
              )}
              <p className="min-h-[30px] text-[10px] leading-snug text-[#AEB9C6]">
                {slot.spec
                  ? `${slot.spec.description}`
                  : `추천: ${profile.bestTactics[0]} / ${profile.bestTactics[1]} (${scaleMeta.label})`}
              </p>
            </div>
          ))}
        </div>

        {/* 전법 변경 시 스크롤 없이 즉시 장착 적용 버튼 */}
        {onSaveTacticsNow && hasUnsavedTacticChange && (
          <button
            type="button"
            disabled={isPending || isTpShort}
            onClick={() => {
              soundEngine.playClick();
              onSaveTacticsNow(tactic1 || null, tactic2 || null);
            }}
            className="tactics-btn-gold flex w-full items-center justify-center gap-1.5 rounded-[2px] py-1.5 text-xs font-black disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isTpShort
              ? `전법점 부족 (필요 ${pendingTpCost} / 보유 ${availableTacticPoints ?? 0})`
              : `선택한 전법 즉시 장착 적용${pendingTpCost > 0 ? ` (전법점 -${pendingTpCost})` : ""}`}
          </button>
        )}

        {/* 실시간 정답 조합 궁합 평가 배너 */}
        <div className={`flex items-start gap-2 rounded-[2px] border px-2.5 py-2 text-[11px] ${evalTone}`}>
          {buildEval.grade === "S+" ? (
            <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#F0D395]" />
          ) : buildEval.grade === "WARN" ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          )}
          <div className="min-w-0">
            <p className="font-bold">
              조합 판정: {buildEval.label}
              <span className="ml-2 font-normal text-[10px] opacity-85">
                (정석: {profile.bestTactics[0]} + {profile.bestTactics[1]})
              </span>
            </p>
            <p className="mt-0.5 text-[10px] opacity-90">{buildEval.reason}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
