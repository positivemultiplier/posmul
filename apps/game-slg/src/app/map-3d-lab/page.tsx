"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Eye,
  Flag,
  Layers,
  Mountain,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import {
  renderHeightmapPreview,
  SEASON_BIOMES,
  type AllianceOwner,
  type SeasonBiomeId,
  type Slgtile3D,
  type TerrainWorldData,
} from "@/presentation/canvas3d/heightmap-generator";
import {
  WebGL2TerrainEngine,
  type CameraPresetId,
  type EngineTelemetry,
  type ScreenLabelProjection,
} from "@/presentation/canvas3d/webgl2-terrain-engine";

const BIOME_LIST: SeasonBiomeId[] = ["zhongyuan", "chibi", "northern"];

const OWNER_META: Record<
  AllianceOwner,
  { name: string; badge: string; dot: string }
> = {
  0: { name: "중립 영토", badge: "bg-stone-700/80 text-stone-200", dot: "bg-stone-400" },
  1: { name: "촉한 연맹 (아군)", badge: "bg-amber-500/25 text-amber-200 border border-amber-400/50", dot: "bg-amber-400" },
  2: { name: "조위 연맹 (적군)", badge: "bg-violet-500/25 text-violet-200 border border-violet-400/50", dot: "bg-violet-400" },
  3: { name: "손오 연맹 (우군)", badge: "bg-sky-500/25 text-sky-200 border border-sky-400/50", dot: "bg-sky-400" },
};

const STRUCTURE_LABEL: Record<Slgtile3D["structure"], string> = {
  NONE: "일반 야지",
  RESOURCE_GRAIN: "비옥한 농지 (식량)",
  RESOURCE_TIMBER: "고목 벌목지 (목재)",
  RESOURCE_IRON: "철광산 (철광)",
  RESOURCE_STONE: "채석장 (석재)",
  FORTRESS: "전략 관문 요새",
  CAPITAL: "중원 핵심 주성",
};

export default function Map3DLabPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heightPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WebGL2TerrainEngine | null>(null);

  const [biomeId, setBiomeId] = useState<SeasonBiomeId>("zhongyuan");
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("close");
  const [sunAzimuth, setSunAzimuth] = useState(42);
  const [sunElevation, setSunElevation] = useState(34);
  const [gridOpacity, setGridOpacity] = useState(0.92);
  const [panelOpen, setPanelOpen] = useState(true);

  const [selectedTile, setSelectedTile] = useState<Slgtile3D | null>(null);
  const [hoverTile, setHoverTile] = useState<Slgtile3D | null>(null);
  const [labels, setLabels] = useState<ScreenLabelProjection[]>([]);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    fps: 60,
    triangles: 0,
    drawCalls: 0,
    treeCount: 0,
    zoomDistance: 30,
  });
  const [webglError, setWebglError] = useState<string | null>(null);
  const [worldData, setWorldData] = useState<TerrainWorldData | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const engine = new WebGL2TerrainEngine(canvas, "zhongyuan", {
        onSelectTile: (tile) => setSelectedTile(tile),
        onHoverTile: (tile) => setHoverTile(tile),
        onTelemetry: (t) => setTelemetry(t),
        onLabelsUpdate: (next) => setLabels(next),
        onWorldReady: (world) => setWorldData(world),
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : "WebGL2 초기화 중 오류가 발생했습니다."
      );
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (worldData && heightPreviewRef.current) {
      renderHeightmapPreview(heightPreviewRef.current, worldData);
    }
  }, [worldData, panelOpen]);

  const handleBiomeChange = (nextBiome: SeasonBiomeId) => {
    setBiomeId(nextBiome);
    setCameraPreset("close");
    engineRef.current?.loadBiome(nextBiome);
  };

  const handlePreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  };

  const handleSunAzimuth = (deg: number) => {
    setSunAzimuth(deg);
    engineRef.current?.setSunAngle(deg, sunElevation);
  };

  const handleSunElevation = (deg: number) => {
    setSunElevation(deg);
    engineRef.current?.setSunAngle(sunAzimuth, deg);
  };

  const handleGridOpacity = (val: number) => {
    setGridOpacity(val);
    engineRef.current?.setGridOpacity(val);
  };

  const handleCapture = (owner: AllianceOwner) => {
    if (!selectedTile) return;
    engineRef.current?.captureTile(selectedTile.gx, selectedTile.gz, owner);
  };

  const activeBiome = SEASON_BIOMES[biomeId];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950 text-stone-100 select-none">
      {/* Full-Bleed WebGL2 3D Terrain Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Error fallback if browser lacks WebGL2 */}
      {webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-6">
          <div className="max-w-md rounded-xl border border-red-500/40 bg-stone-900 p-6 text-center">
            <p className="text-lg font-bold text-red-300">WebGL2 실행 불가</p>
            <p className="mt-2 text-sm text-stone-300">{webglError}</p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950"
            >
              <ArrowLeft className="h-4 w-4" />
              라이브 게임으로 돌아가기
            </Link>
          </div>
        </div>
      )}

      {/* Projected 3D Screen-Space Tile / Castle Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) => (
          <div
            key={lbl.id}
            style={{
              transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -50%) scale(${lbl.scale})`,
            }}
            className="absolute left-0 top-0 will-change-transform"
          >
            {lbl.kind === "RESOURCE" ? (
              <span
                className="font-serif text-lg font-black tracking-tight text-amber-100"
                style={{
                  textShadow:
                    "0 2px 4px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.85)",
                }}
              >
                {lbl.text}
              </span>
            ) : (
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-stone-950/85 px-2.5 py-0.5 shadow-lg backdrop-blur-sm">
                  <span
                    className={`h-2 w-2 rounded-full ${OWNER_META[lbl.owner].dot}`}
                  />
                  <span className="text-xs font-bold tracking-wide text-amber-100">
                    {lbl.text}
                  </span>
                  <span className="text-[10px] font-semibold text-amber-300/90">
                    Lv.{lbl.level}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Top Strategic Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-stone-950/90 via-stone-950/55 to-transparent px-3 py-2.5 sm:px-5">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg border border-stone-700/80 bg-stone-900/85 px-2.5 py-1.5 text-xs font-semibold text-stone-200 backdrop-blur-md transition hover:border-amber-400/60 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            라이브 맵
          </Link>
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-stone-950/80 px-3 py-1.5 backdrop-blur-md">
            <Mountain className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-bold tracking-wide text-amber-200 sm:text-sm">
              3D 하이트맵 지형 엔진 LAB
            </span>
          </div>
        </div>

        {/* Season Biome Switcher */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-stone-700/70 bg-stone-950/85 p-1 backdrop-blur-md">
          {BIOME_LIST.map((id) => {
            const b = SEASON_BIOMES[id];
            const active = id === biomeId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleBiomeChange(id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? "bg-amber-500 text-stone-950 shadow-sm"
                    : "text-stone-300 hover:bg-stone-800 hover:text-white"
                }`}
              >
                {b.name}
              </button>
            );
          })}
        </div>

        {/* Telemetry & Panel Toggle */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden items-center gap-3 rounded-lg border border-stone-700/70 bg-stone-950/80 px-3 py-1.5 text-[11px] font-mono text-stone-300 backdrop-blur-md md:flex">
            <span className="font-bold text-emerald-400">{telemetry.fps} FPS</span>
            <span>{(telemetry.triangles / 1000).toFixed(0)}k Tris</span>
            <span>{telemetry.drawCalls} Draws</span>
            <span>소나무 {telemetry.treeCount.toLocaleString()}그루</span>
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-stone-700/80 bg-stone-900/85 px-2.5 py-1.5 text-xs font-semibold text-stone-200 backdrop-blur-md hover:border-amber-400/60"
          >
            {panelOpen ? <X className="h-3.5 w-3.5" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{panelOpen ? "패널 접기" : "지형 설정"}</span>
          </button>
        </div>
      </header>

      {/* Camera Presets Bar (Left Side) */}
      <div className="pointer-events-auto absolute left-3 top-16 z-20 flex flex-col gap-1.5 sm:left-5">
        {(
          [
            { id: "close", label: "근접 전투뷰", icon: Eye },
            { id: "strategic", label: "전략 광역뷰", icon: Compass },
            { id: "ridge", label: "산맥 능선뷰", icon: Mountain },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = cameraPreset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePreset(item.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold backdrop-blur-md transition ${
                active
                  ? "border-amber-400/80 bg-amber-500/25 text-amber-100"
                  : "border-stone-700/70 bg-stone-950/75 text-stone-300 hover:bg-stone-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}

        <div className="mt-1 rounded-lg border border-stone-800/80 bg-stone-950/70 px-2.5 py-1.5 text-[10px] leading-relaxed text-stone-400 backdrop-blur-md">
          <div>좌드래그: 이동 · 휠: 줌</div>
          <div>우드래그 / Q·E: 카메라 회전</div>
          <div>타일 클릭: 점령 테스트</div>
        </div>
      </div>

      {/* Right Engineer Control Drawer */}
      {panelOpen && (
        <aside className="pointer-events-auto absolute right-3 top-16 z-20 w-64 rounded-xl border border-stone-700/80 bg-stone-950/85 p-3.5 shadow-2xl backdrop-blur-md sm:right-5">
          <div className="mb-3">
            <div className="text-xs font-bold text-amber-300">{activeBiome.name}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-stone-400">
              {activeBiome.subtitle}
            </div>
          </div>

          {/* Sun Shadow Sliders */}
          <div className="space-y-2.5 border-t border-stone-800 pt-3">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-200">
              <span className="flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                실시간 태양 방위각
              </span>
              <span className="font-mono text-[11px] text-amber-300">{sunAzimuth}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={sunAzimuth}
              onChange={(e) => handleSunAzimuth(Number(e.target.value))}
              className="w-full accent-amber-400"
            />

            <div className="flex items-center justify-between text-xs font-semibold text-stone-200">
              <span>태양 고도 (그림자 길이)</span>
              <span className="font-mono text-[11px] text-amber-300">{sunElevation}°</span>
            </div>
            <input
              type="range"
              min={16}
              max={72}
              value={sunElevation}
              onChange={(e) => handleSunElevation(Number(e.target.value))}
              className="w-full accent-amber-400"
            />

            <div className="flex items-center justify-between pt-1 text-xs font-semibold text-stone-200">
              <span className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                사각 영토 그리드 농도
              </span>
              <span className="font-mono text-[11px] text-sky-300">
                {Math.round(gridOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={gridOpacity}
              onChange={(e) => handleGridOpacity(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Live Grayscale Heightmap Preview */}
          <div className="mt-3.5 border-t border-stone-800 pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-stone-300">
              <span>현재 시즌 하이트맵 (256×256)</span>
              <span className="text-[10px] text-stone-500">PNG 1장 교체식</span>
            </div>
            <div className="overflow-hidden rounded-lg border border-stone-700/80 bg-stone-900">
              <canvas
                ref={heightPreviewRef}
                className="block h-32 w-full object-cover"
              />
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-stone-400">
              밝을수록 높은 산맥, 어두울수록 평원·강. 시즌마다 이 흑백 지도 1장만 바꾸면 새 3D 대륙이 생성됩니다.
            </p>
          </div>
        </aside>
      )}

      {/* Bottom-Left Selected Tile Inspector + Live Capture Test */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex flex-col gap-2 sm:bottom-5 sm:left-5">
        {hoverTile && (
          <div className="w-fit rounded-md border border-stone-700/70 bg-stone-950/75 px-2.5 py-1 font-mono text-[11px] text-stone-300 backdrop-blur-md">
            좌표 ({hoverTile.gx}, {hoverTile.gz}) · 고도 {hoverTile.elevation.toFixed(1)}m ·{" "}
            {hoverTile.isWater
              ? "강물 (도하 필요)"
              : hoverTile.passable
                ? `행군 가능 · Lv.${hoverTile.level}`
                : "험준 산맥 (통행 불가)"}
          </div>
        )}

        {selectedTile && (
          <div className="w-80 rounded-xl border border-amber-500/45 bg-stone-950/90 p-3.5 shadow-2xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-amber-100">
                    {selectedTile.label
                      ? `${selectedTile.label} · ${STRUCTURE_LABEL[selectedTile.structure]}`
                      : STRUCTURE_LABEL[selectedTile.structure]}
                  </span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                    Lv.{selectedTile.level}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-400">
                  <span>
                    좌표 ({selectedTile.gx}, {selectedTile.gz})
                  </span>
                  <span>·</span>
                  <span>고도 {selectedTile.elevation.toFixed(1)}m</span>
                </div>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  OWNER_META[selectedTile.owner].badge
                }`}
              >
                {OWNER_META[selectedTile.owner].name}
              </span>
            </div>

            {selectedTile.passable ? (
              <div className="mt-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCapture(1)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500/90 px-2 py-1.5 text-xs font-bold text-stone-950 transition hover:bg-amber-400"
                >
                  <Flag className="h-3.5 w-3.5" />
                  촉한 점령
                </button>
                <button
                  type="button"
                  onClick={() => handleCapture(2)}
                  className="flex-1 rounded-lg border border-violet-400/50 bg-violet-500/25 px-2 py-1.5 text-xs font-bold text-violet-100 transition hover:bg-violet-500/40"
                >
                  조위 점령
                </button>
                <button
                  type="button"
                  onClick={() => handleCapture(3)}
                  className="flex-1 rounded-lg border border-sky-400/50 bg-sky-500/25 px-2 py-1.5 text-xs font-bold text-sky-100 transition hover:bg-sky-500/40"
                >
                  손오 점령
                </button>
              </div>
            ) : (
              <p className="mt-2.5 rounded-lg bg-stone-900/90 px-2.5 py-1.5 text-[11px] text-stone-400">
                {selectedTile.isWater
                  ? "수상 타일입니다. 나루터·교량 확보 후 도하할 수 있습니다."
                  : "천험의 산맥 지형입니다. 병력이 우회하거나 관문을 통해 돌파해야 합니다."}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
