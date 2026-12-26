"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Crosshair, Filter, Layers, MapPin, Swords, Users, X } from "lucide-react";
import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import {
  DEFAULT_3LANE_CONFIG,
  resolveMountain3LaneTile,
} from "@/domain/services/mountain-3lane-map.service";
import {
  GATE_SEAL_MAX_STACKS,
  getCityHegemonyRewardSpec,
} from "@/domain/services/cheongyeol-alliance-buildings";
import {
  resolveProvinceZoneAtCoord,
  S1_PROVINCE_REGIONS,
  S1_STRATEGIC_GATES,
  S1_TIER_RADIUS_RATIOS,
} from "@/domain/services/s1-province-map";
import { soundEngine } from "../assets/sound-engine";
import { ATLAS_FILTER_OPTIONS, type AtlasFilterKey } from "../canvas/map-zoom-lod";
import { AtlasResourceFinderCard } from "./AtlasResourceFinderCard";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { WorldAtlasDominanceBar } from "./WorldAtlasDominanceBar";

export { ATLAS_FILTER_OPTIONS, type AtlasFilterKey };
export type AtlasTabId = "HOLY_SITES" | "BATTLE" | "ALLIANCE" | "PERSONAL";
export type AtlasColorMode = "ALLIANCE" | "FACTION";

interface AtlasLandmark {
  readonly id: string;
  readonly key: AtlasFilterKey;
  readonly label: string;
  readonly level: number;
  readonly q: number;
  readonly r: number;
}

interface WorldAtlasModalProps {
  readonly open: boolean;
  readonly mapSize: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

function getFactionColor(player: PlayerEntity | undefined): string {
  if (!player) return "#64748B";
  if (player.factionType === "USER") return "#3B82F6";
  if (player.aiTier === "L2_WARLORD") return "#F59E0B";
  return "#C084FC";
}

/**
 * F-11 ~ F-14: 삼국지: 천하결전 기준 천하지도 전체 화면 모달
 * - 상단 4탭: 성지 / 전투 / 동맹 / 개인
 * - 우측 필터 체크박스 9종: 주부·군부·현성·관문·나루터·부두·선교·산길·요충지
 * - 색상 표시 토글: 동맹 / 진영
 * - 하단 좌표 입력(Q, R) + [이동] 버튼
 */
export function WorldAtlasModal({
  open,
  mapSize,
  tiles,
  cities,
  players,
  alliances,
  activeMarches,
  myPlayer,
  onJumpToCoord,
  onClose,
}: WorldAtlasModalProps) {
  const [tab, setTab] = useState<AtlasTabId>("HOLY_SITES");
  const [colorMode, setColorMode] = useState<AtlasColorMode>("ALLIANCE");
  const [enabledFilters, setEnabledFilters] = useState<Set<AtlasFilterKey>>(
    () => new Set(ATLAS_FILTER_OPTIONS.map((f) => f.key))
  );
  const [coordQ, setCoordQ] = useState<string>(String(myPlayer?.homeQ ?? Math.floor(mapSize / 2)));
  const [coordR, setCoordR] = useState<string>(String(myPlayer?.homeR ?? Math.floor(mapSize / 2)));
  const [pioneerGuideOpen, setPioneerGuideOpen] = useState<boolean>(false);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const alliancesById = useMemo(() => new Map(alliances.map((a) => [a.id, a])), [alliances]);

  // 9종 필터에 매핑되는 전체 월드 거점 산출 (성채 + 지형 기반 관문·나루터·부두·선교·산길·요충지)
  const landmarks = useMemo<ReadonlyArray<AtlasLandmark>>(() => {
    const list: AtlasLandmark[] = [];
    for (const c of cities) {
      const key: AtlasFilterKey =
        c.tier === 1 ? "PROVINCE_CAPITAL" : c.tier === 2 ? "COMMANDERY" : "COUNTY";
      const level = c.tier === 1 ? 10 : c.tier === 2 ? 7 : 5;
      list.push({ id: `city-${c.id}`, key, label: c.name, level, q: c.centerQ, r: c.centerR });
    }
    const passTiles = tiles.filter((t) => t.terrain === "PASS").slice(0, 6);
    passTiles.forEach((t, i) =>
      list.push({ id: `pass-${t.q}-${t.r}`, key: "PASS", label: `관문 ${i + 1}`, level: 6, q: t.q, r: t.r })
    );
    const riverTiles = tiles.filter((t) => t.terrain === "RIVER");
    if (riverTiles.length > 0) {
      const tFerry = riverTiles[Math.floor(riverTiles.length * 0.25)]!;
      const tPier = riverTiles[Math.floor(riverTiles.length * 0.55)]!;
      const tBridge = riverTiles[Math.floor(riverTiles.length * 0.8)]!;
      list.push({ id: "ferry-1", key: "FERRY", label: "황하 나루터", level: 4, q: tFerry.q, r: tFerry.r });
      list.push({ id: "pier-1", key: "PIER", label: "적벽 부두", level: 5, q: tPier.q, r: tPier.r });
      list.push({ id: "bridge-1", key: "BRIDGE", label: "장판 선교", level: 5, q: tBridge.q, r: tBridge.r });
    }
    const mtnTiles = tiles.filter((t) => t.terrain === "MOUNTAIN");
    if (mtnTiles.length > 0) {
      const tm = mtnTiles[Math.floor(mtnTiles.length * 0.4)]!;
      list.push({ id: "mtn-1", key: "MOUNTAIN_PASS", label: "진령 산길", level: 4, q: tm.q, r: tm.r });
    }
    const mid = Math.floor(mapSize / 2);
    list.push({ id: "hub-1", key: "STRATEGIC_HUB", label: "중원 요충지", level: 8, q: mid, r: mid });
    return list;
  }, [cities, tiles, mapSize]);

  const toggleFilter = (k: AtlasFilterKey) => {
    soundEngine.playClick();
    setEnabledFilters((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const handleMoveToCoord = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = Math.max(0, Math.min(mapSize - 1, Math.round(Number(coordQ) || 0)));
    const r = Math.max(0, Math.min(mapSize - 1, Math.round(Number(coordR) || 0)));
    soundEngine.playClick();
    onJumpToCoord(q, r);
    onClose();
  };

  // P3.5: 전체 120×120 천하지도 결정론적 지형 캔버스 렌더링 (카메라 AOI 청크 밖 검은 빈 공간 제거)
  const atlasCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = atlasCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const safeSize = Math.max(20, Math.round(mapSize));
    const cellPx = 3;
    canvas.width = safeSize * cellPx;
    canvas.height = safeSize * cellPx;

    const cfg = { ...DEFAULT_3LANE_CONFIG, mapSize: safeSize };
    const tileByKey = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));

    for (let r = 0; r < safeSize; r++) {
      for (let q = 0; q < safeSize; q++) {
        const live = tileByKey.get(`${q},${r}`);
        const sparse = resolveMountain3LaneTile(q, r, cfg);
        const terrain = live?.terrain ?? sparse.terrain;
        let fill = "#25402C";

        if (terrain === "MOUNTAIN") {
          const ridgeShade = (q * 13 + r * 7) % 3;
          fill = ridgeShade === 0 ? "#4D483F" : ridgeShade === 1 ? "#5D574C" : "#3E3B34";
        } else if (terrain === "RIVER") {
          fill = "#1B5678";
        } else if (terrain === "CITY") {
          fill = "#8F632C";
        } else if (live?.ownerPlayerId) {
          const owner = playersById.get(live.ownerPlayerId);
          const ally = owner?.allianceId ? alliancesById.get(owner.allianceId) : null;
          const isMine = myPlayer && live.ownerPlayerId === myPlayer.id;
          if (tab === "PERSONAL") {
            fill = isMine ? "#38BDF8" : "#25382E";
          } else if (colorMode === "ALLIANCE") {
            fill = ally?.bannerColor ?? owner?.colorHex ?? "#64748B";
          } else {
            fill = getFactionColor(owner);
          }
        } else if (sparse.lane === "CORE") {
          fill = "#38633C";
        } else if (sparse.lane === "TOP" || sparse.lane === "MID" || sparse.lane === "BOT") {
          fill = terrain === "FOREST" ? "#274D32" : terrain === "FARM" ? "#3D6938" : "#315B37";
        } else if (sparse.lane === "ROAM_PASS") {
          fill = "#6A5D41";
        } else if (terrain === "FOREST") {
          fill = "#1F3B27";
        } else if (terrain === "IRON") {
          fill = "#3F4952";
        } else if (terrain === "QUARRY") {
          fill = "#4F493E";
        }

        ctx.fillStyle = fill;
        ctx.fillRect(q * cellPx, r * cellPx, cellPx, cellPx);
      }
    }

    // 성채 세력권 소프트 하이라이트 (전역 세력 판도 가독성 강화)
    for (const c of cities) {
      if (!c.ownerPlayerId && !c.ownerAllianceId) continue;
      const owner = c.ownerPlayerId ? playersById.get(c.ownerPlayerId) : undefined;
      const ally = c.ownerAllianceId ? alliancesById.get(c.ownerAllianceId) : null;
      const isMine = Boolean(myPlayer && c.ownerPlayerId === myPlayer.id);
      const color =
        tab === "PERSONAL"
          ? isMine
            ? "rgba(56, 189, 248, 0.35)"
            : "rgba(148, 163, 184, 0.16)"
          : colorMode === "ALLIANCE"
            ? `${ally?.bannerColor ?? owner?.colorHex ?? "#64748B"}44`
            : `${getFactionColor(owner)}44`;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc((c.centerQ + 0.5) * cellPx, (c.centerR + 0.5) * cellPx, 4.5 * cellPx, 0, Math.PI * 2);
      ctx.fill();
    }

    // 《삼국지: 천하결전》 S1 3계층 10주(시작 6주 → 자원 3주 → 사예·낙양) 구역 틴트 및 경계선 오버레이
    const cx = (safeSize / 2) * cellPx;
    const cy = (safeSize / 2) * cellPx;
    const halfPx = (safeSize / 2) * cellPx;
    const resRadius = halfPx * S1_TIER_RADIUS_RATIOS.RESOURCE;
    const coreRadius = halfPx * S1_TIER_RADIUS_RATIOS.SILI_CORE;

    // 1) 자원 3주(에메랄드 틴트) · 사예 핵심(황금 틴트) 동심원 구역 음영
    ctx.save();
    ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
    ctx.beginPath();
    ctx.arc(cx, cy, resRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(251, 191, 36, 0.22)";
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    // 2) 외곽 시작 6주 방사형 주 경계선 (60도 간격) & 자원 3주 방사형 경계선 (120도 간격)
    ctx.strokeStyle = "rgba(226, 232, 240, 0.28)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    for (const deg of [30, 90, 150, 210, 270, 330]) {
      const rad = ((deg - 90) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * resRadius, cy + Math.sin(rad) * resRadius);
      ctx.lineTo(cx + Math.cos(rad) * halfPx * 1.45, cy + Math.sin(rad) * halfPx * 1.45);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(52, 211, 153, 0.52)";
    for (const deg of [0, 120, 240]) {
      const rad = ((deg - 90) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * coreRadius, cy + Math.sin(rad) * coreRadius);
      ctx.lineTo(cx + Math.cos(rad) * resRadius, cy + Math.sin(rad) * resRadius);
      ctx.stroke();
    }

    // 3) 동심원 경계선 (자원 3주 0.54R · 사예 핵심 0.24R)
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(52, 211, 153, 0.78)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, resRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(251, 191, 36, 0.92)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }, [open, mapSize, tiles, cities, playersById, alliancesById, myPlayer, tab, colorMode]);

  if (!open) return null;

  const filterMetaByKey = new Map(ATLAS_FILTER_OPTIONS.map((f) => [f.key, f]));
  const visibleLandmarks = landmarks.filter((lm) => enabledFilters.has(lm.key));

  return (
    <div className="fixed inset-0 z-[72] flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37] bg-[#0F151E]/98 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
        {/* 상단 수묵 지형도 헤더 + 4탭(성지 / 전투 / 동맹 / 개인) */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/atlas-scroll-bg.jpg')" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#0B101B]/76 via-[#121928]/38 to-[#1A1410]/68 px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-[#FACC15]" />
              <h2 className="font-serif text-sm font-black text-[#FEF08A] drop-shadow">천하지도</h2>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: "HOLY_SITES", label: "성지" },
                  { id: "BATTLE", label: "전투" },
                  { id: "ALLIANCE", label: "동맹" },
                  { id: "PERSONAL", label: "개인" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab(t.id);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-black transition ${
                    tab === t.id
                      ? "tactics-btn-gold"
                      : "border border-slate-600/70 bg-slate-900/80 text-slate-300 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* F-13: 색상 표시 토글 (동맹 / 진영) */}
            <div className="flex items-center gap-1 rounded border border-slate-600/75 bg-slate-950/85 p-0.5 text-[10.5px]">
              <Layers className="ml-1 h-3 w-3 text-amber-300" />
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setColorMode("ALLIANCE");
                }}
                className={`rounded px-2 py-0.5 font-black transition ${
                  colorMode === "ALLIANCE"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                동맹
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setColorMode("FACTION");
                }}
                className={`rounded px-2 py-0.5 font-black transition ${
                  colorMode === "FACTION"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                진영
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setPioneerGuideOpen(true);
              }}
              className="rounded border border-emerald-400/60 bg-emerald-950/80 px-2 py-1 text-[10.5px] font-black text-emerald-100 transition hover:bg-emerald-900"
            >
              📊 개척표
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="천하지도 닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          </div>
        </div>
        <CombatGlossaryDrawer
          open={pioneerGuideOpen}
          defaultTab="PIONEER"
          onClose={() => setPioneerGuideOpen(false)}
        />

        {/* 중앙 본문: 좌측 전체 지도 + 우측 9종 필터 체크박스 */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-[1fr_210px]">
          {/* 인터랙티브 전체 지도 (SVG 40x40 영역) */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-[4px] border border-[#BDA06E]/45 bg-[#121C18] p-2">
            <WorldAtlasDominanceBar
              cities={cities}
              alliances={alliances}
              players={players}
              activeMarches={activeMarches}
              onJumpToCoord={onJumpToCoord}
              onClose={onClose}
            />
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span className="font-bold text-amber-200">
                {tab === "HOLY_SITES"
                  ? "성지 보기: 성채 아이콘 · 레벨 숫자 · 거점 위치"
                  : tab === "BATTLE"
                    ? `전투 보기: 활성 행군·교전 ${activeMarches.length}건`
                    : tab === "ALLIANCE"
                      ? `동맹 보기: ${alliances.length}개 연맹 영토 분포`
                      : `개인 보기: 본성 (${myPlayer?.homeQ ?? 0}, ${myPlayer?.homeR ?? 0}) · 내 영지 강조`}
              </span>
              <span className="font-mono text-[10px] text-slate-300">
                색상 기준: {colorMode === "ALLIANCE" ? "동맹 색상" : "진영(세력) 색상"} · 클릭 시 이동
              </span>
            </div>

            <div className="relative aspect-[16/10] w-full overflow-hidden rounded border border-[#BDA06E]/55 bg-[#1B2D22]">
              {/* 전체 120×120 결정론적 대륙 지형 캔버스 */}
              <canvas
                ref={atlasCanvasRef}
                data-testid="world-atlas-terrain-canvas"
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              {/* 벡터 오버레이: 행군선 · 거점/성채 · 내 본성 · 클릭 이동 */}
              <svg
                viewBox={`0 0 ${mapSize} ${mapSize}`}
                preserveAspectRatio="none"
                className="relative z-10 h-full w-full cursor-crosshair select-none"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const q = Math.max(0, Math.min(mapSize - 1, Math.floor(((e.clientX - rect.left) / rect.width) * mapSize)));
                  const r = Math.max(0, Math.min(mapSize - 1, Math.floor(((e.clientY - rect.top) / rect.height) * mapSize)));
                  setCoordQ(String(q));
                  setCoordR(String(r));
                  soundEngine.playClick();
                  onJumpToCoord(q, r);
                  onClose();
                }}
              >
                {/* 전투 탭: 활성 행군 경로선(굵은 선) */}
                {tab === "BATTLE" &&
                  activeMarches.map((m) => (
                    <g key={m.id}>
                      <line
                        x1={m.originQ + 0.5}
                        y1={m.originR + 0.5}
                        x2={m.targetQ + 0.5}
                        y2={m.targetR + 0.5}
                        stroke={myPlayer && m.playerId === myPlayer.id ? "#60A5FA" : "#F43F5E"}
                        strokeWidth={0.45}
                        strokeOpacity={0.9}
                      />
                      <circle
                        cx={m.targetQ + 0.5}
                        cy={m.targetR + 0.5}
                        r={0.75}
                        fill="#FACC15"
                      />
                    </g>
                  ))}

                {/* 필터 체크된 거점/성채 아이콘 + 레벨 숫자 */}
                {visibleLandmarks.map((lm) => {
                  const meta = filterMetaByKey.get(lm.key);
                  const isMajor = lm.key === "PROVINCE_CAPITAL" || lm.key === "COMMANDERY";
                  return (
                    <g key={lm.id}>
                      <circle
                        cx={lm.q + 0.5}
                        cy={lm.r + 0.5}
                        r={isMajor ? 1.35 : 0.9}
                        fill="#0F172A"
                        stroke={meta?.colorHex ?? "#FACC15"}
                        strokeWidth={0.32}
                      />
                      <text
                        x={lm.q + 0.5}
                        y={lm.r + 0.82}
                        textAnchor="middle"
                        fontSize={isMajor ? 1.2 : 0.95}
                        fontWeight="bold"
                        fill={meta?.colorHex ?? "#FEF08A"}
                      >
                        {lm.level}
                      </text>
                    </g>
                  );
                })}

                {/* 《삼국지: 천하결전》 S1 9대 전략 관문 (Lv.11 시작↔자원 / Lv.16 자원↔사예 다이아몬드) */}
                {S1_STRATEGIC_GATES.map((gate) => {
                  const gq = gate.ratioQ * mapSize;
                  const gr = gate.ratioR * mapSize;
                  const d = gate.level === 16 ? 2.1 : 1.55;
                  return (
                    <g key={gate.id}>
                      <polygon
                        points={`${gq},${gr - d} ${gq + d},${gr} ${gq},${gr + d} ${gq - d},${gr}`}
                        fill={gate.level === 16 ? "#F59E0B" : "#FCD34D"}
                        stroke="#0F172A"
                        strokeWidth={0.35}
                      />
                      <text
                        x={gq}
                        y={gr + d + 2.1}
                        textAnchor="middle"
                        fontSize={2.05}
                        fontWeight="bold"
                        fill="#FEF08A"
                        stroke="#090D14"
                        strokeWidth={0.45}
                        paintOrder="stroke"
                      >
                        {gate.name}({gate.level})
                      </text>
                    </g>
                  );
                })}

                {/* 《삼국지: 천하결전》 S1 10주 주명 & 주부(낙양 Lv.20 등) 라벨 오버레이 */}
                {S1_PROVINCE_REGIONS.map((region) => {
                  const rq = region.centerRatioQ * mapSize;
                  const rr = region.centerRatioR * mapSize;
                  const isCore = region.tier === "SILI_CORE";
                  const isRes = region.tier === "RESOURCE";
                  return (
                    <g key={region.id}>
                      {isCore && (
                        <circle
                          cx={rq}
                          cy={rr}
                          r={3.1}
                          fill="rgba(251,191,36,0.28)"
                          stroke="#FACC15"
                          strokeWidth={0.55}
                        />
                      )}
                      <text
                        x={rq}
                        y={rr - 0.3}
                        textAnchor="middle"
                        fontSize={isCore ? 4.2 : isRes ? 3.3 : 3.0}
                        fontWeight="900"
                        fill={isCore ? "#FEF08A" : isRes ? "#6EE7B7" : "#E2E8F0"}
                        stroke="#090D14"
                        strokeWidth={0.75}
                        paintOrder="stroke"
                      >
                        {region.name}
                      </text>
                      <text
                        x={rq}
                        y={rr + 2.5}
                        textAnchor="middle"
                        fontSize={isCore ? 2.4 : 2.0}
                        fontWeight="700"
                        fill={isCore ? "#FDE68A" : "#CBD5E1"}
                        stroke="#090D14"
                        strokeWidth={0.5}
                        paintOrder="stroke"
                      >
                        {region.capitalName} Lv.{region.capitalLevel}
                      </text>
                    </g>
                  );
                })}

                {/* 내 본성 위치 마커 */}
                {myPlayer && (
                  <g>
                    <circle
                      cx={myPlayer.homeQ + 0.5}
                      cy={myPlayer.homeR + 0.5}
                      r={1.8}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth={0.45}
                    />
                    <circle
                      cx={myPlayer.homeQ + 0.5}
                      cy={myPlayer.homeR + 0.5}
                      r={0.65}
                      fill="#FFFFFF"
                    />
                  </g>
                )}
              </svg>
            </div>

            {/* 《삼국지: 천하결전》 S1 10주 주부 & 핵심 관문 원클릭 점프 바 */}
            <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
              {S1_PROVINCE_REGIONS.slice(0, 4).map((reg) => {
                const q = Math.round(reg.centerRatioQ * mapSize);
                const r = Math.round(reg.centerRatioR * mapSize);
                const spec = getCityHegemonyRewardSpec(reg.capitalLevel, reg.tier === "SILI_CORE");
                return (
                  <button
                    key={reg.id}
                    type="button"
                    title={`${spec.tierLabel} · 패업 +${spec.hegemonyPoints}점 · 패업 정원 +${spec.hegemonySlots}명 · 입주 상한 ${spec.maxResidents}명`}
                    onClick={() => {
                      soundEngine.playClick();
                      onJumpToCoord(q, r);
                      onClose();
                    }}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-bold ${
                      reg.tier === "SILI_CORE"
                        ? "border-amber-300 bg-amber-900/65 text-amber-100 hover:bg-amber-800/75"
                        : "border-emerald-400/50 bg-emerald-950/55 text-emerald-200 hover:bg-emerald-900/65"
                    }`}
                  >
                    <MapPin className="h-2.5 w-2.5" />
                    <span>{reg.name}·{reg.capitalName} Lv.{reg.capitalLevel}</span>
                    <span className="rounded bg-black/35 px-1 font-mono text-[9px] text-amber-200">
                      패업+{spec.hegemonyPoints}
                    </span>
                  </button>
                );
              })}
              {S1_STRATEGIC_GATES.filter((g) => g.level === 16).map((gate) => {
                const q = Math.round(gate.ratioQ * mapSize);
                const r = Math.round(gate.ratioR * mapSize);
                return (
                  <button
                    key={gate.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onJumpToCoord(q, r);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-950/45 px-2 py-0.5 font-bold text-amber-200 hover:bg-amber-900/60"
                  >
                    ◆ {gate.name} Lv.{gate.level}
                  </button>
                );
              })}
              {myPlayer && (
                <span className="ml-auto self-center font-mono text-[9.5px] text-sky-300">
                  내 본성 소속: {resolveProvinceZoneAtCoord(myPlayer.homeQ, myPlayer.homeR, mapSize).region.name}
                </span>
              )}
            </div>
          </div>

          {/* F-12: 우측 필터 체크박스 9종 (주부·군부·현성·관문·나루터·부두·선교·산길·요충지) */}
          <aside className="flex flex-col justify-between rounded-[4px] border border-slate-700/80 bg-[#141B25] p-3">
            <div>
              <div className="mb-2 flex items-center justify-between border-b border-slate-700/70 pb-1.5">
                <span className="flex items-center gap-1 text-xs font-black text-[#F0D395]">
                  <Filter className="h-3.5 w-3.5" />
                  거점 필터 (9종)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    if (enabledFilters.size === ATLAS_FILTER_OPTIONS.length) {
                      setEnabledFilters(new Set());
                    } else {
                      setEnabledFilters(new Set(ATLAS_FILTER_OPTIONS.map((f) => f.key)));
                    }
                  }}
                  className="text-[10px] font-bold text-sky-300 hover:text-white"
                >
                  {enabledFilters.size === ATLAS_FILTER_OPTIONS.length ? "전체 해제" : "전체 선택"}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
                {ATLAS_FILTER_OPTIONS.map((opt) => {
                  const checked = enabledFilters.has(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex cursor-pointer items-center justify-between rounded border px-2 py-1.5 text-[11px] transition ${
                        checked
                          ? "border-amber-400/55 bg-amber-950/30 text-white"
                          : "border-slate-700/70 bg-slate-900/60 text-slate-400"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-bold">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFilter(opt.key)}
                          className="h-3.5 w-3.5 accent-amber-400"
                        />
                        <span>{opt.icon}</span>
                        <span>{opt.label}</span>
                      </span>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: opt.colorHex }}
                      />
                    </label>
                  );
                })}
              </div>
              <AtlasResourceFinderCard
                tiles={tiles}
                myPlayer={myPlayer}
                mapSize={mapSize}
                onJumpToCoord={onJumpToCoord}
                onClose={onClose}
              />
            </div>

            <div className="mt-3 space-y-1.5 border-t border-slate-700/70 pt-2 text-[10px] text-slate-400">
              <p className="flex items-center gap-1 text-slate-200">
                <Users className="h-3 w-3 text-emerald-300" />
                표시 거점: <strong className="text-amber-300">{visibleLandmarks.length}</strong>곳
              </p>
              <p className="flex items-center gap-1">
                <Swords className="h-3 w-3 text-rose-300" />
                활성 행군: {activeMarches.length}건
              </p>
              <div className="rounded border border-amber-400/35 bg-[#101620] p-2 text-[9.5px] leading-snug text-slate-300">
                <p className="font-black text-[#F3D185]">S1 패업·관문 봉인 (#983)</p>
                <p className="mt-0.5">
                  낙양 Lv.20: <strong className="text-amber-200">패업 +240 · 정원 +30 · 입주 60</strong>
                </p>
                <p>
                  자원주 주부: <strong className="text-emerald-200">패업 +150 · 정원 +20 · 입주 40</strong>
                </p>
                <p className="text-slate-400">
                  관문 봉인층: 초기 {GATE_SEAL_MAX_STACKS}스택 (+10%/스택 · 매일 13:00 -1)
                </p>
              </div>
            </div>
          </aside>
        </div>

        {/* F-14: 하단 좌표 입력(Q, R) + [이동] 버튼 */}
        <form
          onSubmit={handleMoveToCoord}
          className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/35 bg-[#161E29] px-3.5 py-2.5"
        >
          <div className="flex items-center gap-2 text-xs">
            <Crosshair className="h-4 w-4 text-amber-300" />
            <span className="font-bold text-slate-200">좌표 이동:</span>
            <label className="flex items-center gap-1 font-mono text-[11px] text-slate-300">
              X
              <input
                type="number"
                min={0}
                max={mapSize - 1}
                value={coordQ}
                onChange={(e) => setCoordQ(e.target.value)}
                className="w-16 rounded border border-slate-600 bg-[#0D131C] px-2 py-1 text-center font-mono text-xs text-white focus:border-[#FACC15] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1 font-mono text-[11px] text-slate-300">
              Y
              <input
                type="number"
                min={0}
                max={mapSize - 1}
                value={coordR}
                onChange={(e) => setCoordR(e.target.value)}
                className="w-16 rounded border border-slate-600 bg-[#0D131C] px-2 py-1 text-center font-mono text-xs text-white focus:border-[#FACC15] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="tactics-btn-gold rounded px-3.5 py-1 text-xs font-black"
            >
              이동
            </button>
          </div>
          <span className="text-[10.5px] text-slate-400">
            범위: 0 ~ {mapSize - 1} · 지도 클릭 또는 좌표 입력으로 즉시 활공 이동
          </span>
        </form>
      </div>
    </div>
  );
}
