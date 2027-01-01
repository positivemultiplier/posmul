"use client";

import { useState } from "react";
import { Building2, Coins, Compass, Crown, Handshake, Truck } from "lucide-react";
import {
  calculateRebelPurgeAuctionDividend,
  calculateSupplyTransportPlan,
  dispatchSwornAllySquad,
  evaluateExpeditionStatus,
  evaluateGateSealLayer,
  evaluateLandDevelopmentEligibility,
  evaluateNationFoundingEligibility,
  getCityHegemonyRewardSpec,
  getSwornLevelBenefits,
  getUnlockedCityBuildings,
  OFFICIAL_ALLIANCE_CITY_BUILDINGS,
  SWORN_BROTHERHOOD_MAX_MEMBERS,
  SWORN_WEEKLY_FRIENDSHIP_CAPS,
  type SwornSquadAvailability,
} from "@/domain/services/cheongyeol-alliance-buildings";

import type { CityEntity, PlayerEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  ALLIANCE_CITY_BUILDING_GOLD_COST,
  resolveOfficialCityLevelFromTier,
} from "@/domain/services/cheonha-alliance-stratagem-and-buildings-policy";
import { SWORN_UPGRADE_GOLD_COSTS } from "@/domain/services/cheonha-alliance-loops-policy";
import type { AllianceCityBuildingId } from "@/domain/services/cheongyeol-alliance-buildings";

export interface AllianceLoopCallbacks {
  readonly onDispatchSupply: () => void;
  readonly onExecuteRebelPurge: () => void;
  readonly onExecuteExpedition: () => void;
  readonly onSaveSworn: (params: {
    targetLevel: 1 | 2 | 3;
    swornName: string;
    delegatedSquadIds: ReadonlyArray<string>;
  }) => void;
  readonly onFoundNation: (nationTitle: string) => void;
}

interface AllianceCityBuildingsPanelProps {
  readonly allianceCities?: ReadonlyArray<CityEntity>;
  readonly builtBuildingsByCity?: Readonly<Record<string, ReadonlyArray<string>>> | null;
  readonly allianceLoops?: PlayerEntity["allianceLoops"];
  readonly mySquads?: ReadonlyArray<SquadEntity>;
  readonly goldBalance?: number;
  readonly isPending?: boolean;
  readonly onConstructBuilding?: (cityId: string, buildingId: AllianceCityBuildingId) => void;
  readonly loopActions?: AllianceLoopCallbacks;
}

/**
 * 《삼국지: 천하결전》 공식 동맹 성지 건물 12종(실서버 DB 건설 영속화) · 보급품 운송 · 반란군 숙청/옥석 경매 배당 · 원정 · 5인 결의 위탁 · 건국/토지개발 패널
 */
export function AllianceCityBuildingsPanel({
  allianceCities = [],
  builtBuildingsByCity = null,
  allianceLoops = null,
  mySquads = [],
  goldBalance = 0,
  isPending = false,
  onConstructBuilding,
  loopActions,
}: AllianceCityBuildingsPanelProps = {}) {
  const [selectedCityId, setSelectedCityId] = useState<string>(() => allianceCities[0]?.id ?? "");
  const [simCityLevel, setSimCityLevel] = useState<number>(10);
  const [simIsLuoyang, setSimIsLuoyang] = useState<boolean>(false);
  const [jadePool, setJadePool] = useState<number>(12000);
  const [participants, setParticipants] = useState<number>(30);
  const [swornLevel, setSwornLevel] = useState<1 | 2 | 3>(() => (allianceLoops?.swornLevel ?? 1) as 1 | 2 | 3);
  const [swornNameInput, setSwornNameInput] = useState<string>(() => allianceLoops?.swornName ?? "도원결의");
  const [nationTitleInput, setNationTitleInput] = useState<string>(() => allianceLoops?.nationTitle ?? "촉한");
  const [offlineMinutes, setOfflineMinutes] = useState<number>(20);
  const [primarySquadStatus, setPrimarySquadStatus] = useState<SwornSquadAvailability>("WOUNDED");
  const [devTileLevel, setDevTileLevel] = useState<number>(4);
  const todayKey = new Date().toISOString().slice(0, 10);
  const purgeDoneToday = allianceLoops?.lastRebelPurgeDayKey === todayKey;
  const ownsCapitalCity = allianceCities.some((c) => c.tier <= 2);

  const activeCity =
    allianceCities.find((c) => c.id === selectedCityId) ?? allianceCities[0] ?? null;
  const resolved = activeCity
    ? resolveOfficialCityLevelFromTier(activeCity.tier, activeCity.name)
    : { cityLevel: simCityLevel, isLuoyang: simIsLuoyang };
  const cityLevel = resolved.cityLevel;
  const isLuoyang = resolved.isLuoyang;
  const builtIdsInActiveCity: ReadonlyArray<string> = activeCity
    ? (builtBuildingsByCity?.[activeCity.id] ?? [])
    : [];

  const unlocked = getUnlockedCityBuildings(cityLevel, isLuoyang);
  const unlockedIds = new Set(unlocked.map((b) => b.id));
  const supplyPlan = calculateSupplyTransportPlan({
    distanceTiles: 12,
    hasOfficeBuilding: unlockedIds.has("OFFICE"),
    hasWarehouseBuilding: unlockedIds.has("WAREHOUSE"),
  });
  const auction = calculateRebelPurgeAuctionDividend({
    totalJadeBid: jadePool,
    participantCount: participants,
  });
  const expedition = evaluateExpeditionStatus(52);
  const swornBenefits = getSwornLevelBenefits(swornLevel);
  const swornDispatch = dispatchSwornAllySquad({
    offlineMinutes,
    primarySquadStatus,
    secondarySquadStatus: "IDLE",
  });
  const landDev = evaluateLandDevelopmentEligibility(devTileLevel);
  const nationStatus = evaluateNationFoundingEligibility({
    ownsCapitalCity: cityLevel >= 13,
    allianceLevel: 3,
  });
  const cityHegemony = getCityHegemonyRewardSpec(cityLevel, isLuoyang);
  const gateSeal = evaluateGateSealLayer(2);

  return (
    <div className="space-y-3 rounded-xl border border-[#BDA06E]/45 bg-[#121923]/95 p-3.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <div className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Building2 className="h-4 w-4" />
          천하결전 공식 성지 건물 12종 · 보급 운송 · 숙청 경매 · 원정
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          {allianceCities.length > 0 ? (
            <label className="flex items-center gap-1 text-emerald-200">
              점령 성지
              <select
                value={activeCity?.id ?? ""}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="rounded border border-emerald-500/60 bg-[#161F2A] px-1.5 py-0.5 text-white"
              >
                {allianceCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (T{c.tier} · Lv.{resolveOfficialCityLevelFromTier(c.tier, c.name).cityLevel})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="flex items-center gap-1 text-slate-300">
                성지 Lv.
                <select
                  value={simCityLevel}
                  onChange={(e) => {
                    const lv = Number(e.target.value);
                    setSimCityLevel(lv);
                    if (lv < 20) setSimIsLuoyang(false);
                  }}
                  className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-white"
                >
                  {[4, 8, 9, 10, 13, 14, 15, 20].map((lv) => (
                    <option key={lv} value={lv}>
                      Lv.{lv}
                    </option>
                  ))}
                </select>
              </label>
              {simCityLevel === 20 && (
                <label className="flex items-center gap-1 text-amber-300">
                  <input
                    type="checkbox"
                    checked={simIsLuoyang}
                    onChange={(e) => setSimIsLuoyang(e.target.checked)}
                  />
                  낙양(제단)
                </label>
              )}
            </>
          )}
        </div>
      </div>

      {/* #983 S1 성지 패업 점수·정원·입주 상한 + 관문 봉인층 10스택 요약 바 */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded border border-[#BDA06E]/35 bg-[#151D27] px-2.5 py-1.5 text-[10px]">
        <span className="font-bold text-[#FEF08A]">
          🏰 {cityHegemony.tierLabel} · 패업 +{cityHegemony.hegemonyPoints}점
          {cityHegemony.hegemonySlots > 0 ? ` · 패업 정원 +${cityHegemony.hegemonySlots}명` : ""}
          {` · 최대 ${cityHegemony.maxResidents}명 입주`}
        </span>
        <span className="font-mono text-[9.5px] text-sky-200">
          🚧 관문 {gateSeal.label}
        </span>
      </div>

      {/* 성지 12종 건물 그리드 */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
        {OFFICIAL_ALLIANCE_CITY_BUILDINGS.map((b) => {
          const ok = unlockedIds.has(b.id);
          const maxCount = b.recommendedCount ?? 1;
          const builtCount = builtIdsInActiveCity.filter((id) => id === b.id).length;
          const isMaxed = builtCount >= maxCount;
          const canConstruct = Boolean(
            activeCity && onConstructBuilding && ok && !isMaxed && goldBalance >= ALLIANCE_CITY_BUILDING_GOLD_COST && !isPending
          );
          return (
            <div
              key={b.id}
              className={`flex flex-col justify-between rounded border p-2 ${
                builtCount > 0
                  ? "border-amber-400/70 bg-amber-950/30 text-[#FFF4D2]"
                  : ok
                    ? "border-emerald-400/45 bg-emerald-950/25 text-[#EFE7D6]"
                    : "border-[#465567]/40 bg-[#151C26]/70 text-slate-500"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold">{b.name}</span>
                  <span className="font-mono text-[9.5px]">
                    {builtCount > 0
                      ? maxCount > 1
                        ? `✓ ${builtCount}/${maxCount}`
                        : "✓ 건설됨"
                      : `Lv.${b.minCityLevel}${b.luoyangOnly ? " 낙양" : "+"}`}
                  </span>
                </div>
                <p className="mt-0.5 text-[9.5px] leading-snug opacity-90">{b.effectSummary}</p>
              </div>
              {activeCity && onConstructBuilding && ok && !isMaxed && (
                <button
                  type="button"
                  disabled={!canConstruct}
                  onClick={() => onConstructBuilding(activeCity.id, b.id)}
                  className="mt-1.5 w-full rounded border border-[#D4AF37]/60 bg-[#2A2215] px-1.5 py-0.5 text-[9.5px] font-bold text-[#F6DA99] transition hover:bg-[#3A2E1B] disabled:opacity-40"
                >
                  건설 (-{ALLIANCE_CITY_BUILDING_GOLD_COST}동전)
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* 하단 3대 동맹 순환 루프 요약 (보급 운송 / 반란군 숙청 경매 배당 / 원정 48h) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex flex-col justify-between rounded border border-sky-400/35 bg-sky-950/25 p-2.5">
          <div>
            <div className="flex items-center justify-between gap-1 font-bold text-sky-200">
              <span className="flex items-center gap-1"><Truck className="h-3.5 w-3.5" /> 보급품 운송</span>
              <span className="font-mono text-[9.5px] text-sky-300">누적 {allianceLoops?.supplyCount ?? 0}회</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-300">
              소요 <strong>{supplyPlan.etaMinutes}분</strong> (관청 +{supplyPlan.speedBonusPct}%) · 저장 상한{" "}
              <strong>{supplyPlan.maxSupplyCap.toLocaleString()}</strong>
            </p>
          </div>
          {loopActions && (
            <button
              type="button"
              disabled={isPending}
              onClick={loopActions.onDispatchSupply}
              className="mt-2 w-full rounded border border-sky-400/60 bg-sky-900/50 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-800/70 disabled:opacity-40"
            >
              보급품 운송 실행 (4자원+전공80)
            </button>
          )}
        </div>

        <div className="flex flex-col justify-between rounded border border-amber-400/35 bg-amber-950/25 p-2.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-bold text-amber-200">
                <Coins className="h-3.5 w-3.5" /> 반란군 숙청 · 옥석 경매
              </span>
              <span className="font-mono text-[9.5px] text-amber-300">누적 {allianceLoops?.rebelPurgeCount ?? 0}회</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-300">
              <span>옥석</span>
              <input
                type="number"
                value={jadePool}
                onChange={(e) => setJadePool(Math.max(0, Number(e.target.value)))}
                className="w-14 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
              />
              <span>÷</span>
              <input
                type="number"
                value={participants}
                onChange={(e) => setParticipants(Math.max(1, Number(e.target.value)))}
                className="w-9 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
              />
              <span>→</span>
              <strong className="text-emerald-300">+{auction.goldDividendPerMember}</strong>
            </div>
          </div>
          {loopActions && (
            <button
              type="button"
              disabled={isPending || purgeDoneToday}
              onClick={loopActions.onExecuteRebelPurge}
              className="mt-2 w-full rounded border border-amber-400/60 bg-amber-900/50 px-2 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-800/70 disabled:opacity-40"
            >
              {purgeDoneToday ? "✓ 오늘 숙청 · 배당 수령 완료" : "반란군 숙청 · 경매 배당 수령"}
            </button>
          )}
        </div>

        <div className="flex flex-col justify-between rounded border border-purple-400/35 bg-purple-950/25 p-2.5">
          <div>
            <div className="flex items-center justify-between gap-1 font-bold text-purple-200">
              <span className="flex items-center gap-1"><Compass className="h-3.5 w-3.5" /> 원정 (48h 회복)</span>
              <span className="font-mono text-[9.5px] text-purple-300">누적 {allianceLoops?.expeditionCount ?? 0}회</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-300">
              {expedition.rewardSummary} · 주성 예비병 손실 0
            </p>
          </div>
          {loopActions && (
            <button
              type="button"
              disabled={isPending}
              onClick={loopActions.onExecuteExpedition}
              className="mt-2 w-full rounded border border-purple-400/60 bg-purple-900/50 px-2 py-1 text-[10px] font-bold text-purple-100 hover:bg-purple-800/70 disabled:opacity-40"
            >
              동맹 원정 출전 (+900동전 · 전공180)
            </button>
          )}
        </div>
      </div>

      {/* #1073 5인 결의 · 오프라인 2부대 위탁 동원 + #1513 건국(국책) · 토지 개발 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded border border-emerald-400/35 bg-emerald-950/20 p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="flex items-center gap-1 font-bold text-emerald-200">
              <Handshake className="h-3.5 w-3.5" /> 5인 결의 · 오프라인 2부대 위탁 (#1073)
            </span>
            <select
              value={swornLevel}
              onChange={(e) => setSwornLevel(Number(e.target.value) as 1 | 2 | 3)}
              className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-[10px] text-white"
            >
              <option value={1}>결의 Lv.1 (주간 3회)</option>
              <option value={2}>결의 Lv.2 (반란군·주둔지 추가)</option>
              <option value={3}>결의 Lv.3 (전체 주간 4회)</option>
            </select>
          </div>
          <p className="text-[10px] text-slate-300">
            최대 {SWORN_BROTHERHOOD_MAX_MEMBERS}인 · 주간 우정도 상한: 공헌 {SWORN_WEEKLY_FRIENDSHIP_CAPS.allianceContribution.toLocaleString()} / 격파 {SWORN_WEEKLY_FRIENDSHIP_CAPS.pvpKills.toLocaleString()} / 시간 {SWORN_WEEKLY_FRIENDSHIP_CAPS.timeElapsed.toLocaleString()}
          </p>
          <div className="flex flex-wrap gap-1">
            {swornBenefits.unlockedFeatures.map((feat) => (
              <span key={feat} className="rounded bg-[#101722] px-1.5 py-0.5 text-[9.5px] text-emerald-200">
                {feat}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] text-slate-300">
            <span>오프라인</span>
            <input
              type="number"
              value={offlineMinutes}
              onChange={(e) => setOfflineMinutes(Math.max(0, Number(e.target.value)))}
              className="w-12 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
            />
            <span>분 · 1번 부대</span>
            <select
              value={primarySquadStatus}
              onChange={(e) => setPrimarySquadStatus(e.target.value as SwornSquadAvailability)}
              className="rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 text-[10px] text-white"
            >
              <option value="IDLE">대기</option>
              <option value="WOUNDED">중상</option>
              <option value="MARCHING">행군</option>
              <option value="FIGHTING">전투</option>
            </select>
          </div>
          <p className={`text-[10px] font-bold ${swornDispatch.ok ? "text-emerald-300" : "text-amber-300"}`}>
            → {swornDispatch.reason}
          </p>
          {loopActions && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <input
                type="text"
                value={swornNameInput}
                onChange={(e) => setSwornNameInput(e.target.value)}
                maxLength={20}
                placeholder="결의명"
                className="w-24 rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-[10px] text-white"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  loopActions.onSaveSworn({
                    targetLevel: swornLevel,
                    swornName: swornNameInput,
                    delegatedSquadIds: mySquads.slice(0, 2).map((s) => s.id),
                  })
                }
                className="rounded border border-emerald-400/60 bg-emerald-900/60 px-2 py-0.5 text-[10px] font-bold text-emerald-100 hover:bg-emerald-800/70 disabled:opacity-40"
              >
                결의 저장·승급 ({SWORN_UPGRADE_GOLD_COSTS[swornLevel] > 0 && swornLevel > (allianceLoops?.swornLevel ?? 1) ? `-${SWORN_UPGRADE_GOLD_COSTS[swornLevel]}동전` : "무료"})
              </button>
            </div>
          )}
        </div>

        <div className="rounded border border-amber-400/35 bg-amber-950/20 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 font-bold text-amber-200">
              <Crown className="h-3.5 w-3.5" /> 건국(국책) · DAY3 토지 개발 (#1513)
            </span>
            <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${allianceLoops?.nationFounded || nationStatus.eligible ? "bg-emerald-900/60 text-emerald-200" : "bg-slate-800 text-slate-300"}`}>
              {allianceLoops?.nationFounded ? `국호: ${allianceLoops.nationTitle ?? "한"}` : nationStatus.policyTier}
            </span>
          </div>
          <p className="text-[10px] text-slate-300">{nationStatus.summary}</p>
          {loopActions && !allianceLoops?.nationFounded && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={nationTitleInput}
                onChange={(e) => setNationTitleInput(e.target.value)}
                maxLength={10}
                placeholder="국호 입력"
                className="w-20 rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-[10px] text-white"
              />
              <button
                type="button"
                disabled={isPending || !ownsCapitalCity}
                onClick={() => loopActions.onFoundNation(nationTitleInput)}
                className="rounded border border-amber-400/60 bg-amber-900/60 px-2 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-amber-800/70 disabled:opacity-40"
              >
                {ownsCapitalCity ? "건국 선포 (+전공500)" : "주부급(T1/T2) 성지 필요"}
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] text-slate-300">
            <span>점령 토지 개발 시뮬:</span>
            <select
              value={devTileLevel}
              onChange={(e) => setDevTileLevel(Number(e.target.value))}
              className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-0.5 text-[10px] text-white"
            >
              {[2, 3, 4, 5, 6].map((lv) => (
                <option key={lv} value={lv}>
                  Lv.{lv} 토지
                </option>
              ))}
            </select>
            <span className={landDev.eligible ? "font-bold text-sky-200" : "text-slate-400"}>
              {landDev.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
