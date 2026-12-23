"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, CloudFog, Crown, Eye, Map as MapIcon, Shield } from "lucide-react";
import type { BuffCityState, FactionSide, LaneId } from "@/domain/services/arena-tournament.service";
import {
  BUFF_CITY_SPECS,
  getVisibleDeploymentsForViewer,
  summarizeActiveFactionBuffs,
  type ManagedAllianceDeployment,
} from "@/domain/services/faction-lane-buff.service";
import type { Mountain3LaneCityNode } from "@/domain/services/mountain-3lane-map.service";
import { soundEngine } from "../assets/sound-engine";

interface ThreeLaneMiniMapWidgetProps {
  readonly cities: ReadonlyArray<Mountain3LaneCityNode>;
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly buffCities: ReadonlyArray<BuffCityState>;
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly mySide?: FactionSide;
  readonly onFocusCity: (city: Mountain3LaneCityNode) => void;
  readonly onOpenCommandModal: (defaultTab?: "CITIES" | "DEPLOY" | "TERRAIN") => void;
}

const LANE_ORDER: ReadonlyArray<{ readonly id: LaneId; readonly short: string }> = [
  { id: "TOP", short: "탑" },
  { id: "MID", short: "미드" },
  { id: "BOT", short: "바텀" },
];

/**
 * Phase B: 3라인 전략 미니맵 & 활성 진영 버프 HUD 위젯
 * - 탑/미드/바텀 각 5성 점령 현황(청/홍/중립), 3번째 버프성 상태, 정찰 공개된 상대 자유 연맹 표시
 * - 성채 도트 클릭 시 메인 맵 카메라 즉시 이동
 */
export function ThreeLaneMiniMapWidget({
  cities,
  cityOwners,
  buffCities,
  deployments,
  mySide = "BLUE",
  onFocusCity,
  onOpenCommandModal,
}: ThreeLaneMiniMapWidgetProps) {
  const [expanded, setExpanded] = useState(true);

  const buffSummary = useMemo(
    () => summarizeActiveFactionBuffs(buffCities, mySide),
    [buffCities, mySide]
  );

  const visibleDeployments = useMemo(
    () => getVisibleDeploymentsForViewer(deployments, mySide),
    [deployments, mySide]
  );

  const buffByCityId = useMemo(
    () => new Map(buffCities.map((b) => [b.cityId, b])),
    [buffCities]
  );

  const citiesByLane = useMemo(() => {
    const map: Record<LaneId, Mountain3LaneCityNode[]> = { TOP: [], MID: [], BOT: [] };
    for (const c of cities) {
      if (c.lane === "TOP" || c.lane === "MID" || c.lane === "BOT") {
        map[c.lane].push(c);
      }
    }
    for (const lane of ["TOP", "MID", "BOT"] as const) {
      map[lane].sort((a, b) => a.orderInLane - b.orderInLane);
    }
    return map;
  }, [cities]);

  const blueCore = cities.find((c) => c.id === "core-blue") ?? null;
  const redCore = cities.find((c) => c.id === "core-red") ?? null;

  return (
    <div className="pointer-events-auto w-[238px] rounded-[4px] border border-[#BDA06E]/60 bg-[#0F151F]/94 text-[10.5px] shadow-[0_8px_24px_rgba(0,0,0,0.78)] backdrop-blur-md">
      {/* 상단 바: 3라인 제목 + 활성 진영 버프 + 접기 토글 */}
      <div className="flex items-center justify-between gap-1 border-b border-[#BDA06E]/30 px-2 py-1.5">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenCommandModal("CITIES");
          }}
          className="flex items-center gap-1 font-black text-[#F0D395] hover:text-white"
        >
          <MapIcon className="h-3.5 w-3.5 text-amber-300" />
          <span>3라인 전략도</span>
        </button>
        <div className="flex items-center gap-1">
          {buffSummary.activeCities.length > 0 ? (
            <span className="rounded border border-amber-400/60 bg-amber-950/65 px-1.5 py-px font-mono text-[9px] font-black text-amber-200">
              ★{buffSummary.activeCities.map((c) => c.label).join("·")}
            </span>
          ) : (
            <span className="rounded bg-slate-800/90 px-1.5 py-px text-[9px] text-slate-300">
              버프 0
            </span>
          )}
          <button
            type="button"
            aria-label={expanded ? "3라인 미니맵 접기" : "3라인 미니맵 펼치기"}
            onClick={() => {
              soundEngine.playClick();
              setExpanded((v) => !v);
            }}
            className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-1.5 p-2">
          {/* 청/홍 본진 핵심성 2곳 바로가기 */}
          <div className="flex items-center justify-between gap-1 text-[9.5px]">
            {blueCore && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFocusCity(blueCore);
                }}
                className="flex items-center gap-1 rounded border border-sky-400/55 bg-sky-950/55 px-1.5 py-0.5 font-bold text-sky-200 hover:bg-sky-900/70"
              >
                <Shield className="h-2.5 w-2.5" />
                청 본진
              </button>
            )}
            <span className="font-mono text-[9px] text-slate-400">120×120 · 산맥분리</span>
            {redCore && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFocusCity(redCore);
                }}
                className="flex items-center gap-1 rounded border border-rose-400/55 bg-rose-950/55 px-1.5 py-0.5 font-bold text-rose-200 hover:bg-rose-900/70"
              >
                <Crown className="h-2.5 w-2.5" />
                홍 본진
              </button>
            )}
          </div>

          {/* 탑 · 미드 · 바텀 3라인 5성 점령 현황 + 3번째 버프성 + 정찰된 적 자유 연맹 */}
          <div className="space-y-1">
            {LANE_ORDER.map(({ id, short }) => {
              const laneCities = citiesByLane[id];
              const enemyRevealedFlexCount = visibleDeployments.filter(
                (d) =>
                  d.side !== mySide &&
                  d.slotType === "FLEX_HIDDEN" &&
                  !d.isFogHidden &&
                  d.assignedLane === id
              ).length;
              const enemyHiddenTotal = visibleDeployments.filter(
                (d) => d.side !== mySide && d.slotType === "FLEX_HIDDEN" && d.isFogHidden
              ).length;

              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-1 rounded border border-slate-700/70 bg-[#0B1018]/90 px-1.5 py-1"
                >
                  <span className="w-7 shrink-0 text-[10px] font-black text-[#DFC186]">{short}</span>

                  <div className="flex items-center gap-1">
                    {laneCities.map((city) => {
                      const owner = cityOwners[city.id] ?? city.initialOwnerSide;
                      const buffState = city.isBuffCity ? buffByCityId.get(city.id) : null;
                      const colorCls =
                        owner === "BLUE"
                          ? "border-sky-300 bg-sky-500 text-white"
                          : owner === "RED"
                            ? "border-rose-300 bg-rose-500 text-white"
                            : "border-amber-300 bg-amber-900/75 text-amber-200";
                      return (
                        <button
                          key={city.id}
                          type="button"
                          title={`${city.name} (${city.q},${city.r})${
                            buffState?.activeBuff
                              ? ` · 활성 버프: ${BUFF_CITY_SPECS[buffState.activeBuff].label}`
                              : city.isBuffCity
                                ? " · 3번째 버프성"
                                : ""
                          } — 클릭 시 카메라 이동`}
                          onClick={() => {
                            soundEngine.playClick();
                            onFocusCity(city);
                          }}
                          className={`flex items-center justify-center rounded-full border font-mono text-[8.5px] font-black transition hover:scale-110 ${colorCls} ${
                            city.isBuffCity
                              ? "h-5 w-5 ring-1 ring-amber-300/80"
                              : "h-4 w-4"
                          }`}
                        >
                          {city.isBuffCity ? "★" : city.orderInLane}
                        </button>
                      );
                    })}
                  </div>

                  {/* 정찰로 확인된 상대 자유 연맹 배지 */}
                  <span
                    title={
                      enemyRevealedFlexCount > 0
                        ? `${short} 라인 정찰됨: 상대 자유 연맹 ${enemyRevealedFlexCount}개 포착`
                        : enemyHiddenTotal > 0
                          ? `상대 자유 연맹 미확인 (${enemyHiddenTotal}개 안개)`
                          : "해당 라인 상대 자유 연맹 없음"
                    }
                    className={`w-10 shrink-0 text-right font-mono text-[9px] font-bold ${
                      enemyRevealedFlexCount > 0 ? "text-rose-300" : "text-slate-400"
                    }`}
                  >
                    {enemyRevealedFlexCount > 0 ? (
                      `적+${enemyRevealedFlexCount}`
                    ) : enemyHiddenTotal > 0 ? (
                      <span className="inline-flex items-center justify-end gap-0.5">
                        <CloudFog className="h-3 w-3 shrink-0" />?
                      </span>
                    ) : (
                      "청정"
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 하단 지휘본부 & 정찰 바로가기 */}
          <div className="grid grid-cols-2 gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenCommandModal("CITIES");
              }}
              className="rounded border border-amber-400/55 bg-amber-950/55 py-1 text-[10px] font-black text-amber-200 hover:bg-amber-900/65"
            >
              ★ 버프성 지휘
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenCommandModal("DEPLOY");
              }}
              className="flex items-center justify-center gap-0.5 rounded border border-sky-400/55 bg-sky-950/55 py-1 text-[10px] font-black text-sky-200 hover:bg-sky-900/65"
            >
              <Eye className="h-3 w-3" />
              배치·정찰
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
