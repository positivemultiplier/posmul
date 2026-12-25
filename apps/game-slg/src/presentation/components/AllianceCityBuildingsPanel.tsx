"use client";

import { useState } from "react";
import { Building2, Coins, Compass, Truck } from "lucide-react";
import {
  calculateRebelPurgeAuctionDividend,
  calculateSupplyTransportPlan,
  evaluateExpeditionStatus,
  getUnlockedCityBuildings,
  OFFICIAL_ALLIANCE_CITY_BUILDINGS,
} from "@/domain/services/cheongyeol-alliance-buildings";

/**
 * 《삼국지: 천하결전》 공식 동맹 성지 건물 12종 · 보급품 운송 · 반란군 숙청/옥석 경매 배당 · 원정 48h 회복 패널
 */
export function AllianceCityBuildingsPanel() {
  const [cityLevel, setCityLevel] = useState<number>(10);
  const [isLuoyang, setIsLuoyang] = useState<boolean>(false);
  const [jadePool, setJadePool] = useState<number>(12000);
  const [participants, setParticipants] = useState<number>(30);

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

  return (
    <div className="space-y-3 rounded-xl border border-[#BDA06E]/45 bg-[#121923]/95 p-3.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <div className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Building2 className="h-4 w-4" />
          천하결전 공식 성지 건물 12종 · 보급 운송 · 숙청 경매 · 원정
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <label className="flex items-center gap-1 text-slate-300">
            성지 Lv.
            <select
              value={cityLevel}
              onChange={(e) => {
                const lv = Number(e.target.value);
                setCityLevel(lv);
                if (lv < 20) setIsLuoyang(false);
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
          {cityLevel === 20 && (
            <label className="flex items-center gap-1 text-amber-300">
              <input
                type="checkbox"
                checked={isLuoyang}
                onChange={(e) => setIsLuoyang(e.target.checked)}
              />
              낙양(제단)
            </label>
          )}
        </div>
      </div>

      {/* 성지 12종 건물 그리드 */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
        {OFFICIAL_ALLIANCE_CITY_BUILDINGS.map((b) => {
          const ok = unlockedIds.has(b.id);
          return (
            <div
              key={b.id}
              className={`rounded border p-2 ${
                ok
                  ? "border-emerald-400/45 bg-emerald-950/25 text-[#EFE7D6]"
                  : "border-[#465567]/40 bg-[#151C26]/70 text-slate-500"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold">{b.name}</span>
                <span className="font-mono text-[9.5px]">
                  Lv.{b.minCityLevel}
                  {b.luoyangOnly ? " 낙양" : "+"}
                </span>
              </div>
              <p className="mt-0.5 text-[9.5px] leading-snug opacity-90">{b.effectSummary}</p>
            </div>
          );
        })}
      </div>

      {/* 하단 3대 동맹 순환 루프 요약 (보급 운송 / 반란군 숙청 경매 배당 / 원정 48h) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded border border-sky-400/35 bg-sky-950/25 p-2.5">
          <div className="flex items-center gap-1 font-bold text-sky-200">
            <Truck className="h-3.5 w-3.5" /> 보급품 운송 (12칸 기준)
          </div>
          <p className="mt-1 text-[10px] text-slate-300">
            소요 <strong>{supplyPlan.etaMinutes}분</strong> (관청 +{supplyPlan.speedBonusPct}%) · 저장 상한{" "}
            <strong>{supplyPlan.maxSupplyCap.toLocaleString()}</strong>
          </p>
        </div>

        <div className="rounded border border-amber-400/35 bg-amber-950/25 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-bold text-amber-200">
              <Coins className="h-3.5 w-3.5" /> 반란군 숙청 · 옥석 경매
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-300">
            <span>총 옥석</span>
            <input
              type="number"
              value={jadePool}
              onChange={(e) => setJadePool(Math.max(0, Number(e.target.value)))}
              className="w-16 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
            />
            <span>÷</span>
            <input
              type="number"
              value={participants}
              onChange={(e) => setParticipants(Math.max(1, Number(e.target.value)))}
              className="w-10 rounded border border-[#465567] bg-[#161F2A] px-1 py-0.5 font-mono text-white"
            />
            <span>명 →</span>
            <strong className="text-emerald-300">+{auction.goldDividendPerMember} 황금</strong>
          </div>
        </div>

        <div className="rounded border border-purple-400/35 bg-purple-950/25 p-2.5">
          <div className="flex items-center gap-1 font-bold text-purple-200">
            <Compass className="h-3.5 w-3.5" /> 원정 (48시간 1회 회복)
          </div>
          <p className="mt-1 text-[10px] text-slate-300">
            출전 가능 <strong>{expedition.chargesReady}회</strong> (다음 회복 {expedition.nextChargeInHours}h) ·{" "}
            {expedition.rewardSummary}
          </p>
        </div>
      </div>
    </div>
  );
}
