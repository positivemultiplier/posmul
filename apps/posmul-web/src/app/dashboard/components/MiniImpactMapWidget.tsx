"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MapPin, Sparkles, ArrowUpRight, PackageCheck, QrCode } from "lucide-react";
import { IMPACT_MAP_PLACES } from "../../donation/map/data/impact-map-samples";
import { KoreaImpactMapSvg } from "../../donation/map/components/KoreaImpactMapSvg";

export function MiniImpactMapWidget() {
  const myPlaces = IMPACT_MAP_PLACES.filter((p) => p.myContributionPmc > 0);
  const [mapScope, setMapScope] = useState<"korea" | "gwangju">("korea");
  const [onlyMine, setOnlyMine] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(
    myPlaces[0]?.id ?? IMPACT_MAP_PLACES[0].id
  );

  const selected =
    IMPACT_MAP_PLACES.find((p) => p.id === selectedId) ?? IMPACT_MAP_PLACES[0];

  const handleScopeChange = (scope: "korea" | "gwangju") => {
    setMapScope(scope);
    if (scope === "gwangju" && !selected.gwangjuPos) {
      const gj =
        myPlaces.find((p) => Boolean(p.gwangjuPos)) ??
        IMPACT_MAP_PLACES.find((p) => Boolean(p.gwangjuPos));
      if (gj) setSelectedId(gj.id);
    }
  };

  return (
    <div className="rounded-3xl bg-[#0c111d] border border-amber-400/25 p-5 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-black inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>나의 온기 발자취 지도</span>
            </span>
            <span className="text-xs font-bold text-slate-300">
              내가 불 밝힌 {myPlaces.length}곳
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            내 예측 판단력으로 모은 PMC가 실제 전달된 대한민국 현장을 확인하세요.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
              onlyMine
                ? "bg-amber-400 text-slate-950 border-amber-300 font-black"
                : "bg-slate-900 text-slate-300 border-white/10 hover:text-white"
            }`}
          >
            {onlyMine ? "내 장소만 보기 ON" : "전체 보기 중"}
          </button>
          <Link
            href="/donation/map"
            className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[11px] font-black inline-flex items-center gap-1 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>전체 지도 · QR 명패</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <KoreaImpactMapSvg
        places={IMPACT_MAP_PLACES}
        selectedPlaceId={selected.id}
        onSelectPlace={setSelectedId}
        mapScope={mapScope}
        onChangeScope={handleScopeChange}
        onlyMine={onlyMine}
      />

      {/* 선택된 장소 미니 명패 요약 */}
      <div className="rounded-2xl bg-slate-950/80 border border-white/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-black text-white">
            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{selected.name}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
            <PackageCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{selected.deliveredItems[0]}</span>
          </div>
          <p className="text-[11px] text-slate-400 line-clamp-1">
            &ldquo;{selected.thankYouNote}&rdquo;
          </p>
        </div>
        <div className="flex sm:flex-col items-end justify-between gap-1 shrink-0">
          {selected.myContributionPmc > 0 ? (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-[11px] font-black">
              내 지정 {selected.myContributionPmc.toLocaleString()} PMC
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">
              시민 {selected.donorCount}명 참여
            </span>
          )}
          <Link
            href="/donation/map"
            className="text-[11px] font-bold text-sky-400 hover:underline"
          >
            기부자 명패 자세히 보기 →
          </Link>
        </div>
      </div>
    </div>
  );
}
