"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Shield, Swords } from "lucide-react";
import type {
  BattleTelemetry,
  BattleUnitTelemetry,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { computeUnitCombatContribution } from "@/domain/services/cheongyeol-endgame-polish";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";

interface BattleStatisticsMatrixTabProps {
  readonly telemetry: BattleTelemetry;
  readonly generals: ReadonlyArray<GeneralEntity>;
}

function SectionBlock({
  title,
  defaultOpen = true,
  children,
}: {
  readonly title: string;
  readonly defaultOpen?: boolean;
  readonly children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-[2px] border border-[#3B4A5B]/80 bg-[#141A22]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between bg-[#25303D]/90 px-3 py-1.5 text-xs font-bold text-[#EFE7D6] hover:bg-[#2D3A49]"
      >
        <span className="mx-auto">{title}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-[#DFC186]" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-[#9EB0C4]" />
        )}
      </button>
      {open && <div className="divide-y divide-[#25303E]/80">{children}</div>}
    </div>
  );
}

/**
 * 정통 AAA 삼국지 SLG [전황] 탭 2 — [통계]
 * - 상단 6인 초상화 + 장착 보물 3슬롯 고정 헤더
 * - 전체보기 / 병력 통계 / 전법 정보(고유·보유1·보유2) / 각 턴 전법 시전 통계 / 가한·받은 이상 상태 통계
 */
export function BattleStatisticsMatrixTab({
  telemetry,
  generals,
}: BattleStatisticsMatrixTabProps) {
  const portraitByCode = new Map<string, string>();
  const portraitByName = new Map<string, string>();
  for (const g of generals) {
    const url = resolveGeneralPortraitUrl(g);
    if (url) {
      portraitByCode.set(g.code, url);
      portraitByName.set(g.name, url);
    }
  }

  const atkUnits = telemetry.units.filter((u) => u.side === "ATTACKER");
  const defUnits = telemetry.units.filter((u) => u.side === "DEFENDER");
  const pad3 = (arr: BattleUnitTelemetry[]): Array<BattleUnitTelemetry | null> => [
    arr[0] ?? null,
    arr[1] ?? null,
    arr[2] ?? null,
  ];
  const cols: Array<BattleUnitTelemetry | null> = [...pad3(atkUnits), ...pad3(defUnits)];

  const allInflictedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const u of telemetry.units) {
      for (const k of Object.keys(u.statusInflicted)) set.add(k);
    }
    return Array.from(set);
  }, [telemetry.units]);

  const allReceivedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const u of telemetry.units) {
      for (const k of Object.keys(u.statusReceived)) set.add(k);
    }
    return Array.from(set);
  }, [telemetry.units]);

  const battleTurns = useMemo(
    () => telemetry.turns.filter((t) => t.round >= 1),
    [telemetry.turns]
  );

  const unitContributions = useMemo(
    () => computeUnitCombatContribution(telemetry.units, Math.max(1, battleTurns.length)),
    [telemetry.units, battleTurns.length]
  );

  const renderRow = (
    label: string,
    getValue: (u: BattleUnitTelemetry) => React.ReactNode,
    highlightClass = "text-[#E6EEF6]"
  ) => (
    <div className="grid grid-cols-7 items-center px-2 py-1.5 text-center text-[11px]">
      <span className="text-left text-[10.5px] font-semibold text-[#B4C2D1]">{label}</span>
      {cols.map((u, i) => (
        <span key={`${label}-${i}`} className={`font-mono ${highlightClass}`}>
          {u ? getValue(u) : "—"}
        </span>
      ))}
    </div>
  );

  return (
    <div className="space-y-2.5">
      {/* 상단 고정 6인 초상화 + 장착 보물 미니 그리드 */}
      <div className="grid grid-cols-7 items-center gap-1 rounded-[2px] border border-[#BDA06E]/45 bg-gradient-to-r from-[#1A293B] via-[#1C222B] to-[#341B20] px-2 py-2">
        <span className="text-[10.5px] font-bold text-[#DFC186]">참전 무장</span>
        {cols.map((u, idx) => {
          const isAtk = idx < 3;
          const portrait = u
            ? (u.portraitUrl ?? portraitByCode.get(u.code) ?? portraitByName.get(u.name) ?? null)
            : null;
          return (
            <div key={`hdr-${idx}`} className="flex flex-col items-center gap-1">
              {u ? (
                <>
                  <div
                    className={`h-9 w-9 overflow-hidden rounded-full border-2 bg-[#121821] ${
                      isAtk ? "border-[#DFC186]" : "border-rose-400/80"
                    }`}
                  >
                    {portrait ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={portrait}
                        alt={u.name}
                        className="h-full w-full object-cover object-[50%_18%]"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#DFC186]">
                        {u.name.slice(0, 1)}
                      </span>
                    )}
                  </div>
                  <span className="max-w-full truncate text-[10px] font-bold text-[#FFF3D1]">
                    {u.name}
                  </span>
                  {unitContributions[u.unitKey]?.isSideMvp && (
                    <span className="rounded bg-amber-500/25 px-1 py-0.5 text-[8.5px] font-black text-amber-200">
                      👑 MVP
                    </span>
                  )}
                  <div className="flex items-center gap-0.5 text-[8.5px] text-[#9EB0C4]">
                    {u.equipmentCodes.length > 0 ? (
                      u.equipmentCodes.slice(0, 3).map((eq) => (
                        <span
                          key={eq}
                          title={eq}
                          className="rounded-[1px] border border-[#BDA06E]/55 bg-[#2A2214] px-1 text-[#F0D395]"
                        >
                          보
                        </span>
                      ))
                    ) : (
                      <span className="text-[8px] text-[#66778A]">Lv.{u.level}</span>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-[10px] text-[#5B6C80]">공석</span>
              )}
            </div>
          );
        })}
      </div>

      {/* 1. 전체보기 */}
      <SectionBlock title="전체보기" defaultOpen>
        {renderRow("총 처치", (u) => u.totalDamage.toLocaleString(), "font-bold text-[#FFF3D1]")}
        {renderRow("딜 비중", (u) => `${unitContributions[u.unitKey]?.damageSharePct ?? 0}%`, "font-bold text-amber-300")}
        {renderRow("총 사망", (u) => u.deadTroops.toLocaleString(), "text-rose-300")}
        {renderRow("총 치유", (u) => u.totalHealed.toLocaleString(), "text-emerald-300")}
        {renderRow("치유 비중", (u) => `${unitContributions[u.unitKey]?.healSharePct ?? 0}%`, "text-emerald-200")}
        {renderRow("전법 처치", (u) => u.tacticDamage.toLocaleString(), "text-amber-200")}
        {renderRow("일반공격 처치", (u) => u.normalDamage.toLocaleString(), "text-[#CBD6E2]")}
      </SectionBlock>

      {/* 2. 병력 통계 */}
      <SectionBlock title="병력 통계" defaultOpen>
        {renderRow("총 사망", (u) => u.deadTroops.toLocaleString(), "text-rose-300")}
        {renderRow("총 치유", (u) => u.totalHealed.toLocaleString(), "text-emerald-300")}
        {renderRow("부상병", (u) => u.woundedTroops.toLocaleString(), "text-amber-200")}
        {renderRow("받은 치유량", (u) => u.healedReceived.toLocaleString(), "text-teal-200")}
        {renderRow("방어 횟수", (u) => u.defenseCount.toLocaleString(), "text-sky-200")}
      </SectionBlock>

      {/* 3. 전법 정보 (고유 / 보유 전법 1 / 보유 전법 2) */}
      <SectionBlock title="전법 정보" defaultOpen>
        {([
          { idx: 0, label: "고유 전법" },
          { idx: 1, label: "보유 전법 1" },
          { idx: 2, label: "보유 전법 2" },
        ] as const).map(({ idx, label }) => (
          <div key={label} className="divide-y divide-[#1E2733]">
            {renderRow(
              label,
              (u) => {
                const t = u.tactics[idx];
                return t ? (
                  <span className="inline-flex items-center gap-0.5 font-sans text-[10px] font-bold text-[#F0D395]">
                    <span className="rounded-full border border-[#DFC186]/60 px-1 font-mono text-[8.5px]">
                      {t.level}
                    </span>
                    <span className="truncate">{t.name}</span>
                  </span>
                ) : (
                  <span className="text-[#5C6D80]">—</span>
                );
              },
              ""
            )}
            {renderRow(
              "시전 · 발동률",
              (u) => {
                const casts = u.tactics[idx]?.casts ?? 0;
                const rate = unitContributions[u.unitKey]?.tacticTriggerRatesPct[idx] ?? 0;
                return casts > 0 ? `${casts}회 (${rate}%)` : "0회";
              },
              "text-[#CBD6E2]"
            )}
            {renderRow(
              "처치량",
              (u) => (u.tactics[idx]?.damage ?? 0).toLocaleString(),
              "text-rose-300"
            )}
            {renderRow(
              "치유량",
              (u) => (u.tactics[idx]?.healed ?? 0).toLocaleString(),
              "text-emerald-300"
            )}
          </div>
        ))}
      </SectionBlock>

      {/* 4. 각 턴의 전법 시전 통계 */}
      <SectionBlock title="각 턴의 전법 시전 통계" defaultOpen>
        {battleTurns.length === 0 ? (
          <p className="p-3 text-center text-[11px] text-[#8E9EAD]">기록된 턴이 없습니다.</p>
        ) : (
          battleTurns.map((turn) => (
            <div
              key={`turn-cast-${turn.round}`}
              className="grid grid-cols-7 items-start px-2 py-1.5 text-center text-[10px]"
            >
              <span className="text-left font-bold text-[#DFC186]">{turn.round}번째 턴</span>
              {cols.map((u, i) => {
                const casts = u ? (turn.units[u.unitKey]?.skillsCast ?? []) : [];
                const counts = new Map<string, number>();
                for (const name of casts) counts.set(name, (counts.get(name) ?? 0) + 1);
                const entries = Array.from(counts.entries());
                return (
                  <div key={`tc-${turn.round}-${i}`} className="space-y-0.5 text-[#D8E2ED]">
                    {entries.length === 0 ? (
                      <span className="text-[#4F5F72]">—</span>
                    ) : (
                      entries.map(([name, cnt]) => (
                        <p key={name} className="truncate leading-tight">
                          {name}
                          {cnt > 1 ? <span className="text-[#F0D395]">*{cnt}</span> : ""}
                        </p>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </SectionBlock>

      {/* 5. 가한 이상 상태 통계 */}
      <SectionBlock title="가한 이상 상태 통계" defaultOpen>
        {allInflictedKeys.length === 0 ? (
          <p className="p-2.5 text-center text-[10.5px] text-[#8E9EAD]">
            <Swords className="mr-1 inline h-3 w-3" />
            부여된 이상 상태 없음
          </p>
        ) : (
          allInflictedKeys.map((st) =>
            renderRow(
              st,
              (u) => {
                const v = u.statusInflicted[st] ?? 0;
                return v > 0 ? v : "";
              },
              "font-bold text-amber-200"
            )
          )
        )}
      </SectionBlock>

      {/* 6. 받은 이상 상태 통계 */}
      <SectionBlock title="받은 이상 상태 통계" defaultOpen={false}>
        {allReceivedKeys.length === 0 ? (
          <p className="p-2.5 text-center text-[10.5px] text-[#8E9EAD]">
            <Shield className="mr-1 inline h-3 w-3" />
            피격된 이상 상태 없음
          </p>
        ) : (
          allReceivedKeys.map((st) =>
            renderRow(
              st,
              (u) => {
                const v = u.statusReceived[st] ?? 0;
                return v > 0 ? v : "";
              },
              "font-bold text-rose-200"
            )
          )
        )}
      </SectionBlock>
    </div>
  );
}
