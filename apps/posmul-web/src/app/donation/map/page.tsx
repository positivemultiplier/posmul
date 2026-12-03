"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, MapPin, Users, Heart, Compass } from "lucide-react";
import {
  IMPACT_MAP_PLACES,
  type DonorWallMember,
} from "./data/impact-map-samples";
import { KoreaImpactMapSvg } from "./components/KoreaImpactMapSvg";
import { PlaceDonorWallPanel } from "./components/PlaceDonorWallPanel";

export default function DonationImpactMapPage() {
  const [mapScope, setMapScope] = useState<"korea" | "gwangju">("korea");
  const [onlyMine, setOnlyMine] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    IMPACT_MAP_PLACES[0].id
  );
  const [extraDonorsMap, setExtraDonorsMap] = useState<
    Record<string, DonorWallMember[]>
  >({});

  const selectedPlace =
    IMPACT_MAP_PLACES.find((p) => p.id === selectedPlaceId) ??
    IMPACT_MAP_PLACES[0];

  const myLitPlacesCount = IMPACT_MAP_PLACES.filter(
    (p) => p.myContributionPmc > 0 || (extraDonorsMap[p.id]?.length ?? 0) > 0
  ).length;
  const totalDonors =
    IMPACT_MAP_PLACES.reduce((s, p) => s + p.donorCount, 0) +
    Object.values(extraDonorsMap).reduce((s, arr) => s + arr.length, 0);
  const totalPmc = IMPACT_MAP_PLACES.reduce(
    (s, p) => s + p.totalAllocatedPmc,
    0
  );

  const handleScopeChange = (scope: "korea" | "gwangju") => {
    setMapScope(scope);
    if (scope === "gwangju" && !selectedPlace.gwangjuPos) {
      const firstGj = IMPACT_MAP_PLACES.find((p) => Boolean(p.gwangjuPos));
      if (firstGj) setSelectedPlaceId(firstGj.id);
    }
  };

  const handleAddCheer = (
    placeId: string,
    message: string,
    isAnonymous: boolean
  ) => {
    const newEntry: DonorWallMember = {
      id: `user-${Date.now()}`,
      nickname: isAnonymous ? "익명의 주권시민" : "나 (주권시민)",
      dnaCode: isAnonymous ? undefined : "DCAW",
      allocatedPmc: 10000,
      cheerMessage: message,
      isMe: true,
      isAnonymous,
      donatedAt: "방금 전",
    };
    setExtraDonorsMap((prev) => ({
      ...prev,
      [placeId]: [newEntry, ...(prev[placeId] ?? [])],
    }));
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 상단 히어로 & 나의 온기 발자취 요약 */}
        <div className="rounded-3xl bg-gradient-to-r from-[#101829] via-[#131a2d] to-[#0d1924] border border-amber-400/25 p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/donation"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>기부 홈으로</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>IDEA-002 프로토타입 · 대한민국 온기 지도 &amp; 현장 QR 명패</span>
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                대한민국 온기 지도 (PosMul Impact Map)
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                당신의 예측 판단력이 전국 어디에 실제 온기로 닿았는지 지도에서 확인하고, 현장 QR 명패에 새겨진 기부자 리스트를 열어보세요.
              </p>
            </div>

            {/* 킬러 토글: 내가 불 밝힌 곳만 보기 */}
            <button
              type="button"
              onClick={() => setOnlyMine((v) => !v)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black border inline-flex items-center gap-2 transition shrink-0 ${
                onlyMine
                  ? "bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/25"
                  : "bg-slate-950/70 text-amber-300 border-amber-400/40 hover:bg-amber-500/15"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {onlyMine
                  ? `★ 내가 불 밝힌 ${myLitPlacesCount}곳만 보는 중 (전체 보기)`
                  : `★ 내가 불 밝힌 장소만 보기 (${myLitPlacesCount}곳)`}
              </span>
            </button>
          </div>

          {/* 3대 뿌듯함 통계 카드 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="rounded-2xl bg-slate-950/70 border border-amber-400/25 p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] text-slate-400">내가 불을 밝힌 장소</div>
                <div className="text-lg font-black text-amber-300 font-mono">
                  {myLitPlacesCount}곳{" "}
                  <span className="text-xs text-slate-500 font-normal">
                    / 전국 {IMPACT_MAP_PLACES.length}곳
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-emerald-400/25 p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
                <Heart className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] text-slate-400">누적 공익 예산 집행</div>
                <div className="text-lg font-black text-emerald-300 font-mono">
                  {totalPmc.toLocaleString()}{" "}
                  <span className="text-xs text-slate-400 font-normal">PMC</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-sky-400/25 p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-300 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] text-slate-400">명패에 등재된 시민</div>
                <div className="text-lg font-black text-sky-300 font-mono">
                  {totalDonors}명{" "}
                  <span className="text-xs text-slate-400 font-normal">참여</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 메인 2단 그리드: 좌측 SVG 지도 / 우측 현장 명패 & 기부자 리스트 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6">
            <KoreaImpactMapSvg
              places={IMPACT_MAP_PLACES}
              selectedPlaceId={selectedPlace.id}
              onSelectPlace={setSelectedPlaceId}
              mapScope={mapScope}
              onChangeScope={handleScopeChange}
              onlyMine={onlyMine}
            />
          </div>

          <div className="lg:col-span-6">
            <PlaceDonorWallPanel
              place={selectedPlace}
              extraDonors={extraDonorsMap[selectedPlace.id] ?? []}
              onAddCheer={handleAddCheer}
            />
          </div>
        </div>

        {/* 하단 안내 */}
        <div className="rounded-2xl bg-[#0c101b] border border-white/[0.06] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              광주 5개구 줌인 버튼으로 동네별 전달 내역을 보거나, 우측 상단{" "}
              <strong className="text-amber-300">[현장 QR 명패 미리보기]</strong>를 눌러 실제 물품 부착 스티커를 확인해 보세요!
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
