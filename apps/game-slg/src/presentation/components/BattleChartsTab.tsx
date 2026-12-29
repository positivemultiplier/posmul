"use client";

import { useMemo, useState } from "react";
import { CheckSquare, ChevronDown, ChevronUp, Square } from "lucide-react";
import type {
  BattleTelemetry,
  BattleTurnUnitPoint,
  BattleUnitTelemetry,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";

interface BattleChartsTabProps {
  readonly telemetry: BattleTelemetry;
  readonly generals: ReadonlyArray<GeneralEntity>;
}

const SERIES_COLORS: readonly string[] = [
  "#FDE047", // 아군 주장 (골드)
  "#FB923C", // 아군 부장1 (오렌지)
  "#5EEAD4", // 아군 부장2 (민트)
  "#C084FC", // 적군 주장 (보라)
  "#F87171", // 적군 부장1 (크림슨)
  "#60A5FA", // 적군 부장2 (스카이)
];

type ChartMetricKey =
  | "remainingTroops"
  | "damageDealt"
  | "damageTaken"
  | "healed"
  | "skillsCastCount";

interface LineChartSpec {
  readonly key: ChartMetricKey;
  readonly title: string;
}

const CHART_SPECS: readonly LineChartSpec[] = [
  { key: "remainingTroops", title: "병력 변화 통계" },
  { key: "damageDealt", title: "가한 피해 통계" },
  { key: "damageTaken", title: "받은 피해 통계" },
  { key: "healed", title: "치유 통계" },
  { key: "skillsCastCount", title: "전법 시전 횟수 통계" },
];

function getTurnMetricValue(
  point: BattleTurnUnitPoint | undefined,
  metricKey: ChartMetricKey
): number {
  if (!point) return 0;
  if (metricKey === "skillsCastCount") return point.skillsCast.length;
  return point[metricKey] ?? 0;
}

function SvgTurnLineChart({
  title,
  metricKey,
  telemetry,
  selectedUnitKeys,
  colorByUnitKey,
  nameByUnitKey,
}: {
  readonly title: string;
  readonly metricKey: ChartMetricKey;
  readonly telemetry: BattleTelemetry;
  readonly selectedUnitKeys: ReadonlySet<string>;
  readonly colorByUnitKey: ReadonlyMap<string, string>;
  readonly nameByUnitKey: ReadonlyMap<string, string>;
}) {
  const [open, setOpen] = useState(true);
  const turns = telemetry.turns;
  const activeKeys = telemetry.units
    .map((u) => u.unitKey)
    .filter((k) => selectedUnitKeys.has(k));

  const maxVal = useMemo(() => {
    let m = 0;
    for (const t of turns) {
      for (const k of activeKeys) {
        const v = getTurnMetricValue(t.units[k], metricKey);
        if (v > m) m = v;
      }
    }
    if (metricKey === "skillsCastCount") {
      return Math.max(4, Math.ceil(m));
    }
    if (m <= 0) return 100;
    // 깔끔한 눈금용 올림
    const step = Math.pow(10, Math.floor(Math.log10(m))) / 2;
    return Math.ceil(m / step) * step;
  }, [turns, activeKeys, metricKey]);

  const W = 560;
  const H = 178;
  const padL = 48;
  const padR = 20;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = Math.max(2, turns.length);
  const xAt = (idx: number) => padL + (idx / Math.max(1, n - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (Math.min(maxVal, Math.max(0, val)) / maxVal) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0].map((r) => Math.round(maxVal * r));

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

      {open && (
        <div className="p-2">
          {turns.length === 0 || activeKeys.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8E9EAD]">
              좌측에서 비교할 무장을 1명 이상 선택하세요.
            </p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
              {/* 가로 그리드 & Y축 눈금 */}
              {yTicks.map((tv) => {
                const y = yAt(tv);
                return (
                  <g key={`yt-${tv}`}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="#2D3A4A"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#9EB0C4"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {tv.toLocaleString()}
                    </text>
                  </g>
                );
              })}

              {/* X축 라벨 (준비 / 1번째 턴 / ...) */}
              {turns.map((t, idx) => (
                <text
                  key={`xt-${t.round}`}
                  x={xAt(idx)}
                  y={H - 7}
                  textAnchor="middle"
                  fill="#B6C4D4"
                  fontSize="9.5"
                >
                  {t.round === 0 ? "준비" : `${t.round}번째 턴`}
                </text>
              ))}

              {/* 선택 무장별 꺾은선 + 데이터 포인트 */}
              {activeKeys.map((unitKey) => {
                const color = colorByUnitKey.get(unitKey) ?? "#FDE047";
                const uName = nameByUnitKey.get(unitKey) ?? unitKey;
                const pts = turns.map((t, idx) => {
                  const val = getTurnMetricValue(t.units[unitKey], metricKey);
                  return { x: xAt(idx), y: yAt(val), val, round: t.round };
                });
                const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

                return (
                  <g key={`line-${unitKey}`}>
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth="2.1"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polyPoints}
                    />
                    {pts.map((p) => (
                      <circle
                        key={`pt-${unitKey}-${p.round}`}
                        cx={p.x}
                        cy={p.y}
                        r="3.2"
                        fill={color}
                        stroke="#11161E"
                        strokeWidth="1"
                      >
                        <title>
                          {`${uName} · ${p.round === 0 ? "준비" : `${p.round}번째 턴`}: ${p.val.toLocaleString()}`}
                        </title>
                      </circle>
                    ))}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 정통 AAA 삼국지 SLG [전황] 탭 4 — [도표]
 * - 좌측 아군/적군 6인 개별 체크박스 패널
 * - 우측 4종 인터랙티브 SVG 꺾은선 도표 (병력 변화 / 가한 피해 / 받은 피해 / 치유)
 */
export function BattleChartsTab({ telemetry, generals }: BattleChartsTabProps) {
  const atkUnits = useMemo(
    () => telemetry.units.filter((u) => u.side === "ATTACKER"),
    [telemetry.units]
  );
  const defUnits = useMemo(
    () => telemetry.units.filter((u) => u.side === "DEFENDER"),
    [telemetry.units]
  );

  // 기본값: 아군 3명 전원 ON, 적군 OFF (레퍼런스 이미지 7~10과 동일!)
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(
    () => new Set(atkUnits.map((u) => u.unitKey))
  );

  const portraitByCode = new Map<string, string>();
  const portraitByName = new Map<string, string>();
  for (const g of generals) {
    const url = resolveGeneralPortraitUrl(g);
    if (url) {
      portraitByCode.set(g.code, url);
      portraitByName.set(g.name, url);
    }
  }

  const colorByUnitKey = useMemo(() => {
    const map = new Map<string, string>();
    atkUnits.forEach((u, i) => map.set(u.unitKey, SERIES_COLORS[i] ?? "#FDE047"));
    defUnits.forEach((u, i) => map.set(u.unitKey, SERIES_COLORS[3 + i] ?? "#F87171"));
    return map;
  }, [atkUnits, defUnits]);

  const nameByUnitKey = useMemo(
    () => new Map(telemetry.units.map((u) => [u.unitKey, u.name])),
    [telemetry.units]
  );

  const toggleUnit = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSide = (units: ReadonlyArray<BattleUnitTelemetry>) => {
    const allSelected = units.every((u) => selectedKeys.has(u.unitKey));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const u of units) {
        if (allSelected) next.delete(u.unitKey);
        else next.add(u.unitKey);
      }
      return next;
    });
  };

  const renderGroup = (
    title: string,
    units: ReadonlyArray<BattleUnitTelemetry>,
    headerCls: string
  ) => {
    const allOn = units.length > 0 && units.every((u) => selectedKeys.has(u.unitKey));
    return (
      <div className="overflow-hidden rounded-[2px] border border-[#3B4A5B]/75 bg-[#151C25]">
        <button
          type="button"
          onClick={() => toggleSide(units)}
          className={`flex w-full items-center gap-1.5 px-2 py-1.5 text-xs font-black ${headerCls}`}
        >
          {allOn ? (
            <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Square className="h-3.5 w-3.5 text-[#7E90A3]" />
          )}
          <span>{title}</span>
        </button>
        <div className="divide-y divide-[#25303E]/80 p-1.5">
          {units.map((u) => {
            const on = selectedKeys.has(u.unitKey);
            const color = colorByUnitKey.get(u.unitKey) ?? "#FDE047";
            const portrait =
              u.portraitUrl ?? portraitByCode.get(u.code) ?? portraitByName.get(u.name) ?? null;
            return (
              <button
                key={u.unitKey}
                type="button"
                onClick={() => toggleUnit(u.unitKey)}
                className="flex w-full items-center gap-1.5 py-1.5 text-left text-[11px] hover:bg-[#1E2733]"
              >
                {on ? (
                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Square className="h-3.5 w-3.5 shrink-0 text-[#607184]" />
                )}
                <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-[#BDA06E]/60 bg-[#0F141B]">
                  {portrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={portrait}
                      alt={u.name}
                      className="h-full w-full object-cover object-[50%_18%]"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[9px] font-bold text-[#DFC186]">
                      {u.name.slice(0, 1)}
                    </span>
                  )}
                </div>
                <span className="min-w-0 flex-1 truncate font-bold" style={{ color }}>
                  {u.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
      {/* 좌측 아군/적군 6인 필터 체크박스 */}
      <div className="space-y-2 lg:col-span-3">
        {renderGroup("아군", atkUnits, "bg-gradient-to-r from-[#1A3352] to-[#1D2B3D] text-sky-300")}
        {renderGroup("적군", defUnits, "bg-gradient-to-r from-[#451E24] to-[#2B181D] text-rose-300")}
      </div>

      {/* 우측 4종 꺾은선 도표 */}
      <div className="space-y-2.5 lg:col-span-9">
        {CHART_SPECS.map((spec) => (
          <SvgTurnLineChart
            key={spec.key}
            title={spec.title}
            metricKey={spec.key}
            telemetry={telemetry}
            selectedUnitKeys={selectedKeys}
            colorByUnitKey={colorByUnitKey}
            nameByUnitKey={nameByUnitKey}
          />
        ))}
      </div>
    </div>
  );
}
