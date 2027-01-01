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
  getCheonhaS1Gates,
  resolveCheonhaS1Tile,
} from "@/domain/services/cheonha-s1-world.service";
import { buildServerChronicleEvents } from "@/domain/services/cheonha-official-guide-policy";
import { getGateSealStageMeta } from "@/domain/services/city-siege-policy";
import { S1_PROVINCE_REGIONS } from "@/domain/services/s1-province-map";
import { soundEngine } from "../assets/sound-engine";
import {
  describeCheonhaZoneAtCoord,
  getIsoDiamondCorners,
  projectIsoMapCoord,
  unprojectIsoMapCoord,
  type IsoProjectionViewport,
} from "../canvas/iso-minimap-projection";
import { ATLAS_FILTER_OPTIONS, type AtlasFilterKey } from "../canvas/map-zoom-lod";
import { AtlasResourceFinderCard } from "./AtlasResourceFinderCard";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { WorldAtlasDominanceBar } from "./WorldAtlasDominanceBar";

export { ATLAS_FILTER_OPTIONS, type AtlasFilterKey };
export type AtlasTabId = "HOLY_SITES" | "BATTLE" | "ALLIANCE" | "PERSONAL";
export type AtlasColorMode = "ALLIANCE" | "FACTION";

const ATLAS_W = 720;
const ATLAS_H = 360;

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
 * 2D 메인 월드맵과 100% 동일한 2:1 45° 아이소메트릭 다이아몬드 천하지도 전체 모달
 * - 상단 4탭: 성지 / 전투 / 동맹 / 개인
 * - 우측 9종 거점 필터 + 인근 자원지 빠른 찾기
 * - 하단 좌표 입력(X, Y) + 실제 성채 원클릭 이동 (클릭 위치 = 카메라 이동 좌표 오차 0칸)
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
  const [hoverAtlas, setHoverAtlas] = useState<{ readonly q: number; readonly r: number; readonly px: number; readonly py: number } | null>(null);

  const safeSize = Math.max(20, Math.round(mapSize));
  const atlasVp = useMemo<IsoProjectionViewport>(
    () => ({ width: ATLAS_W, height: ATLAS_H, mapSize: safeSize, paddingScale: 0.92 }),
    [safeSize]
  );

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const alliancesById = useMemo(() => new Map(alliances.map((a) => [a.id, a])), [alliances]);
  const gates = useMemo(() => getCheonhaS1Gates(safeSize), [safeSize]);
  const chronicleEvents = useMemo(
    () => buildServerChronicleEvents({ cities, alliances, activeMarches }),
    [cities, alliances, activeMarches]
  );

  // 천하결전 10대 주부 + 9대 전략 관문 단일 진실 거점 목록
  const landmarks = useMemo<ReadonlyArray<AtlasLandmark>>(() => {
    const list: AtlasLandmark[] = [];
    for (const c of cities) {
      const key: AtlasFilterKey =
        c.tier === 1 ? "PROVINCE_CAPITAL" : c.tier === 2 ? "COMMANDERY" : "COUNTY";
      const lvMatch = /^S1_LV(\d+)_/.exec(c.code);
      const level = lvMatch ? Number(lvMatch[1]) : c.tier === 1 ? 20 : c.tier === 2 ? 15 : 10;
      list.push({ id: `city-${c.id}`, key, label: c.name, level, q: c.centerQ, r: c.centerR });
    }
    for (const g of gates) {
      list.push({ id: `gate-${g.id}`, key: "PASS", label: g.name, level: g.level, q: g.q, r: g.r });
    }
    return list;
  }, [cities, gates]);

  // 하단 원클릭 점프 바: 낙양 + 3대 자원주부(업·허창·장안) + 3대 사예관문(호로관·동관·맹진)
  const quickJumpTargets = useMemo(() => {
    const items: Array<{
      readonly id: string;
      readonly label: string;
      readonly q: number;
      readonly r: number;
      readonly kind: "LUOYANG" | "RESOURCE" | "GATE";
    }> = [];
    const cityByCodePrefix = (suffix: string) =>
      cities.find((c) => c.code.endsWith(`_${suffix}`) || c.id === `s1-city-${suffix.toLowerCase()}`);

    const luoyang = cityByCodePrefix("SILI");
    if (luoyang) {
      items.push({ id: luoyang.id, label: "👑 사예·낙양 Lv.20", q: luoyang.centerQ, r: luoyang.centerR, kind: "LUOYANG" });
    }
    for (const [suffix, label] of [
      ["JIZHOU", "기주·업 Lv.15"],
      ["YUZHOU", "예주·허창 Lv.15"],
      ["YONGZHOU", "옹주·장안 Lv.15"],
    ] as const) {
      const found = cityByCodePrefix(suffix);
      if (found) {
        items.push({ id: found.id, label, q: found.centerQ, r: found.centerR, kind: "RESOURCE" });
      }
    }
    for (const gateId of ["gate-hulao", "gate-tongguan", "gate-mengjin"] as const) {
      const found = gates.find((g) => g.id === gateId);
      if (found) {
        items.push({
          id: found.id,
          label: `◆ ${found.name} Lv.${found.level}`,
          q: found.q,
          r: found.r,
          kind: "GATE",
        });
      }
    }
    return items;
  }, [cities, gates]);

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
    const q = Math.max(0, Math.min(safeSize - 1, Math.round(Number(coordQ) || 0)));
    const r = Math.max(0, Math.min(safeSize - 1, Math.round(Number(coordR) || 0)));
    soundEngine.playClick();
    onJumpToCoord(q, r);
    onClose();
  };

  const atlasCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseTerrainCacheRef = useRef<{ readonly key: string; readonly canvas: HTMLCanvasElement } | null>(null);

  // 2:1 45° 아이소메트릭 다이아몬드 천하결전 10주·9관문 실지형 오프스크린 캐시 + 점령 세력 오버레이
  useEffect(() => {
    if (!open) return;
    const canvas = atlasCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = ATLAS_W;
    canvas.height = ATLAS_H;

    const corners = getIsoDiamondCorners(atlasVp);
    const cacheKey = `atlas-base:${safeSize}`;
    if (baseTerrainCacheRef.current?.key !== cacheKey) {
      const off = document.createElement("canvas");
      off.width = ATLAS_W;
      off.height = ATLAS_H;
      const octx = off.getContext("2d");
      if (octx) {
        const bg = octx.createRadialGradient(
          ATLAS_W * 0.5,
          ATLAS_H * 0.5,
          20,
          ATLAS_W * 0.5,
          ATLAS_H * 0.5,
          ATLAS_W * 0.55
        );
        bg.addColorStop(0, "#18242c");
        bg.addColorStop(1, "#0b1118");
        octx.fillStyle = bg;
        octx.fillRect(0, 0, ATLAS_W, ATLAS_H);

        octx.save();
        octx.beginPath();
        octx.moveTo(corners[0].x, corners[0].y);
        octx.lineTo(corners[1].x, corners[1].y);
        octx.lineTo(corners[2].x, corners[2].y);
        octx.lineTo(corners[3].x, corners[3].y);
        octx.closePath();
        octx.clip();

        const step = 2;
        for (let py = 0; py < ATLAS_H; py += step) {
          for (let px = 0; px < ATLAS_W; px += step) {
            const { q, r } = unprojectIsoMapCoord(px + step * 0.5, py + step * 0.5, atlasVp);
            const sparse = resolveCheonhaS1Tile(q, r, safeSize);
            const terrain = sparse.terrain;
            let fill = "#25402C";

            if (terrain === "MOUNTAIN") {
              const ridgeShade = (q * 13 + r * 7) % 3;
              fill = ridgeShade === 0 ? "#4D483F" : ridgeShade === 1 ? "#5D574C" : "#3E3B34";
            } else if (terrain === "RIVER") {
              fill = "#1A5D82";
            } else if (terrain === "PASS") {
              fill = "#C99848";
            } else if (terrain === "CITY") {
              fill = "#8F632C";
            } else if (sparse.region.tier === "SILI_CORE") {
              fill = terrain === "FARM" ? "#9C592A" : terrain === "FOREST" ? "#78421F" : "#884B24";
            } else if (sparse.region.tier === "RESOURCE") {
              fill = terrain === "FARM" ? "#7D6938" : terrain === "FOREST" ? "#5B4D29" : "#6B5A31";
            } else if (terrain === "FOREST") {
              fill = "#213E29";
            } else if (terrain === "FARM") {
              fill = "#386337";
            } else if (terrain === "IRON") {
              fill = "#3F4952";
            } else if (terrain === "QUARRY") {
              fill = "#4F493E";
            } else {
              fill = "#284B31";
            }

            octx.fillStyle = fill;
            octx.fillRect(px, py, step, step);
          }
        }
        octx.restore();
      }
      baseTerrainCacheRef.current = { key: cacheKey, canvas: off };
    }

    ctx.drawImage(baseTerrainCacheRef.current.canvas, 0, 0);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();
    ctx.clip();

    // 점령된 타일 실시간 세력 오버레이 (O(tiles) 고속 렌더 — 탭/색상 전환 즉각 반응!)
    const dotW = Math.max(3.2, (ATLAS_W / safeSize) * 0.65);
    const dotH = Math.max(2.0, (ATLAS_H / safeSize) * 0.65);
    for (const tile of tiles) {
      if (!tile.ownerPlayerId) continue;
      if (tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER") continue;
      const owner = playersById.get(tile.ownerPlayerId);
      const ally = owner?.allianceId ? alliancesById.get(owner.allianceId) : null;
      const isMine = Boolean(myPlayer && tile.ownerPlayerId === myPlayer.id);
      let fill: string;
      if (tab === "PERSONAL") {
        fill = isMine ? "#38BDF8" : "rgba(37, 56, 46, 0.45)";
      } else if (colorMode === "ALLIANCE") {
        fill = ally?.bannerColor ?? owner?.colorHex ?? "#64748B";
      } else {
        fill = getFactionColor(owner);
      }
      const p = projectIsoMapCoord(tile.q, tile.r, atlasVp);
      ctx.fillStyle = fill;
      ctx.fillRect(p.x - dotW * 0.5, p.y - dotH * 0.5, dotW, dotH);
    }

    // 실제 성채 세력권 소프트 하이라이트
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
      const p = projectIsoMapCoord(c.centerQ, c.centerR, atlasVp);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 다이아몬드 외곽 황금 경계선
    ctx.strokeStyle = "rgba(218, 185, 118, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();
    ctx.stroke();

    // 동서남북 방위 텍스트 (메인 2D 맵과 100% 동일 방위)
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
    ctx.fillText("▲ 북", ATLAS_W * 0.5, 11);
    ctx.fillText("▼ 남", ATLAS_W * 0.5, ATLAS_H - 10);
    ctx.fillText("◀ 서", 26, ATLAS_H * 0.5);
    ctx.fillText("동 ▶", ATLAS_W - 26, ATLAS_H * 0.5);
  }, [open, safeSize, atlasVp, tiles, cities, playersById, alliancesById, myPlayer, tab, colorMode]);

  if (!open) return null;

  const filterMetaByKey = new Map(ATLAS_FILTER_OPTIONS.map((f) => [f.key, f]));
  const visibleLandmarks = landmarks.filter((lm) => enabledFilters.has(lm.key));
  const homeZone = myPlayer
    ? describeCheonhaZoneAtCoord(myPlayer.homeQ, myPlayer.homeR, safeSize)
    : null;

  return (
    <div className="fixed inset-0 z-[72] flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37] bg-[#0F151E]/98 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
        {/* 상단 헤더 + 4탭(성지 / 전투 / 동맹 / 개인) */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/atlas-scroll-bg.jpg')" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#0B101B]/76 via-[#121928]/38 to-[#1A1410]/68 px-3.5 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-[#FACC15]" />
                <h2 className="font-serif text-sm font-black text-[#FEF08A] drop-shadow">천하결전 10주 천하지도</h2>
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

        {/* 중앙 본문: 좌측 2:1 다이아몬드 전체 지도 + 우측 필터 및 자원지 찾기 */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-[1fr_210px]">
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
                  ? "성지 보기: 천하결전 10주 주부 · 9대 전략 관문 (메인 맵 동일 방위)"
                  : tab === "BATTLE"
                    ? `전투 보기: 활성 행군·교전 ${activeMarches.length}건`
                    : tab === "ALLIANCE"
                      ? `동맹 보기: ${alliances.length}개 연맹 영토 분포`
                      : `개인 보기: 내 주성 (${myPlayer?.homeQ ?? 0}, ${myPlayer?.homeR ?? 0})`}
              </span>
              <span className="font-mono text-[10px] text-amber-200/95">
                {hoverAtlas
                  ? (() => {
                      const hz = describeCheonhaZoneAtCoord(hoverAtlas.q, hoverAtlas.r, safeSize);
                      return `🎯 (${hoverAtlas.q},${hoverAtlas.r}) · ${hz.regionName}(${hz.tierLabel}) · ◆${hz.nearestGateName}`;
                    })()
                  : "클릭 시 정확한 해당 좌표로 즉시 이동"}
              </span>
            </div>

            <div className="relative aspect-[2/1] w-full overflow-hidden rounded border border-[#BDA06E]/55 bg-[#0b1118]">
              <canvas
                ref={atlasCanvasRef}
                data-testid="world-atlas-terrain-canvas"
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              <svg
                viewBox={`0 0 ${ATLAS_W} ${ATLAS_H}`}
                className="relative z-10 h-full w-full cursor-crosshair select-none"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0 || rect.height <= 0) return;
                  const px = ((e.clientX - rect.left) / rect.width) * ATLAS_W;
                  const py = ((e.clientY - rect.top) / rect.height) * ATLAS_H;
                  const { q, r } = unprojectIsoMapCoord(px, py, atlasVp);
                  setHoverAtlas((prev) => (prev?.q === q && prev?.r === r ? prev : { q, r, px, py }));
                }}
                onMouseLeave={() => setHoverAtlas(null)}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const px = ((e.clientX - rect.left) / rect.width) * ATLAS_W;
                  const py = ((e.clientY - rect.top) / rect.height) * ATLAS_H;
                  const { q, r } = unprojectIsoMapCoord(px, py, atlasVp);
                  setCoordQ(String(q));
                  setCoordR(String(r));
                  soundEngine.playClick();
                  onJumpToCoord(q, r);
                  onClose();
                }}
              >
                {/* 천하결전 10주 주명 워터마크 */}
                {S1_PROVINCE_REGIONS.map((region) => {
                  const rp = projectIsoMapCoord(
                    region.centerRatioQ * safeSize,
                    region.centerRatioR * safeSize,
                    atlasVp
                  );
                  return (
                    <text
                      key={`region-wm-${region.id}`}
                      x={rp.x}
                      y={rp.y + 18}
                      textAnchor="middle"
                      fontSize={region.tier === "SILI_CORE" ? 13 : 11}
                      fontWeight="900"
                      fill={region.accentColor}
                      fillOpacity={0.34}
                      pointerEvents="none"
                    >
                      {region.name}
                    </text>
                  );
                })}

                {/* 전투 탭: 활성 행군 경로선 */}
                {tab === "BATTLE" &&
                  activeMarches.map((m) => {
                    const p1 = projectIsoMapCoord(m.originQ, m.originR, atlasVp);
                    const p2 = projectIsoMapCoord(m.targetQ, m.targetR, atlasVp);
                    return (
                      <g key={m.id}>
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={myPlayer && m.playerId === myPlayer.id ? "#60A5FA" : "#F43F5E"}
                          strokeWidth={2}
                          strokeOpacity={0.9}
                        />
                        <circle cx={p2.x} cy={p2.y} r={3.5} fill="#FACC15" />
                      </g>
                    );
                  })}

                {/* 필터 체크된 실제 거점 아이콘 + 레벨 숫자 (관문은 천하결전 봉인 단계별 네모 마커) */}
                {visibleLandmarks.map((lm) => {
                  const meta = filterMetaByKey.get(lm.key);
                  const isPass = lm.key === "PASS";
                  const isMajor = lm.key === "PROVINCE_CAPITAL" || lm.key === "COMMANDERY";
                  const p = projectIsoMapCoord(lm.q, lm.r, atlasVp);
                  if (isPass) {
                    const seal = getGateSealStageMeta(lm.level);
                    const half = seal.stage >= 3 ? 6.5 : 5.5;
                    return (
                      <g key={lm.id}>
                        <title>{`${lm.label} Lv.${lm.level} · ${seal.unlockDayLabel} 봉인 해제 (${seal.stageLabel}) · 점령 시 동맹 자원 +${seal.allianceResourcePerHour}/h`}</title>
                        <rect
                          x={p.x - half}
                          y={p.y - half}
                          width={half * 2}
                          height={half * 2}
                          rx={1.5}
                          fill="#0F172A"
                          stroke={seal.colorHex}
                          strokeWidth={1.8}
                        />
                        <text
                          x={p.x}
                          y={p.y + 2.8}
                          textAnchor="middle"
                          fontSize={7}
                          fontWeight="bold"
                          fill={seal.colorHex}
                        >
                          {lm.level}
                        </text>
                      </g>
                    );
                  }
                  const r = isMajor ? 8 : 5.5;
                  const strokeColor = isMajor ? "#FACC15" : "#F8FAFC";
                  return (
                    <g key={lm.id}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={r}
                        fill="#0F172A"
                        stroke={meta?.colorHex ?? strokeColor}
                        strokeWidth={1.8}
                      />
                      <text
                        x={p.x}
                        y={p.y + 3}
                        textAnchor="middle"
                        fontSize={isMajor ? 8.5 : 7}
                        fontWeight="bold"
                        fill={isMajor ? "#FEF08A" : "#F8FAFC"}
                      >
                        {lm.level}
                      </text>
                      {isMajor && (
                        <text
                          x={p.x}
                          y={p.y - r - 4}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight="900"
                          fill="#FEF08A"
                          stroke="#090D14"
                          strokeWidth={2.4}
                          paintOrder="stroke"
                        >
                          {lm.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* 내 본성 위치 마커 */}
                {myPlayer && (() => {
                  const hp = projectIsoMapCoord(myPlayer.homeQ + 0.5, myPlayer.homeR + 0.5, atlasVp);
                  return (
                    <g>
                      <circle
                        cx={hp.x}
                        cy={hp.y}
                        r={10}
                        fill="rgba(56,189,248,0.22)"
                        stroke="#38BDF8"
                        strokeWidth={2.2}
                      />
                      <circle cx={hp.x} cy={hp.y} r={3.5} fill="#FFFFFF" />
                      <text
                        x={hp.x}
                        y={hp.y + 18}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight="900"
                        fill="#BAE6FD"
                        stroke="#090D14"
                        strokeWidth={2.2}
                        paintOrder="stroke"
                      >
                        내 주성 ({myPlayer.homeQ},{myPlayer.homeR})
                      </text>
                    </g>
                  );
                })()}

                {/* 호버 좌표 크로스헤어 미리보기 */}
                {hoverAtlas && (
                  <g pointerEvents="none">
                    <circle
                      cx={hoverAtlas.px}
                      cy={hoverAtlas.py}
                      r={6.5}
                      fill="rgba(250, 204, 21, 0.14)"
                      stroke="#FDE047"
                      strokeWidth={1.2}
                    />
                    <line
                      x1={hoverAtlas.px - 10}
                      y1={hoverAtlas.py}
                      x2={hoverAtlas.px + 10}
                      y2={hoverAtlas.py}
                      stroke="rgba(253, 224, 71, 0.72)"
                      strokeWidth={0.9}
                    />
                    <line
                      x1={hoverAtlas.px}
                      y1={hoverAtlas.py - 10}
                      x2={hoverAtlas.px}
                      y2={hoverAtlas.py + 10}
                      stroke="rgba(253, 224, 71, 0.72)"
                      strokeWidth={0.9}
                    />
                  </g>
                )}
              </svg>
            </div>

            {/* 천하방주식 3계층 지역 · 관문 봉인 해제 단계 범례 바 */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded border border-slate-700/70 bg-[#0D131C]/90 px-2.5 py-1 text-[10px] text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2D5E38]" />시작주</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#756235]" />자원주</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#925127]" />사예·낙양</span>
                <span className="text-slate-600">|</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border border-amber-300 bg-slate-900" />주부·황성</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full border border-slate-100 bg-slate-900" />군·현성</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="inline-flex items-center gap-1 text-sky-300"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-sky-400 bg-slate-950" />4일차 관문(+450/h)</span>
                <span className="inline-flex items-center gap-1 text-orange-300"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-orange-400 bg-slate-950" />6일차 관문(+750/h)</span>
                <span className="inline-flex items-center gap-1 text-rose-300"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-rose-400 bg-slate-950" />8일차 관문(+1,000/h)</span>
              </div>
            </div>

            {/* 천하결전 핵심 주부 & 사예 관문 원클릭 점프 바 */}
            <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
              {quickJumpTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onJumpToCoord(target.q, target.r);
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-bold ${
                    target.kind === "LUOYANG"
                      ? "border-amber-300 bg-amber-900/70 text-amber-100 hover:bg-amber-800/80"
                      : target.kind === "RESOURCE"
                        ? "border-emerald-400/55 bg-emerald-950/60 text-emerald-100 hover:bg-emerald-900/70"
                        : "border-amber-500/55 bg-slate-900/80 text-amber-200 hover:bg-slate-800"
                  }`}
                >
                  <MapPin className="h-2.5 w-2.5" />
                  <span>{target.label}</span>
                  <span className="font-mono text-[9px] opacity-80">
                    ({target.q},{target.r})
                  </span>
                </button>
              ))}
              {myPlayer && homeZone && (
                <span className="ml-auto self-center font-mono text-[9.5px] text-sky-300">
                  내 주성: {homeZone.regionName}({homeZone.tierLabel}) · ◆{homeZone.nearestGateName}
                </span>
              )}
            </div>
          </div>

          {/* 우측 거점 필터 9종 + 인근 자원지 빠른 찾기 */}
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
                mapSize={safeSize}
                onJumpToCoord={onJumpToCoord}
                onClose={onClose}
              />
              <div className="mt-2.5 rounded border border-amber-500/35 bg-[#0F1622]/90 p-2">
                <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-black text-[#F0D395]">
                  <span>📜 사건 회고</span>
                  <span className="font-mono text-[9.5px] text-slate-400">{chronicleEvents.length}건</span>
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                  {chronicleEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      disabled={ev.q === undefined || ev.r === undefined}
                      onClick={() => {
                        if (ev.q === undefined || ev.r === undefined) return;
                        soundEngine.playClick();
                        onJumpToCoord(ev.q, ev.r);
                        onClose();
                      }}
                      className="block w-full rounded border border-slate-700/70 bg-slate-900/75 px-1.5 py-1 text-left transition hover:border-amber-400/60 disabled:cursor-default disabled:hover:border-slate-700/70"
                    >
                      <div className="flex items-center justify-between gap-1 text-[9.5px]">
                        <span
                          className={`rounded px-1 py-px font-black ${
                            ev.kind === "UNDERDOG_BUFF"
                              ? "bg-rose-950 text-rose-200"
                              : ev.kind === "CITY_CAPTURE"
                                ? "bg-amber-950 text-amber-200"
                                : "bg-sky-950 text-sky-200"
                          }`}
                        >
                          {ev.badge}
                        </span>
                        {ev.q !== undefined && ev.r !== undefined && (
                          <span className="font-mono text-[9px] text-emerald-300">
                            ({ev.q},{ev.r})
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[10px] font-bold text-slate-100">
                        {ev.title}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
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
            </div>
          </aside>
        </div>

        {/* 하단 좌표 입력(X, Y) + [이동] 버튼 */}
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
                max={safeSize - 1}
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
                max={safeSize - 1}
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
            범위: 0 ~ {safeSize - 1} · 메인 2D 맵과 100% 동일한 45° 방위 좌표계
          </span>
        </form>
      </div>
    </div>
  );
}
