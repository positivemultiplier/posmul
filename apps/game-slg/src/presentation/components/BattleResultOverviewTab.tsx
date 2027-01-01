"use client";

import { Droplet, HeartHandshake, Shield, Sparkles, Swords } from "lucide-react";
import type {
  BattleOutcome,
  BattleTelemetry,
  BattleUnitTelemetry,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { buildBattleReportThreeSecVerdict } from "@/domain/services/battle-report-verdict";
import { resolveBattleCasualtySummary } from "@/domain/services/morale-and-wounded";
import { computeBattleUnitContributions } from "@/domain/services/squad-readiness-audit";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";

interface BattleResultOverviewTabProps {
  readonly outcome: BattleOutcome;
  readonly telemetry: BattleTelemetry;
  readonly generals: ReadonlyArray<GeneralEntity>;
  readonly siegeDamage?: number;
  readonly cityBountyTitle?: string | null;
}

const FACTION_META: Record<
  GeneralEntity["faction"],
  { readonly char: string; readonly cls: string }
> = {
  WEI: { char: "위", cls: "bg-[#243D66] text-sky-200 border-sky-400/50" },
  SHU: { char: "촉", cls: "bg-[#1F4A36] text-emerald-200 border-emerald-400/50" },
  WU: { char: "오", cls: "bg-[#5D2424] text-rose-200 border-rose-400/50" },
  QUN: { char: "군", cls: "bg-[#4A3357] text-purple-200 border-purple-400/50" },
};

function FormationDots({ code }: { readonly code: string }) {
  const layout =
    code === "FISH_SCALE"
      ? [
          [false, true, false],
          [true, false, true],
        ]
      : code === "CRANE_WING"
        ? [
            [true, false, true],
            [false, true, false],
          ]
        : [
            [false, true, false],
            [true, true, true],
          ];
  return (
    <span className="inline-flex flex-col gap-0.5 align-middle">
      {layout.map((row, ri) => (
        <span key={ri} className="flex gap-0.5">
          {row.map((on, ci) => (
            <span
              key={ci}
              className={`h-1.5 w-1.5 rounded-full ${on ? "bg-[#F0D395]" : "bg-[#475669]/50"}`}
            />
          ))}
        </span>
      ))}
    </span>
  );
}

function dedupeLevelPrefix(name: string): string {
  return name.replace(/^(Lv\.\d+)\s+\1\b/, "$1");
}

function HeroWarCard({
  unit,
  portraitUrl,
  isMvp = false,
}: {
  readonly unit: BattleUnitTelemetry;
  readonly portraitUrl: string | null;
  readonly isMvp?: boolean;
}) {
  const displayName = dedupeLevelPrefix(unit.name);
  const fMeta = FACTION_META[unit.faction] ?? FACTION_META.QUN;
  const hpPct =
    unit.initialTroops > 0
      ? Math.max(0, Math.min(100, Math.round((unit.remainingTroops / unit.initialTroops) * 100)))
      : 0;
  const isAtk = unit.side === "ATTACKER";
  const gradeLabel = unit.rarity >= 5 ? "Ex" : unit.rarity === 4 ? "S" : "A";
  const slots = [unit.tactics[0] ?? null, unit.tactics[1] ?? null, unit.tactics[2] ?? null];
  const topSlotImpact = Math.max(0, ...slots.map((t) => (t ? t.damage + t.healed : 0)));

  return (
    <div className="flex flex-col">
      {/* 2:3 정통 무장 카드 */}
      <div
        className={`relative aspect-[3/4] overflow-hidden rounded-[2px] border bg-[#141A22] shadow-md ${
          unit.isEliminated
            ? "border-[#4A3B3D]"
            : isMvp
              ? "border-[#FACC15] shadow-[0_0_14px_rgba(250,204,21,0.45)]"
              : isAtk
                ? "border-[#DFC186]/80"
                : "border-[#9C4C47]/80"
        }`}
      >
        {portraitUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={portraitUrl}
            alt={unit.name}
            className={`h-full w-full object-cover object-[50%_14%] transition ${
              unit.isEliminated ? "brightness-50 grayscale" : ""
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#232D3A] to-[#121820] px-2 text-center text-[#DFC186]">
            <Shield className="h-7 w-7 opacity-65" />
          </div>
        )}

        {/* 상단 그라데이션 & 세력/등급/MVP 배지 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent p-1.5">
          <div className="flex flex-col items-center gap-0.5">
            <span
              className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-black leading-tight ${fMeta.cls}`}
            >
              {fMeta.char}
            </span>
            <span className="rounded-[2px] bg-black/70 px-1 py-0.2 text-[8px] font-bold text-[#D7E2EE]">
              {TROOP_LABELS[unit.troopType].slice(0, 1)}
            </span>
          </div>
          <div className="flex flex-col items-end gap-0.5 pr-0.5">
            <span className="font-serif text-[11px] font-black italic leading-none text-[#F3DCA8] drop-shadow">
              {gradeLabel}
            </span>
            {isMvp && (
              <span className="whitespace-nowrap rounded-[2px] border border-amber-300/90 bg-amber-950/92 px-1 py-px text-[8px] font-black leading-none text-[#FEF08A] shadow">
                MVP
              </span>
            )}
          </div>
        </div>

        {/* 궤멸 오버레이 도장 */}
        {unit.isEliminated && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-y border-rose-400/50 bg-black/75 py-1 text-center text-xs font-black tracking-[0.25em] text-rose-200">
            궤멸
          </div>
        )}

        {/* 하단 레벨·이름 그라데이션 */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-1.5 pb-1.5 pt-4 text-center">
          <p
            title={displayName}
            className="line-clamp-2 break-keep text-[10.5px] font-bold leading-tight text-[#FFF3D1]"
          >
            <span className="mr-1 font-mono text-[9.5px] text-[#DFC186]">{unit.level}</span>
            {displayName}
          </p>
        </div>
      </div>

      {/* 개별 무장 병력 바 (4,741 / 7,556) */}
      <div className="mt-1">
        <div className="relative h-3.5 w-full overflow-hidden rounded-[1px] border border-[#435263] bg-[#0F141B]">
          <div
            className={`h-full transition-all ${
              isAtk
                ? "bg-gradient-to-r from-[#2E7EB8] to-[#56B4E9]"
                : "bg-gradient-to-r from-[#A83832] to-[#E25A4F]"
            }`}
            style={{ width: `${hpPct}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center font-mono text-[9.5px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            {unit.remainingTroops.toLocaleString()}/{unit.initialTroops.toLocaleString()}
          </span>
        </div>
      </div>

      {/* 전법 3슬롯별 실적 표 (핵심 전법 좌측 골드 강조) */}
      <div className="mt-1.5 divide-y divide-[#2B3645]/80 rounded-[2px] border border-[#3B4A5B]/75 bg-[#121821]/95">
        {slots.map((tac, idx) => {
          const isTopSlot = Boolean(tac && topSlotImpact > 0 && tac.damage + tac.healed === topSlotImpact);
          return (
            <div
              key={`${unit.unitKey}-tac-${idx}`}
              className={`flex flex-col gap-0.5 px-1.5 py-1 text-[9.5px] ${
                isTopSlot ? "border-l-2 border-l-[#FACC15] bg-[#1E1A12]/65" : ""
              }`}
            >
              <p
                title={tac ? tac.name : undefined}
                className={`truncate font-semibold leading-tight ${
                  isTopSlot ? "text-[#FEF08A]" : "text-[#E5EDF5]"
                }`}
              >
                {tac ? tac.name : "—"}
              </p>
              {tac ? (
                <div className="flex items-center justify-between gap-1 font-mono text-[9px] leading-tight">
                  <span className="text-[#AEB9C6]">×{tac.casts}</span>
                  <span className="flex items-center gap-1">
                    {tac.damage > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-bold text-rose-300">
                        <Swords className="h-2.5 w-2.5" />
                        {tac.damage.toLocaleString()}
                      </span>
                    )}
                    {tac.healed > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-bold text-emerald-300">
                        <Droplet className="h-2.5 w-2.5" />
                        {tac.healed.toLocaleString()}
                      </span>
                    )}
                    {tac.damage === 0 && tac.healed === 0 && (
                      <span className="text-[#6F8093]">⚔0</span>
                    )}
                  </span>
                </div>
              ) : (
                <span className="font-mono text-[9px] text-[#536478]">-</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 정통 AAA 삼국지 SLG [전황] 탭 1 — [전투 결과]
 * - 상단 진형/공급/병력 바 + 대형 [승리/무승부/패배] 캘리그래피
 * - 3vs3 풀카드(개별 병력 바 · 궤멸 도장 · 전법 3슬롯별 시전/처치/치유 실적) + 중앙 무훈 보상
 */
export function BattleResultOverviewTab({
  outcome,
  telemetry,
  generals,
  siegeDamage = 0,
  cityBountyTitle = null,
}: BattleResultOverviewTabProps) {
  const portraitByCode = new Map<string, string>();
  const portraitByName = new Map<string, string>();
  for (const g of generals) {
    const url = resolveGeneralPortraitUrl(g);
    if (url) {
      portraitByCode.set(g.code.toUpperCase(), url);
      portraitByName.set(g.name.trim(), url);
    }
  }

  const atkUnits = telemetry.units.filter((u) => u.side === "ATTACKER");
  const defUnits = telemetry.units.filter((u) => u.side === "DEFENDER");

  const atkCasualty = resolveBattleCasualtySummary(telemetry.attacker.losses);
  const verdict = buildBattleReportThreeSecVerdict({ outcome, telemetry, siegeDamage });
  const atkContributions = computeBattleUnitContributions(atkUnits);
  const atkPct =
    telemetry.attacker.initialTroops > 0
      ? Math.round((telemetry.attacker.remainingTroops / telemetry.attacker.initialTroops) * 100)
      : 0;
  const defPct =
    telemetry.defender.initialTroops > 0
      ? Math.round((telemetry.defender.remainingTroops / telemetry.defender.initialTroops) * 100)
      : 0;

  const outcomeTitle = outcome === "VICTORY" ? "승리" : outcome === "DRAW" ? "무승부" : "패배";
  const outcomeColor =
    outcome === "VICTORY"
      ? "from-[#FFF6D6] via-[#F0D395] to-[#B8893D]"
      : outcome === "DRAW"
        ? "from-[#E2E8F0] via-[#CBD5E1] to-[#94A3B8]"
        : "from-[#FCA5A5] via-[#EF4444] to-[#991B1B]";

  return (
    <div className="space-y-3">
      {/* 상단 아군 vs 적군 전황 헤더 바 */}
      <div className="grid grid-cols-1 items-center gap-2 rounded-[2px] border border-[#BDA06E]/55 bg-gradient-to-r from-[#1A293B] via-[#1C212A] to-[#341B20] px-3 py-2.5 md:grid-cols-11">
        {/* 좌측 아군 요약 */}
        <div className="space-y-1 md:col-span-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-black text-cyan-300">{telemetry.attacker.name}</span>
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#EFE7D6]">
              <FormationDots code={telemetry.attacker.formationCode} />
              {telemetry.attacker.formationName}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-[1px] bg-black/60">
            <div
              className="h-full bg-gradient-to-r from-[#2D7FB8] to-[#5CC8FF]"
              style={{ width: `${atkPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10.5px]">
            <span className="shrink-0 whitespace-nowrap font-bold text-[#FFF7E2]">
              {telemetry.attacker.remainingTroops.toLocaleString()}/
              {telemetry.attacker.initialTroops.toLocaleString()}
            </span>
            <span className="whitespace-nowrap text-sky-200">
              손실 {atkCasualty.totalLosses.toLocaleString()}명 (부상 +{atkCasualty.woundedRecovered.toLocaleString()}명)
            </span>
            <span className="shrink-0 whitespace-nowrap font-sans text-[10px] font-bold text-emerald-300">
              {telemetry.attacker.morale >= 80 ? "공급 충분" : `사기 ${telemetry.attacker.morale}`}
            </span>
          </div>
        </div>

        {/* 중앙 대형 승패 타이틀 */}
        <div className="flex flex-col items-center justify-center py-0.5 md:col-span-3">
          <span
            className={`bg-gradient-to-b bg-clip-text font-serif text-3xl font-black tracking-[0.18em] text-transparent drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${outcomeColor}`}
          >
            {outcomeTitle}
          </span>
          <span className="font-mono text-[10px] font-semibold text-[#C4D0DC]">
            총 {telemetry.totalRounds}회합 교전
          </span>
        </div>

        {/* 우측 적군 요약 */}
        <div className="space-y-1 md:col-span-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#EFE7D6]">
              {telemetry.defender.formationName}
              <FormationDots code={telemetry.defender.formationCode} />
            </span>
            <span className="truncate font-black text-rose-300">{dedupeLevelPrefix(telemetry.defender.name)}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-[1px] bg-black/60">
            <div
              className="ml-auto h-full bg-gradient-to-l from-[#A83832] to-[#F06558]"
              style={{ width: `${defPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10.5px]">
            <span className="shrink-0 whitespace-nowrap font-sans text-[10px] font-bold text-emerald-300">
              {telemetry.defender.morale >= 80 ? "공급 충분" : `사기 ${telemetry.defender.morale}`}
            </span>
            <span className="whitespace-nowrap text-rose-200">적 손실 {telemetry.defender.losses.toLocaleString()}명</span>
            <span className="shrink-0 whitespace-nowrap font-bold text-[#FFF7E2]">
              {telemetry.defender.remainingTroops.toLocaleString()}/
              {telemetry.defender.initialTroops.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* 3초 전략 진단 스트립: 병종 상성 · 전과 교환비 · 즉각 처방 */} 
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#3B4A5D]/80 bg-[#121923]/95 px-3 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-[2px] border px-2 py-0.5 font-bold ${
              verdict.counterRelation === "ADVANTAGE"
                ? "border-emerald-400/55 bg-emerald-950/60 text-emerald-200"
                : verdict.counterRelation === "DISADVANTAGE" ||
                    verdict.counterRelation === "SIEGE_MISMATCH"
                  ? "border-rose-400/55 bg-rose-950/60 text-rose-200"
                  : "border-slate-500/50 bg-slate-800/60 text-slate-200"
            }`}
          >
            {verdict.counterBadgeText}
          </span>
          <span
            className={`rounded-[2px] border px-2 py-0.5 font-mono font-bold ${
              verdict.exchangeGrade === "PERFECT" || verdict.exchangeGrade === "DOMINANT"
                ? "border-[#E5C277]/65 bg-[#332712] text-[#FDE68A]"
                : verdict.exchangeGrade === "FAVORABLE"
                  ? "border-sky-400/50 bg-sky-950/55 text-sky-200"
                  : "border-rose-400/50 bg-rose-950/55 text-rose-200"
            }`}
          >
            {verdict.exchangeBadgeText}
          </span>
        </div>
        {verdict.actionHint && (
          <span className="text-[10.5px] font-medium text-amber-200/95">
            💡 {verdict.actionHint}
          </span>
        )}
      </div>

      {/* 아군 장수별 3초 기여도 비교 바 (딜+힐 비중 % · 캐리/저활약 즉시 식별) */}
      {atkContributions.length > 0 && (
        <div className="grid grid-cols-1 gap-1.5 rounded-[2px] border border-[#2F3D4E]/80 bg-[#10161F]/95 px-2.5 py-1.5 sm:grid-cols-3">
          {atkContributions.map((c) => (
            <div key={c.unitKey} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="flex items-center gap-1 truncate font-bold text-[#EFE7D6]">
                  <span className="truncate">{dedupeLevelPrefix(c.name)}</span>
                  {c.isCarry && (
                    <span className="shrink-0 rounded bg-amber-900/80 px-1 py-px text-[8.5px] font-black text-[#FDE68A]">
                      캐리
                    </span>
                  )}
                  {c.isUnderperforming && (
                    <span className="shrink-0 rounded bg-rose-950/90 px-1 py-px text-[8.5px] font-black text-rose-300">
                      저활약
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-[#C8D4E0]">
                  {c.sharePct}% ({c.totalImpact.toLocaleString()})
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-[#1D2633]">
                <div
                  className={`h-full ${
                    c.isCarry
                      ? "bg-[#F0D395]"
                      : c.isUnderperforming
                        ? "bg-rose-500/80"
                        : "bg-sky-400/85"
                  }`}
                  style={{ width: `${Math.max(c.sharePct, c.totalImpact > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {outcome === "DEFEAT" && (
        <div className="rounded-[2px] border border-rose-500/55 bg-rose-950/35 px-3 py-2 text-[10.5px] text-rose-100">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-black text-rose-200">
              ⚠️ 적군이 너무 강합니다! · 향상 방법
            </span>
            <span className="font-mono text-[9.5px] text-amber-200">
              전법 초기화 동전 100% 반환 · PvP 중상 시 휴군 3스택(스택당 +1분)
            </span>
          </div>
          <p className="mt-1 leading-relaxed text-slate-200">
            권장 레벨까지 내성 개간·소탕으로 육성하거나, 약점 병종·전열 탱커 진형으로 재편성해 보세요. 열세 동맹(패업 150 미만)은 시작주 교전 시 <strong className="text-amber-200">[배구일전]</strong>으로 손실 병력 50% 군량이 반환됩니다.
          </p>
        </div>
      )}

      {/* 메인 3vs3 카드 + 중앙 전투 결과 보상 컬럼 */}
      {(() => {
        const mvpPool = outcome === "DEFEAT" && defUnits.length > 0 ? defUnits : atkUnits;
        let mvpUnitKey: string | null = null;
        let maxImpact = 0;
        for (const u of mvpPool) {
          const impact = u.tactics.reduce((acc, t) => acc + t.damage + t.healed, 0);
          if (impact > maxImpact) {
            maxImpact = impact;
            mvpUnitKey = u.unitKey;
          }
        }
        return (
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-11">
            {/* 좌측 아군 3장수 */}
            <div className="grid grid-cols-3 gap-2 lg:col-span-4">
              {atkUnits.map((u) => (
                <HeroWarCard
                  key={u.unitKey}
                  unit={u}
                  isMvp={u.unitKey === mvpUnitKey}
                  portraitUrl={
                    (u.portraitUrl?.trim() || null) ??
                    portraitByCode.get(u.code.toUpperCase()) ??
                    portraitByName.get(u.name.trim()) ??
                    null
                  }
                />
              ))}
            </div>

        {/* 중앙 전투 결과 / 무훈 / 발동 시너지 컬럼 */}
        <div className="flex flex-col justify-between gap-2 rounded-[2px] border border-[#435263]/70 bg-[#151C25]/95 p-2.5 lg:col-span-3">
          <div>
            <div className="border-b border-[#BDA06E]/35 pb-1.5 text-center text-xs font-black text-[#F0D395]">
              전투 결과
            </div>
            <div className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-[2px] bg-[#1E2733] px-2 py-1">
                <span className="text-[#B6C4D4]">[무훈]</span>
                <span className="font-mono font-black text-[#FFF3D1]">
                  +{telemetry.meritEarned.toLocaleString()}
                </span>
              </div>
              {siegeDamage > 0 && (
                <div className="flex items-center justify-between rounded-[2px] border border-emerald-400/45 bg-emerald-950/50 px-2 py-1 text-emerald-200">
                  <span className="flex items-center gap-1 text-[10px]">
                    <HeartHandshake className="h-3 w-3" />
                    기부 공성
                  </span>
                  <span className="font-mono font-black">-{siegeDamage.toLocaleString()}</span>
                </div>
              )}
              {cityBountyTitle && (
                <p className="rounded-[2px] border border-emerald-400/35 bg-emerald-950/30 px-2 py-1 text-[10px] leading-snug text-emerald-200">
                  {cityBountyTitle}
                </p>
              )}
            </div>
          </div>

          {/* 발동 시너지 요약 */}
          <div className="space-y-1 border-t border-[#344253] pt-2">
            <p className="flex items-center gap-1 text-[10px] font-bold text-[#DFC186]">
              <Sparkles className="h-3 w-3" />
              아군 발동 시너지
            </p>
            {telemetry.attacker.synergyNames.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {telemetry.attacker.synergyNames.map((syn) => (
                  <span
                    key={syn}
                    className="rounded-[2px] border border-[#BDA06E]/50 bg-[#272014] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#F0D395]"
                  >
                    {syn}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-[#7E90A3]">
                <Shield className="mr-1 inline h-3 w-3" />
                {atkUnits.length >= 3
                  ? "기본 3인 편성 (역사 인연·태그 공명 조합 시 추가 버프)"
                  : "단독 편성 (3인 조합 시 시너지 발동)"}
              </p>
            )}
          </div>
        </div>

        {/* 우측 적군 3장수 */}
        <div className="grid grid-cols-3 gap-2 lg:col-span-4">
          {defUnits.map((u) => (
            <HeroWarCard
              key={u.unitKey}
              unit={u}
              isMvp={u.unitKey === mvpUnitKey}
              portraitUrl={
                (u.portraitUrl?.trim() || null) ??
                portraitByCode.get(u.code.toUpperCase()) ??
                portraitByName.get(u.name.trim()) ??
                null
              }
            />
          ))}
        </div>
      </div>
        );
      })()}
    </div>
  );
}
