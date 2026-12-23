"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Play, Shield, Sparkles, Swords } from "lucide-react";
import type {
  ReplayFloatingPopup,
  ReplayFrameV3,
  ReplayUnitSnapshot,
} from "@/domain/services/combat-v2-engine";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "@/presentation/assets/portrait-resolver";

interface ReplayBattleStageProps {
  readonly frame: ReplayFrameV3;
}

const BUFF_LEGEND = [
  { name: "불굴", desc: "행동제어(기절·침묵 등) 면역" },
  { name: "철벽", desc: "피격 시 1스택 소모 피해 -80%" },
  { name: "필중", desc: "적 회피 무시" },
  { name: "보강", desc: "최대 병력 비례 보호막" },
  { name: "피해분담", desc: "주장 피격 피해 대신 흡수" },
  { name: "은신", desc: "단일 타겟 지정 불가" },
  { name: "치명", desc: "회심 발동률 및 치명 피해 상승" },
  { name: "연타", desc: "일반 공격 추가 1회 발동" },
] as const;

const DEBUFF_LEGEND = [
  { name: "기절", desc: "턴 행동 불가" },
  { name: "무장해제", desc: "평타·추격·연타 봉쇄" },
  { name: "침묵", desc: "액티브 전법 시전 봉쇄" },
  { name: "혼란", desc: "화력 불안정·타겟 오인" },
  { name: "치유봉쇄", desc: "회복·부상병 회수 -70%" },
  { name: "취약", desc: "받는 모든 피해 증가" },
  { name: "화기", desc: "질풍/균열 중첩 시 원소폭발" },
  { name: "화상", desc: "매 턴 종료 시 화염 지속 피해" },
  { name: "질풍", desc: "화기 중첩 시 화풍폭발 유발" },
  { name: "수침", desc: "전격 중첩 시 감전연쇄" },
  { name: "균열", desc: "화기/맹독 중첩 시 용해·부패" },
] as const;

/** 병종별 방진 소대 실루엣 SVG (잔여 병력 비율에 따라 생존 병사 수 동적 표시) */
function TroopFormationSvg({
  troopType,
  hpRatio,
  side,
}: {
  readonly troopType: TroopType;
  readonly hpRatio: number;
  readonly side: "ATTACKER" | "DEFENDER";
}) {
  const aliveCount = hpRatio <= 0 ? 0 : Math.max(1, Math.min(6, Math.ceil(hpRatio * 6)));
  const fill = side === "ATTACKER" ? "#38bdf8" : "#fb7185";
  const stroke = side === "ATTACKER" ? "#bae6fd" : "#fecdd3";
  const positions = [
    [14, 12], [32, 12], [50, 12],
    [14, 30], [32, 30], [50, 30],
  ] as const;

  return (
    <svg viewBox="0 0 64 42" className="h-9 w-14 shrink-0 opacity-90" aria-label={TROOP_LABELS[troopType]}>
      {positions.map(([x, y], idx) => {
        const alive = idx < aliveCount;
        const opacity = alive ? 1 : 0.16;
        if (troopType === "CAVALRY") {
          return (
            <g key={idx} opacity={opacity}>
              <ellipse cx={x} cy={y + 3} rx="6" ry="3.5" fill={fill} />
              <circle cx={x + (side === "ATTACKER" ? 3 : -3)} cy={y - 3} r="2.8" fill={stroke} />
              <line x1={x} y1={y - 1} x2={x + (side === "ATTACKER" ? 8 : -8)} y2={y - 7} stroke={stroke} strokeWidth="1.5" />
            </g>
          );
        }
        if (troopType === "SHIELD") {
          return (
            <g key={idx} opacity={opacity}>
              <rect x={x - 5} y={y - 5} width="10" height="11" rx="2" fill={fill} stroke={stroke} strokeWidth="1.4" />
            </g>
          );
        }
        if (troopType === "ARCHER") {
          return (
            <g key={idx} opacity={opacity}>
              <circle cx={x} cy={y - 3} r="2.8" fill={fill} />
              <path
                d={side === "ATTACKER" ? `M ${x + 2} ${y - 6} Q ${x + 8} ${y} ${x + 2} ${y + 6}` : `M ${x - 2} ${y - 6} Q ${x - 8} ${y} ${x - 2} ${y + 6}`}
                fill="none"
                stroke={stroke}
                strokeWidth="1.6"
              />
            </g>
          );
        }
        return (
          <g key={idx} opacity={opacity}>
            <circle cx={x} cy={y - 3} r="2.8" fill={fill} />
            <line x1={x - 4} y1={y + 6} x2={x + 6} y2={y - 7} stroke={stroke} strokeWidth="1.7" />
          </g>
        );
      })}
    </svg>
  );
}

function PopupBadge({ popup }: { readonly popup: ReplayFloatingPopup }) {
  const cls =
    popup.kind === "CRIT"
      ? "border-amber-300 bg-amber-500/95 text-stone-950 text-sm font-black shadow-[0_0_18px_rgba(251,191,36,0.85)]"
      : popup.kind === "DAMAGE"
        ? "border-rose-400 bg-rose-950/95 text-rose-200 text-xs font-black"
        : popup.kind === "HEAL"
          ? "border-emerald-400 bg-emerald-950/95 text-emerald-200 text-xs font-black"
          : popup.kind === "STAT_UP"
            ? "border-sky-400 bg-sky-950/95 text-sky-200 text-[10.5px] font-bold"
            : "border-orange-400 bg-orange-950/95 text-orange-200 text-[10.5px] font-bold";

  return (
    <span className={`animate-bounce whitespace-nowrap rounded-full border px-2.5 py-0.5 shadow-lg ${cls}`}>
      {popup.text}
    </span>
  );
}

/**
 * 천하결전식 중앙 3vs3 전술 전장 스테이지 + 좌측 행동 순서 레일 + 우측 접이식 범례
 */
export function ReplayBattleStage({ frame }: ReplayBattleStageProps) {
  const [legendOpen, setLegendOpen] = useState(false);

  const atkUnits = frame.units.filter((u) => u.side === "ATTACKER");
  const defUnits = frame.units.filter((u) => u.side === "DEFENDER");

  const renderUnitCard = (unit: ReplayUnitSnapshot) => {
    const url = resolveGeneralPortraitUrl({ code: unit.generalCode, portraitUrl: null });
    const hpRatio = unit.isDefeated || unit.troops <= 0 ? 0 : unit.troops / Math.max(1, unit.maxTroops);
    const hpPct = hpRatio <= 0 ? 0 : Math.min(100, Math.round(hpRatio * 100));
    const isActor = frame.actorSide === unit.side && frame.actorSlotIndex === unit.slotIndex;
    const isTarget =
      (frame.targetSide === unit.side && frame.targetSlotIndex === unit.slotIndex) ||
      (frame.attackStyle === "EXPLOSION_AOE" && frame.actorSide !== unit.side && !unit.isDefeated);
    const isCharging = isActor && frame.attackStyle === "MELEE_CHARGE";
    const chargeShift = isCharging
      ? unit.side === "ATTACKER"
        ? "translate-x-10 scale-105"
        : "-translate-x-10 scale-105"
      : "";
    const unitPopups = frame.popups.filter(
      (p) => p.targetSide === unit.side && p.targetSlotIndex === unit.slotIndex
    );

    const slotOffset =
      unit.slotIndex === 0
        ? unit.side === "ATTACKER"
          ? "translate-x-4"
          : "-translate-x-4"
        : "";

    return (
      <div
        key={`${unit.side}-${unit.slotIndex}`}
        className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-all duration-300 ${slotOffset} ${chargeShift} ${
          isActor
            ? "z-20 border-amber-300 bg-amber-950/50 shadow-[0_0_24px_rgba(251,191,36,0.4)]"
            : isTarget
              ? "z-10 border-rose-400 bg-rose-950/45 shadow-[0_0_20px_rgba(251,113,133,0.4)]"
              : unit.side === "ATTACKER"
                ? "border-sky-400/35 bg-slate-950/75"
                : "border-rose-400/35 bg-stone-950/75"
        } ${unit.isDefeated ? "opacity-45 grayscale" : ""}`}
      >
        {/* 머리 위 플로팅 팝업 */}
        {unitPopups.length > 0 && (
          <div className="pointer-events-none absolute -top-7 left-1/2 z-30 flex -translate-x-1/2 flex-wrap justify-center gap-1">
            {unitPopups.map((p) => (
              <PopupBadge key={p.id} popup={p} />
            ))}
          </div>
        )}

        {unit.side === "DEFENDER" && (
          <TroopFormationSvg troopType={unit.troopType} hpRatio={hpRatio} side="DEFENDER" />
        )}

        {/* 원형 초상화 */}
        <div
          className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 bg-slate-900 ${
            isActor
              ? "border-amber-300 ring-2 ring-amber-400/70"
              : unit.side === "ATTACKER"
                ? "border-sky-400"
                : "border-rose-400"
          }`}
        >
          {url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={url} alt={unit.generalName} className="h-full w-full object-cover object-top" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-sm font-black text-amber-200">
              {unit.generalName.slice(0, 1)}
            </span>
          )}
          {unit.isDefeated && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/70 text-[10px] font-black text-rose-300">
              격파
            </span>
          )}
        </div>

        {/* 이름 · HP바 · 실시간 버프/디버프 상태 칩 */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-1 text-xs">
            <span className="truncate font-black text-white">
              {unit.slotIndex === 0 ? "★ " : ""}
              {unit.generalName}
            </span>
            <span className="font-mono text-[10.5px] font-bold text-amber-200">
              {unit.troops.toLocaleString()}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${hpPct === 0 ? "duration-75" : "duration-200"} ${
                unit.side === "ATTACKER" ? "bg-sky-400" : "bg-rose-400"
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          {(unit.buffs.length > 0 || unit.debuffs.length > 0) && (
            <div className="flex flex-wrap gap-1">
              {unit.buffs.map((b) => (
                <span
                  key={b}
                  className="rounded border border-sky-400/60 bg-sky-950/80 px-1 py-px text-[9px] font-bold text-sky-200"
                >
                  {b}
                </span>
              ))}
              {unit.debuffs.map((d) => (
                <span
                  key={d}
                  className="rounded border border-rose-400/60 bg-rose-950/80 px-1 py-px text-[9px] font-bold text-rose-200"
                >
                  {d}
                </span>
              ))}
            </div>
          )}
        </div>

        {unit.side === "ATTACKER" && (
          <TroopFormationSvg troopType={unit.troopType} hpRatio={hpRatio} side="ATTACKER" />
        )}
      </div>
    );
  };

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      {/* 좌측 행동 순서 레일 */}
      <aside className="hidden w-20 shrink-0 flex-col items-center justify-between border-r border-[#BDA06E]/30 bg-[#0B1018]/95 py-2.5 sm:flex">
        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-black text-amber-300">
          시작
        </span>
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 overflow-y-auto py-2">
          {(frame.orderSnapshot.length > 0 ? frame.orderSnapshot : frame.units.map((u) => ({
            side: u.side, generalName: u.generalName, speed: 0, decayed: false,
          }))).map((ord, idx) => {
            const matched = frame.units.find(
              (u) => u.side === ord.side && u.generalName === ord.generalName
            );
            const isActive =
              frame.actorSide !== "SYSTEM" &&
              frame.actorName !== null &&
              frame.actorSide === ord.side &&
              frame.actorName === ord.generalName;
            const url = matched
              ? resolveGeneralPortraitUrl({ code: matched.generalCode, portraitUrl: null })
              : null;

            return (
              <div key={`${ord.side}-${ord.generalName}-${idx}`} className="relative flex flex-col items-center">
                <div
                  className={`relative h-9 w-9 overflow-hidden rounded-full border-2 bg-slate-900 transition ${
                    isActive
                      ? "scale-110 border-amber-300 ring-2 ring-amber-400/80"
                      : ord.side === "ATTACKER"
                        ? "border-sky-500/70"
                        : "border-rose-500/70"
                  } ${matched?.isDefeated ? "opacity-35 grayscale" : ""}`}
                >
                  {url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={url} alt={ord.generalName} className="h-full w-full object-cover object-top" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[11px] font-black text-amber-200">
                      {ord.generalName.slice(0, 1)}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-amber-400 p-0.5 text-stone-950">
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                </div>
                <span className="mt-0.5 max-w-[64px] truncate text-[9px] font-bold text-slate-300">
                  {ord.generalName}
                </span>
              </div>
            );
          })}
        </div>
        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-black text-slate-400">
          종료
        </span>
      </aside>

      {/* 중앙 3 vs 3 2.5D 전술 전장 스테이지 (흙·초원 전장 배경) */}
      <div
        className="relative flex min-w-0 flex-1 flex-col justify-center overflow-y-auto px-4 py-5 sm:px-8"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at center, rgba(113,94,58,0.42) 0%, rgba(44,58,36,0.52) 48%, rgba(12,18,24,0.96) 100%)",
        }}
      >
        {/* 전술 지형 그리드 선 */}
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(232,197,110,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(232,197,110,0.35) 1px, transparent 1px)",
            backgroundSize: "52px 52px",
          }}
        />

        {/* 중앙 시그니처 폭발 · 무쌍 저지 배너 */}
        {frame.bannerText && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2">
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-amber-300 bg-gradient-to-r from-amber-950/95 via-orange-900/95 to-amber-950/95 px-5 py-1.5 text-sm font-black tracking-wide text-amber-100 shadow-[0_0_30px_rgba(251,146,60,0.75)]">
              <Sparkles className="h-4 w-4 text-amber-300" />
              {frame.bannerText}
            </div>
          </div>
        )}

        {/* 원거리 투사체 · 광역 폭발 중앙 광선 이펙트 */}
        {(frame.attackStyle === "RANGED_VOLLEY" || frame.attackStyle === "EXPLOSION_AOE") && (
          <div className="pointer-events-none absolute inset-x-16 top-1/2 z-20 flex -translate-y-1/2 items-center justify-center">
            <div
              className={`h-1.5 w-full rounded-full animate-pulse ${
                frame.attackStyle === "EXPLOSION_AOE"
                  ? "bg-gradient-to-r from-amber-400 via-orange-500 to-red-500 shadow-[0_0_24px_rgba(249,115,22,0.9)]"
                  : frame.actorSide === "ATTACKER"
                    ? "bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400"
                    : "bg-gradient-to-l from-rose-400 via-amber-300 to-sky-400"
              }`}
            />
          </div>
        )}

        {/* 좌(아군 3부대) vs 우(적군 3부대) 2.5D 대진 */}
        <div className="relative z-10 mx-auto grid w-full max-w-4xl grid-cols-1 items-center gap-6 md:grid-cols-[1fr_72px_1fr]">
          <div className="space-y-3.5">{atkUnits.map(renderUnitCard)}</div>

          <div className="hidden flex-col items-center justify-center gap-1 md:flex">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/50 bg-black/60 text-amber-300 shadow-lg">
              <Swords className="h-6 w-6" />
            </div>
            <span className="text-[10px] font-black tracking-widest text-amber-200/80">3 VS 3</span>
          </div>

          <div className="space-y-3.5">{defUnits.map(renderUnitCard)}</div>
        </div>
      </div>

      {/* 우측 접이식 버프/디버프 범례 (< / > 토글) */}
      <aside className="relative z-20 flex shrink-0">
        <button
          type="button"
          onClick={() => setLegendOpen((v) => !v)}
          title={legendOpen ? "상태 범례 접기" : "버프·디버프 범례 열기"}
          className="flex h-full w-7 items-center justify-center border-l border-[#BDA06E]/35 bg-[#101722]/95 text-amber-200 hover:bg-slate-800"
        >
          {legendOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        {legendOpen && (
          <div className="w-56 overflow-y-auto border-l border-white/10 bg-[#0B1018]/98 p-3 text-[11px]">
            <h4 className="mb-1.5 inline-flex items-center gap-1 font-black text-sky-300">
              <Shield className="h-3.5 w-3.5" /> 버프 (아군 강화)
            </h4>
            <ul className="mb-3 space-y-1">
              {BUFF_LEGEND.map((b) => (
                <li key={b.name} className="flex items-start gap-1.5">
                  <span className="shrink-0 rounded border border-sky-400/60 bg-sky-950/80 px-1.5 py-px text-[9.5px] font-black text-sky-200">
                    {b.name}
                  </span>
                  <span className="text-[10px] text-slate-300">{b.desc}</span>
                </li>
              ))}
            </ul>

            <h4 className="mb-1.5 font-black text-rose-300">디버프 · 비제어 표식</h4>
            <ul className="space-y-1">
              {DEBUFF_LEGEND.map((d) => (
                <li key={d.name} className="flex items-start gap-1.5">
                  <span className="shrink-0 rounded border border-rose-400/60 bg-rose-950/80 px-1.5 py-px text-[9.5px] font-black text-rose-200">
                    {d.name}
                  </span>
                  <span className="text-[10px] text-slate-300">{d.desc}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
