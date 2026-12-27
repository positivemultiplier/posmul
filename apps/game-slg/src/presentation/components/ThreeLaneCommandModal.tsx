"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Crown, Eye, Flag, Lock, Mountain, Shield, Sparkles, X } from "lucide-react";
import type {
  BuffCityOption,
  BuffCityState,
  FactionSide,
  LaneId,
} from "@/domain/services/arena-tournament.service";
import {
  BUFF_CITY_SPECS,
  getVisibleDeploymentsForViewer,
  LANE_LABELS,
  summarizeActiveFactionBuffs,
  type ManagedAllianceDeployment,
} from "@/domain/services/faction-lane-buff.service";
import {
  computeMountain3LaneStats,
  DEFAULT_3LANE_CONFIG,
  resolveMountain3LaneTile,
  type Mountain3LaneCityNode,
} from "@/domain/services/mountain-3lane-map.service";
import { soundEngine } from "../assets/sound-engine";

export type ThreeLaneCommandTab = "CITIES" | "DEPLOY" | "TERRAIN";

interface ThreeLaneCommandModalProps {
  readonly open: boolean;
  readonly defaultTab?: ThreeLaneCommandTab;
  readonly cities: ReadonlyArray<Mountain3LaneCityNode>;
  readonly cityOwners: Readonly<Record<string, FactionSide | null>>;
  readonly buffCities: ReadonlyArray<BuffCityState>;
  readonly deployments: ReadonlyArray<ManagedAllianceDeployment>;
  readonly scoutedLanes: ReadonlySet<LaneId>;
  readonly mySide?: FactionSide;
  readonly allowSimulationCapture?: boolean;
  readonly onFocusCity: (city: Mountain3LaneCityNode) => void;
  readonly onCaptureBuffCity: (cityId: string, newOwnerSide: FactionSide | null) => void;
  readonly onSelectBuffOption: (cityId: string, option: BuffCityOption) => void;
  readonly onAssignFlexLane: (allianceId: string, lane: LaneId) => void;
  readonly onScoutEnemyLane: (lane: LaneId) => void;
  readonly onClose: () => void;
}

const BUFF_OPTIONS: ReadonlyArray<BuffCityOption> = [
  "ATTACK",
  "DEFENSE",
  "RESOURCE",
  "MARCH_SPEED",
];
const LANES: ReadonlyArray<LaneId> = ["TOP", "MID", "BOT"];

/**
 * Phase B: 3라인 산맥 전장(120×120) · 3번째 버프성 · 5연맹(3고정+2숨김) 전략 배치 & 관료 정찰 모달
 */
export function ThreeLaneCommandModal({
  open,
  defaultTab = "CITIES",
  cities,
  cityOwners,
  buffCities,
  deployments,
  scoutedLanes,
  mySide = "BLUE",
  allowSimulationCapture = false,
  onFocusCity,
  onCaptureBuffCity,
  onSelectBuffOption,
  onAssignFlexLane,
  onScoutEnemyLane,
  onClose,
}: ThreeLaneCommandModalProps) {
  const [tab, setTab] = useState<ThreeLaneCommandTab>(defaultTab);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (open) setTab(defaultTab);
  }, [open, defaultTab]);

  const terrainStats = useMemo(() => computeMountain3LaneStats(DEFAULT_3LANE_CONFIG), []);
  const blueBuffSummary = useMemo(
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

  // 120×120 결정론적 Sparse Grid 산맥 지형도 Canvas 렌더 (탭 3 활성화 시)
  useEffect(() => {
    if (!open || tab !== "TERRAIN") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const n = DEFAULT_3LANE_CONFIG.mapSize;
    const scale = 2; // 240×240 선명한 지형도
    canvas.width = n * scale;
    canvas.height = n * scale;

    for (let r = 0; r < n; r++) {
      for (let q = 0; q < n; q++) {
        const tile = resolveMountain3LaneTile(q, r, DEFAULT_3LANE_CONFIG);
        if (!tile.passable) {
          ctx.fillStyle = "#18202c"; // 이동 불가 거대 산맥
        } else if (tile.lane === "ROAM_PASS") {
          ctx.fillStyle = "#d97706"; // 산맥 샛길(로밍 관문)
        } else if (tile.lane === "CORE") {
          ctx.fillStyle = "#334155";
        } else {
          ctx.fillStyle = "#365314"; // 3라인 회랑
        }
        ctx.fillRect(q * scale, r * scale, scale, scale);
      }
    }

    // 32×32 AOI 청크 격자선
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    for (let i = 32; i < n; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i * scale, 0);
      ctx.lineTo(i * scale, n * scale);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * scale);
      ctx.lineTo(n * scale, i * scale);
      ctx.stroke();
    }

    // 17개 성채 마커 렌더
    for (const c of cities) {
      const owner = cityOwners[c.id] ?? c.initialOwnerSide;
      const cx = c.q * scale;
      const cy = c.r * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, c.kind === "CORE" ? 6 : c.isBuffCity ? 5.5 : 3.8, 0, Math.PI * 2);
      ctx.fillStyle =
        owner === "BLUE" ? "#38bdf8" : owner === "RED" ? "#fb7185" : "#fbbf24";
      ctx.fill();
      ctx.lineWidth = c.isBuffCity ? 2 : 1;
      ctx.strokeStyle = c.isBuffCity ? "#fef08a" : "#0f172a";
      ctx.stroke();
    }
  }, [open, tab, cities, cityOwners]);

  if (!open) return null;

  const myDeployments = visibleDeployments.filter((d) => d.side === mySide);
  const enemyDeployments = visibleDeployments.filter((d) => d.side !== mySide);
  const cityCounts = cities.reduce(
    (acc, c) => {
      const owner = cityOwners[c.id] ?? c.initialOwnerSide;
      if (owner === "BLUE") acc.blue += 1;
      else if (owner === "RED") acc.red += 1;
      else acc.neutral += 1;
      return acc;
    },
    { blue: 0, red: 0, neutral: 0 }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/60">
        {/* 수묵 3라인 전장 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/three-lane-war-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 45%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/52 via-[#121926]/14 to-[#1B1510]/44" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <h2 className="text-sm font-black tracking-wide text-[#FFF7E2] drop-shadow">
                3라인 산맥 3일천하 지휘본부
              </h2>
              <div className="flex rounded border border-[#BDA06E]/50 bg-[#0F141C]/90 text-xs backdrop-blur-sm">
                {[
                  { id: "CITIES", label: "★ 버프성·17성", icon: Crown },
                  { id: "DEPLOY", label: "🚩 5연맹 배치·정찰", icon: Flag },
                  { id: "TERRAIN", label: "⛰️ 산맥 전략도", icon: Mountain },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setTab(t.id as ThreeLaneCommandTab);
                      }}
                      className={`flex items-center gap-1 px-3 py-1 font-bold ${
                        tab === t.id
                          ? "tactics-btn-gold !text-[#1A1308]"
                          : "bg-transparent !text-[#DCE6F0] hover:bg-[#1E2836] hover:!text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <span className="rounded-[2px] border border-[#BDA06E]/50 bg-[#141A24]/90 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#DCE6F0]">
                <span className="text-sky-300">청 {cityCounts.blue}</span> ·{" "}
                <span className="text-rose-300">홍 {cityCounts.red}</span> ·{" "}
                <span className="text-amber-200">중립 {cityCounts.neutral}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 활성 진영 버프 요약 스트립 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 bg-[#101722] px-4 py-2 text-xs">
          <span className="font-bold text-sky-200">
            🔵 청진영 활성 버프:{" "}
            {blueBuffSummary.activeCities.length > 0
              ? blueBuffSummary.activeCities
                  .map((c) => `${LANE_LABELS[c.lane]} [${c.label}]`)
                  .join(" · ")
              : "없음 (3번째 버프성 점령 시 4종 중 1종 활성화)"}
          </span>
          <span className="font-mono text-[10.5px] text-amber-200">
            공격 +{blueBuffSummary.attackBonusPct}% · 방어 +{blueBuffSummary.defenseBonusPct}% · 자원 +
            {blueBuffSummary.resourceBonusPct}% · 행군 +{blueBuffSummary.marchSpeedBonusPct}%
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5">
          {/* 탭 1: 3번째 버프성 제어 + 3라인 17성 목록 & 카메라 이동 */}
          {tab === "CITIES" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {LANES.map((lane) => {
                  const buffCity = cities.find((c) => c.lane === lane && c.isBuffCity);
                  if (!buffCity) return null;
                  const state = buffByCityId.get(buffCity.id);
                  const owner = state?.ownerSide ?? null;
                  const isMine = owner === mySide;
                  return (
                    <div
                      key={buffCity.id}
                      className="rounded border border-amber-400/55 bg-[#121A26] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-amber-200">★ {buffCity.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                            owner === "BLUE"
                              ? "bg-sky-900 text-sky-200"
                              : owner === "RED"
                                ? "bg-rose-900 text-rose-200"
                                : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {owner === "BLUE" ? "청진영 점령" : owner === "RED" ? "홍진영 점령" : "중립 쟁탈"}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">
                        좌표 ({buffCity.q}, {buffCity.r}) · 선택 후 4시간 고정
                      </p>

                      {/* 점령/탈취 시뮬레이션 버튼 (게스트·DEV 전용) */}
                      {allowSimulationCapture && (
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onCaptureBuffCity(buffCity.id, mySide)}
                            className="flex-1 rounded border border-sky-400/60 bg-sky-950/65 py-1 text-[10.5px] font-bold text-sky-200 hover:bg-sky-900/70"
                          >
                            청진영 점령 (시뮬)
                          </button>
                          <button
                            type="button"
                            onClick={() => onCaptureBuffCity(buffCity.id, "RED")}
                            className="flex-1 rounded border border-rose-400/60 bg-rose-950/65 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-900/70"
                          >
                            홍진영 탈취 (시뮬)
                          </button>
                        </div>
                      )}

                      {/* 4종 버프 선택 */}
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {BUFF_OPTIONS.map((opt) => {
                          const spec = BUFF_CITY_SPECS[opt];
                          const active = state?.activeBuff === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={!isMine}
                              onClick={() => onSelectBuffOption(buffCity.id, opt)}
                              className={`rounded border px-2 py-1.5 text-[10.5px] font-black disabled:opacity-40 ${
                                active
                                  ? "border-[#FACC15] bg-amber-950/75 text-[#FEF08A]"
                                  : "border-slate-700 bg-[#0B1018] text-slate-200 hover:border-amber-400/60"
                              }`}
                            >
                              {spec.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onFocusCity(buffCity);
                          onClose();
                        }}
                        className="mt-2 flex w-full items-center justify-center gap-1 rounded border border-slate-600 bg-slate-900 py-1 text-[10.5px] font-bold text-slate-200 hover:border-amber-300"
                      >
                        <Compass className="h-3 w-3" /> 지도 카메라 이동
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 전체 17성 클릭 바로가기 */}
              <div className="rounded border border-slate-700/80 bg-[#101620] p-3">
                <div className="mb-2 text-xs font-black text-[#DFC186]">
                  전체 17개 성채 현황 (라인별 5성 × 3 + 핵심 본진 2성 · 클릭 시 카메라 즉시 이동)
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
                  {cities.map((c) => {
                    const owner = cityOwners[c.id] ?? c.initialOwnerSide;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onFocusCity(c);
                          onClose();
                        }}
                        className={`rounded border px-2 py-1.5 text-left text-[10px] transition hover:brightness-115 ${
                          c.isBuffCity
                            ? "border-amber-400/75 bg-amber-950/45 text-amber-100"
                            : owner === "BLUE"
                              ? "border-sky-400/50 bg-sky-950/35 text-sky-100"
                              : owner === "RED"
                                ? "border-rose-400/50 bg-rose-950/35 text-rose-100"
                                : "border-slate-700 bg-slate-900 text-slate-200"
                        }`}
                      >
                        <div className="truncate font-black">
                          {c.isBuffCity ? "★ " : ""}
                          {c.name}
                        </div>
                        <div className="font-mono text-[9px] opacity-80">
                          ({c.q}, {c.r})
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 탭 2: 5연맹 진영 배치(3 고정 + 2 숨김) & 관료 정찰 */}
          {tab === "DEPLOY" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* 청진영(아군) 5연맹 배치 */}
              <div className="space-y-2 rounded border border-sky-400/50 bg-sky-950/20 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-black text-sky-200">
                    <Shield className="h-4 w-4" /> 청진영 5연맹 전략 배치 (3 고정 + 2 자유 숨김)
                  </span>
                  <span className="text-[10px] text-slate-300">총사령관 비공개 배치</span>
                </div>
                {myDeployments.map((d) => (
                  <div
                    key={d.allianceId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{d.allianceName}</div>
                      <div className="text-[10px] text-slate-400">
                        {d.slotType === "FIXED_LANE"
                          ? "🔒 라인 고정 (변경 불가)"
                          : "🕵️ 자유 전략 연맹 (적에게 안개 비공개)"}
                      </div>
                    </div>
                    {d.slotType === "FIXED_LANE" ? (
                      <span className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10.5px] font-bold text-slate-300">
                        <Lock className="h-3 w-3" />
                        {d.assignedLane ? LANE_LABELS[d.assignedLane] : "-"}
                      </span>
                    ) : (
                      <div className="flex gap-1">
                        {LANES.map((lane) => (
                          <button
                            key={lane}
                            type="button"
                            onClick={() => onAssignFlexLane(d.allianceId, lane)}
                            className={`rounded border px-2 py-1 text-[10.5px] font-black ${
                              d.assignedLane === lane
                                ? "border-[#FACC15] bg-amber-950/75 text-[#FEF08A]"
                                : "border-slate-700 bg-slate-900 text-slate-300"
                            }`}
                          >
                            {LANE_LABELS[lane]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* 홍진영(상대) 5연맹 안개 & 관료 정찰 */}
              <div className="space-y-2 rounded border border-rose-400/50 bg-rose-950/20 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-black text-rose-200">
                    <Eye className="h-4 w-4" /> 홍진영 5연맹 현황 & 관료(OFFICER) 정찰
                  </span>
                </div>

                {/* 라인별 관료 정찰 버튼 */}
                <div className="grid grid-cols-3 gap-1.5">
                  {LANES.map((lane) => {
                    const done = scoutedLanes.has(lane);
                    return (
                      <button
                        key={lane}
                        type="button"
                        onClick={() => onScoutEnemyLane(lane)}
                        className={`rounded border py-1.5 text-[11px] font-black ${
                          done
                            ? "border-emerald-400/60 bg-emerald-950/55 text-emerald-200"
                            : "border-amber-400/70 bg-amber-950/60 text-amber-100 hover:bg-amber-900/70"
                        }`}
                      >
                        🦅 {LANE_LABELS[lane]} {done ? "정찰됨" : "관료 정찰"}
                      </button>
                    );
                  })}
                </div>

                {enemyDeployments.map((d) => (
                  <div
                    key={d.allianceId}
                    className="flex items-center justify-between gap-2 rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {d.isFogHidden ? "🌫️ 미확인 홍진영 자유 연맹" : d.allianceName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {d.slotType === "FIXED_LANE"
                          ? "고정 라인 공개"
                          : d.isFogHidden
                            ? "안개(Fog of War) — 관료 정찰로 배치 확인 필요"
                            : "🦅 관료 정찰로 숨김 배치 포착 완료!"}
                      </div>
                    </div>
                    <span
                      className={`rounded px-2 py-1 text-[10.5px] font-black ${
                        d.isFogHidden
                          ? "bg-slate-800 text-slate-400"
                          : "bg-rose-950 text-rose-200"
                      }`}
                    >
                      {d.assignedLane ? LANE_LABELS[d.assignedLane] : "🌫️ 미확인"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 탭 3: 120×120 산맥 3라인 지형도 (Sparse Grid 결정론적 실측) */}
          {tab === "TERRAIN" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[260px_1fr]">
              <div className="flex flex-col items-center rounded border border-[#BDA06E]/55 bg-[#0B1018] p-3">
                <canvas
                  ref={canvasRef}
                  className="h-[240px] w-[240px] rounded border border-slate-700"
                />
                <div className="mt-2 flex flex-wrap justify-center gap-2 text-[10px] text-slate-300">
                  <span>⬛ 산맥(이동불가)</span>
                  <span>🟩 3라인 회랑</span>
                  <span>🟧 산맥 샛길</span>
                  <span>🟡 3번째 버프성</span>
                </div>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="rounded border border-slate-700 bg-[#101620] p-3">
                  <div className="flex items-center gap-1.5 font-black text-[#F0D395]">
                    <Sparkles className="h-4 w-4" />
                    120×120 Sparse Grid 실측 지표 (1000×1000 동일 알고리즘 축소판)
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="rounded bg-black/35 p-2">
                      전체 좌표: {terrainStats.totalTiles.toLocaleString()}칸
                    </div>
                    <div className="rounded bg-black/35 p-2 text-amber-200">
                      이동 불가 산맥: {terrainStats.mountainRatioPct}% (기준: 축소 120×120 65%+ / 정규 1000×1000 70%+)
                    </div>
                    <div className="rounded bg-black/35 p-2 text-emerald-300">
                      실효 3라인 회랑: {terrainStats.passableTiles.toLocaleString()}칸
                    </div>
                    <div className="rounded bg-black/35 p-2 text-orange-300">
                      산맥 샛길(로밍 관문): {terrainStats.roamPassTiles.toLocaleString()}칸
                    </div>
                  </div>
                </div>
                <p className="rounded border border-slate-700/70 bg-[#101620] p-3 leading-relaxed text-slate-300">
                  빈 타일은 DB에 저장하지 않고 결정론적 함수로 즉시 계산합니다. 맵은 32×32 AOI 청크로 분할되어
                  카메라 주변 3×3(최대 9청크)만 구독하며, 탑·미드·바텀 사이는 이동 불가 거대 산맥으로 차단되어
                  전선이 고착화됩니다. 2~3번째 성채 구간의 산맥 샛길(주황색)을 통해서만 자유 2연맹 로밍이 가능합니다.
                </p>
                {/* 우측 하단 균형용 요약 레전드 & 3라인 전략 팁 카드 */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded border border-amber-400/40 bg-amber-950/25 p-2.5">
                    <div className="text-[11px] font-black text-amber-200">★ 3번째 버프성 쟁탈 전략</div>
                    <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                      각 라인 3번째 성(호로·낙양·적벽) 점령 시 공격/방어/자원/행군 4종 중 1종 활성화(4시간 고정).
                      빼앗기면 즉시 해제되므로 수성과 재탈환이 Day 2의 핵심입니다.
                    </p>
                  </div>
                  <div className="rounded border border-sky-400/40 bg-sky-950/25 p-2.5">
                    <div className="text-[11px] font-black text-sky-200">🕵️ 샛길 로밍 & 관료 정찰 팁</div>
                    <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                      관료 정찰로 상대 자유 2연맹 위치를 먼저 파악한 뒤, 산맥 샛길(주황 협로)에 소수 방어대를
                      배치해 역습을 차단하고 약한 라인으로 총공세를 집중하세요.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
