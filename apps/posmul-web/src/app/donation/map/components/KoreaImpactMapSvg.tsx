"use client";

import React from "react";
import { MapPin, Sparkles, ZoomIn, Globe } from "lucide-react";
import type { ImpactPlaceItem } from "../data/impact-map-samples";

interface KoreaImpactMapSvgProps {
  places: ImpactPlaceItem[];
  selectedPlaceId: string;
  onSelectPlace: (id: string) => void;
  mapScope: "korea" | "gwangju";
  onChangeScope: (scope: "korea" | "gwangju") => void;
  onlyMine: boolean;
}

export function KoreaImpactMapSvg({
  places,
  selectedPlaceId,
  onSelectPlace,
  mapScope,
  onChangeScope,
  onlyMine,
}: KoreaImpactMapSvgProps) {
  const visiblePlaces = places.filter((p) => {
    if (mapScope === "gwangju" && !p.gwangjuPos) return false;
    return true;
  });

  return (
    <div className="rounded-3xl bg-gradient-to-b from-[#0c1324] via-[#090f1d] to-[#070b14] border border-white/[0.09] p-4 sm:p-5 shadow-2xl space-y-4">
      {/* 상단 지도 컨트롤 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => onChangeScope("korea")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
              mapScope === "korea"
                ? "bg-amber-400 text-slate-950 font-black"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>대한민국 전국</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeScope("gwangju")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
              mapScope === "gwangju"
                ? "bg-emerald-400 text-slate-950 font-black"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>광주 5개구 줌인</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
            <span>내가 불 밝힌 곳</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span>전달 완료</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
            <span>펀딩 중</span>
          </span>
        </div>
      </div>

      {/* SVG 지도 캔버스 */}
      <div className="relative rounded-2xl bg-[#060a13] border border-white/[0.06] overflow-hidden flex items-center justify-center min-h-[430px] sm:min-h-[490px]">
        {/* 은은한 밤하늘 별빛 배경 그리드 */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(148,163,184,0.35) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />

        {mapScope === "korea" ? (
          <svg
            viewBox="0 0 420 520"
            className="w-full max-w-[400px] h-auto select-none relative z-10"
          >
            <defs>
              <radialGradient id="warmGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="koreaLand" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#17233a" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>

            {/* 대한민국 본토 스타일화 실루엣 */}
            <path
              d="M 150 58 L 210 52 L 260 72 L 296 128 L 320 198 L 336 276 L 334 345 L 306 392 L 252 406 L 198 416 L 146 422 L 106 410 L 96 364 L 102 308 L 96 248 L 114 198 L 106 146 L 130 98 Z"
              fill="url(#koreaLand)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* 제주도 */}
            <ellipse
              cx="148"
              cy="474"
              rx="34"
              ry="14"
              fill="url(#koreaLand)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1.8"
            />
            {/* 울릉도 */}
            <circle
              cx="374"
              cy="194"
              r="6"
              fill="url(#koreaLand)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1.5"
            />

            {/* 권역 라벨 (은은하게) */}
            <text x="158" y="124" fill="#64748b" fontSize="10" fontWeight="700" textAnchor="middle">
              서울·경기
            </text>
            <text x="256" y="138" fill="#475569" fontSize="10" fontWeight="700" textAnchor="middle">
              강원
            </text>
            <text x="184" y="244" fill="#64748b" fontSize="10" fontWeight="700" textAnchor="middle">
              충청·대전
            </text>
            <text x="276" y="274" fill="#475569" fontSize="10" fontWeight="700" textAnchor="middle">
              경북·대구
            </text>
            <text x="128" y="346" fill="#34d399" fontSize="11" fontWeight="900" textAnchor="middle">
              ★ 광주·전남
            </text>
            <text x="294" y="356" fill="#64748b" fontSize="10" fontWeight="700" textAnchor="middle">
              부산·경남
            </text>
            <text x="148" y="478" fill="#475569" fontSize="9" fontWeight="700" textAnchor="middle">
              제주
            </text>

            {/* 광주 5개구 온기 집중 글로우 */}
            <circle cx="126" cy="374" r="36" fill="url(#warmGlow)" className="pointer-events-none" />

            {/* 각 기부 장소 핀 */}
            {visiblePlaces.map((place) => {
              const isMine = place.myContributionPmc > 0;
              const isSelected = place.id === selectedPlaceId;
              const dimmed = onlyMine && !isMine;
              const pinColor = isMine
                ? "#fbbf24"
                : place.status === "DELIVERED"
                ? "#34d399"
                : "#38bdf8";

              return (
                <g
                  key={place.id}
                  onClick={() => onSelectPlace(place.id)}
                  className="cursor-pointer transition-opacity"
                  style={{ opacity: dimmed ? 0.2 : 1 }}
                >
                  {isSelected && (
                    <circle
                      cx={place.koreaPos.x}
                      cy={place.koreaPos.y}
                      r="17"
                      fill="none"
                      stroke={pinColor}
                      strokeWidth="2"
                      strokeDasharray="3 3"
                    />
                  )}
                  <circle
                    cx={place.koreaPos.x}
                    cy={place.koreaPos.y}
                    r={isSelected ? 10 : isMine ? 8.5 : 7}
                    fill={pinColor}
                    fillOpacity="0.25"
                  />
                  <circle
                    cx={place.koreaPos.x}
                    cy={place.koreaPos.y}
                    r={isSelected ? 6 : 4.5}
                    fill={pinColor}
                    stroke="#070b14"
                    strokeWidth="1.8"
                  />
                  {isSelected && (
                    <text
                      x={place.koreaPos.x}
                      y={place.koreaPos.y - 14}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="10"
                      fontWeight="900"
                    >
                      {place.sigungu} ({place.donorCount}명)
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        ) : (
          /* 광주 5개구 확대 실험실 지도 */
          <svg
            viewBox="0 0 420 340"
            className="w-full max-w-[440px] h-auto select-none relative z-10"
          >
            {/* 광산구 */}
            <path
              d="M 45 140 L 145 75 L 182 148 L 155 230 L 62 225 Z"
              fill="#111d33"
              stroke="rgba(52, 211, 153, 0.35)"
              strokeWidth="1.8"
            />
            <text x="106" y="130" fill="#64748b" fontSize="12" fontWeight="800" textAnchor="middle">
              광산구
            </text>

            {/* 북구 */}
            <path
              d="M 145 75 L 275 45 L 348 115 L 285 168 L 182 148 Z"
              fill="#13213a"
              stroke="rgba(52, 211, 153, 0.35)"
              strokeWidth="1.8"
            />
            <text x="256" y="96" fill="#64748b" fontSize="12" fontWeight="800" textAnchor="middle">
              북구
            </text>

            {/* 서구 */}
            <path
              d="M 155 230 L 182 148 L 245 162 L 230 228 Z"
              fill="#152542"
              stroke="rgba(52, 211, 153, 0.35)"
              strokeWidth="1.8"
            />
            <text x="196" y="170" fill="#64748b" fontSize="12" fontWeight="800" textAnchor="middle">
              서구
            </text>

            {/* 동구 */}
            <path
              d="M 245 162 L 285 168 L 352 190 L 325 268 L 248 242 Z"
              fill="#172848"
              stroke="rgba(251, 191, 36, 0.45)"
              strokeWidth="2"
            />
            <text x="296" y="188" fill="#fbbf24" fontSize="12" fontWeight="900" textAnchor="middle">
              동구
            </text>

            {/* 남구 */}
            <path
              d="M 155 230 L 230 228 L 248 242 L 285 298 L 168 302 Z"
              fill="#122038"
              stroke="rgba(52, 211, 153, 0.35)"
              strokeWidth="1.8"
            />
            <text x="218" y="286" fill="#64748b" fontSize="12" fontWeight="800" textAnchor="middle">
              남구
            </text>

            {/* 광주 5개구 핀 */}
            {visiblePlaces.map((place) => {
              if (!place.gwangjuPos) return null;
              const isMine = place.myContributionPmc > 0;
              const isSelected = place.id === selectedPlaceId;
              const dimmed = onlyMine && !isMine;
              const pinColor = isMine
                ? "#fbbf24"
                : place.status === "DELIVERED"
                ? "#34d399"
                : "#38bdf8";

              return (
                <g
                  key={place.id}
                  onClick={() => onSelectPlace(place.id)}
                  className="cursor-pointer transition-opacity"
                  style={{ opacity: dimmed ? 0.2 : 1 }}
                >
                  {isSelected && (
                    <circle
                      cx={place.gwangjuPos.x}
                      cy={place.gwangjuPos.y}
                      r="20"
                      fill="none"
                      stroke={pinColor}
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle
                    cx={place.gwangjuPos.x}
                    cy={place.gwangjuPos.y}
                    r={isSelected ? 12 : 9}
                    fill={pinColor}
                    fillOpacity="0.28"
                  />
                  <circle
                    cx={place.gwangjuPos.x}
                    cy={place.gwangjuPos.y}
                    r={isSelected ? 6.5 : 5}
                    fill={pinColor}
                    stroke="#060a13"
                    strokeWidth="2"
                  />
                  <text
                    x={place.gwangjuPos.x}
                    y={place.gwangjuPos.y + 20}
                    textAnchor="middle"
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize="10.5"
                    fontWeight="800"
                  >
                    {place.dong} ({place.donorCount}명)
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* 하단 빠른 선택 칩 */}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex gap-1.5 overflow-x-auto no-scrollbar">
          {visiblePlaces.map((p) => {
            const isSelected = p.id === selectedPlaceId;
            const isMine = p.myContributionPmc > 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlace(p.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition inline-flex items-center gap-1 ${
                  isSelected
                    ? "bg-amber-400 text-slate-950 border-amber-300 font-black shadow-md"
                    : "bg-slate-950/90 text-slate-300 border-white/10 hover:border-white/30"
                }`}
              >
                <MapPin className="w-3 h-3" />
                <span>
                  {p.sigungu} {p.dong}
                </span>
                {isMine && <Sparkles className="w-3 h-3 text-amber-500" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
