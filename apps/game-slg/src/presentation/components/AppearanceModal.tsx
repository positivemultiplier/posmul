"use client";

import { useEffect, useRef, useState } from "react";
import {
  Castle,
  Check,
  Flag,
  Flame,
  Navigation,
  Palette,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  CASTLE_SKIN_CATALOG,
  COSMETICS_CHANGE_EVENT,
  equipKillStreakForAllSquads,
  equipMarchLineForAllSquads,
  KILL_STREAK_COSMETIC_CATALOG,
  loadCosmeticsLoadoutFromStorage,
  MARCH_FLAG_CATALOG,
  MARCH_LINE_CATALOG,
  resolveCastleSkinAssetUrl,
  resolveKillStreakSpecForSlot,
  resolveMarchFlagSpec,
  resolveMarchLineSpecForSlot,
  saveCosmeticsLoadoutToStorage,
  type CastleSkinId,
  type CosmeticCategoryId,
  type KillStreakCosmeticId,
  type MarchFlagSkinId,
  type MarchLineSkinId,
  type PlayerCosmeticsLoadout,
} from "@/domain/services/cosmetics-catalog";
import {
  SEASON1_FAIR_POWER_CAP,
  type CommanderSubscriptionTier,
  type DefeatBrandSkinId,
  type ForwardCampSkinId,
  type KillStreakSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { soundEngine } from "../assets/sound-engine";
import {
  drawAnimatedMarchArrowPath,
  drawMarchDestinationFlag,
} from "../canvas/live-battle-march-overlay";

export type AppearanceModalTab = "SUBSCRIPTION" | "COSMETICS" | "LORD_STYLE";

export interface LordAppearancePrefs {
  readonly castleSkin: "CLASSIC" | "DONATION_GOLD" | "IRON_FORTRESS" | "JADE_CITADEL";
  readonly bannerIcon: "WEI" | "SHU" | "WU" | "QUN" | "DONATION";
  readonly title: string;
  readonly forwardCampSkin?: ForwardCampSkinId;
  readonly previewSubscriptionTier?: CommanderSubscriptionTier;
}

type StudioTab = CosmeticCategoryId | "FAIR_CAP";

interface AppearanceModalProps {
  readonly nickname: string;
  readonly initialTab?: AppearanceModalTab;
  readonly initialCosmeticsLoadout?: PlayerCosmeticsLoadout | null;
  readonly onSaveCosmeticsLoadout?: (next: PlayerCosmeticsLoadout) => void;
  readonly activeKillStreakSkin?: KillStreakSkinId;
  readonly activeDefeatBrandSkin?: DefeatBrandSkinId;
  readonly onSelectKillStreakSkin?: (id: KillStreakSkinId) => void;
  readonly onSelectDefeatBrandSkin?: (id: DefeatBrandSkinId) => void;
  readonly onLaunchBrandPreviewOnMap?: () => void;
  readonly onClose: () => void;
}

function mapInitialTab(initialTab?: AppearanceModalTab): StudioTab {
  if (initialTab === "SUBSCRIPTION") return "CASTLE_SKIN";
  if (initialTab === "COSMETICS") return "KILL_STREAK";
  return "CASTLE_SKIN";
}

function LiveCosmeticCanvasPreview({
  category,
  marchFlagId,
  marchLineId,
  killStreakId,
}: {
  readonly category: Exclude<CosmeticCategoryId, "CASTLE_SKIN">;
  readonly marchFlagId: MarchFlagSkinId;
  readonly marchLineId: MarchLineSkinId;
  readonly killStreakId: KillStreakCosmeticId;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const render = () => {
      const nowMs = Date.now();
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 통일된 월드맵 초원 배경 그리드
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, "#3A4E31");
      bgGrad.addColorStop(0.55, "#4E6138");
      bgGrad.addColorStop(1, "#35442A");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(255, 248, 220, 0.08)";
      ctx.lineWidth = 1;
      for (let gx = -h; gx < w + h; gx += 44) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + h * 1.4, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx + h * 1.4, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }

      if (category === "MARCH_FLAG") {
        const flagSpec = resolveMarchFlagSpec(marchFlagId);
        // 중앙 깃발 줌인 프리뷰
        ctx.save();
        ctx.translate(w * 0.5, h * 0.6);
        ctx.scale(2.4, 2.4);
        drawMarchDestinationFlag({
          ctx,
          x: 0,
          y: 0,
          poleColor: flagSpec.poleColor,
          clothPrimary: flagSpec.clothPrimary,
          clothSecondary: flagSpec.clothSecondary,
          trimColor: flagSpec.trimColor,
          emblemText: flagSpec.emblemText,
          nowMs,
          opacity: 1,
        });
        ctx.restore();
      } else if (category === "MARCH_LINE") {
        const lineSpec = MARCH_LINE_CATALOG.find((c) => c.id === marchLineId) ?? MARCH_LINE_CATALOG[0]!;
        const flagSpec = resolveMarchFlagSpec(marchFlagId);
        const startX = w * 0.16;
        const startY = h * 0.68;
        const endX = w * 0.82;
        const endY = h * 0.34;

        drawAnimatedMarchArrowPath({
          ctx,
          x1: startX,
          y1: startY,
          x2: endX,
          y2: endY,
          strokeColor: lineSpec.strokeHex,
          glowColor: lineSpec.glowHex,
          chevronColor: lineSpec.chevronHex,
          chevronSpacingPx: lineSpec.chevronSpacingPx,
          lineWidth: 2.6 * lineSpec.lineWidthScale,
          dashed: false,
          nowMs,
          speedDivisor: 18,
          opacity: 0.96,
          showTargetReticle: true,
        });

        drawMarchDestinationFlag({
          ctx,
          x: endX,
          y: endY,
          poleColor: flagSpec.poleColor,
          clothPrimary: flagSpec.clothPrimary,
          clothSecondary: flagSpec.clothSecondary,
          trimColor: flagSpec.trimColor,
          emblemText: flagSpec.emblemText,
          nowMs,
          opacity: 0.98,
        });

        // 출발 측 아군 부대 마커
        ctx.fillStyle = "#1E3A5F";
        ctx.strokeStyle = "#FDE68A";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(startX, startY, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FFF7E2";
        ctx.font = "900 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("군", startX, startY + 0.5);
      } else {
        const streakSpec =
          KILL_STREAK_COSMETIC_CATALOG.find((c) => c.id === killStreakId) ??
          KILL_STREAK_COSMETIC_CATALOG[0]!;
        const cx = w * 0.5;
        const cy = h * 0.54;
        const pulse = 0.5 + 0.5 * Math.sin(nowMs / 260);

        // 바닥 광휘 링
        const auraGrad = ctx.createRadialGradient(cx, cy + 18, 6, cx, cy + 18, 72);
        auraGrad.addColorStop(0, `${streakSpec.primaryHex}88`);
        auraGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 18, 72 + pulse * 10, 30 + pulse * 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // 연참 캘리그라피 배너
        ctx.save();
        ctx.font = "900 28px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 5;
        ctx.strokeStyle = streakSpec.secondaryHex;
        ctx.strokeText(streakSpec.badgeTitle, cx, cy - 22);
        ctx.fillStyle = streakSpec.glowHex;
        ctx.fillText(streakSpec.badgeTitle, cx, cy - 22);

        ctx.font = "800 12px sans-serif";
        ctx.fillStyle = streakSpec.primaryHex;
        ctx.fillText("🔥 5연참 · 천하무쌍", cx, cy + 6);

        // 대사 말풍선
        ctx.fillStyle = "rgba(15, 23, 36, 0.88)";
        ctx.strokeStyle = `${streakSpec.primaryHex}99`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx - 110, cy + 28, 220, 26, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 11px sans-serif";
        ctx.fillText(`"${streakSpec.calloutQuote}"`, cx, cy + 41.5);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [category, marchFlagId, marchLineId, killStreakId]);

  return (
    <canvas
      ref={canvasRef}
      width={520}
      height={260}
      className="h-full w-full rounded-[3px] border border-[#BDA06E]/35 object-cover"
    />
  );
}

/**
 * MOD-06: 외형(치장) 통합 스튜디오 모달
 * - 레퍼런스 3단 구조: 좌측 카테고리 탭 | 중앙 실시간 월드 프리뷰 + 하단 정보 | 우측 보유 카드 리스트
 * - 기본(Default)을 충실히 기준점으로 두고, 그 위에 순수 치장(P2W 0%)을 통일감 있게 적용
 */
export function AppearanceModal({
  nickname,
  initialTab,
  initialCosmeticsLoadout,
  onSaveCosmeticsLoadout,
  onClose,
}: AppearanceModalProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>(() => mapInitialTab(initialTab));
  const [loadout, setLoadout] = useState<PlayerCosmeticsLoadout>(
    () => initialCosmeticsLoadout ?? loadCosmeticsLoadoutFromStorage()
  );
  const [selectedSquadSlot, setSelectedSquadSlot] = useState<number>(1);
  const [previewCastleId, setPreviewCastleId] = useState<CastleSkinId>(loadout.castleSkinId);
  const [previewFlagId, setPreviewFlagId] = useState<MarchFlagSkinId>(loadout.marchFlagId);
  const [previewLineId, setPreviewLineId] = useState<MarchLineSkinId>(
    resolveMarchLineSpecForSlot(loadout, 1).id
  );
  const [previewStreakId, setPreviewStreakId] = useState<KillStreakCosmeticId>(
    resolveKillStreakSpecForSlot(loadout, 1).id
  );
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialCosmeticsLoadout) {
      setLoadout(initialCosmeticsLoadout);
      setPreviewCastleId(initialCosmeticsLoadout.castleSkinId);
      setPreviewFlagId(initialCosmeticsLoadout.marchFlagId);
    }
  }, [initialCosmeticsLoadout]);

  useEffect(() => {
    const sync = () => setLoadout(loadCosmeticsLoadoutFromStorage());
    window.addEventListener(COSMETICS_CHANGE_EVENT, sync);
    return () => window.removeEventListener(COSMETICS_CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    setPreviewLineId(resolveMarchLineSpecForSlot(loadout, selectedSquadSlot).id);
    setPreviewStreakId(resolveKillStreakSpecForSlot(loadout, selectedSquadSlot).id);
  }, [selectedSquadSlot, loadout]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 1800);
  };

  const commitLoadout = (next: PlayerCosmeticsLoadout, msg: string) => {
    soundEngine.playClick();
    const saved = saveCosmeticsLoadoutToStorage(next);
    setLoadout(saved);
    onSaveCosmeticsLoadout?.(saved);
    flashNotice(msg);
  };

  const activeCastleSpec =
    CASTLE_SKIN_CATALOG.find((c) => c.id === previewCastleId) ?? CASTLE_SKIN_CATALOG[0]!;
  const activeFlagSpec = resolveMarchFlagSpec(previewFlagId);
  const activeLineSpec =
    MARCH_LINE_CATALOG.find((c) => c.id === previewLineId) ?? MARCH_LINE_CATALOG[0]!;
  const activeStreakSpec =
    KILL_STREAK_COSMETIC_CATALOG.find((c) => c.id === previewStreakId) ??
    KILL_STREAK_COSMETIC_CATALOG[0]!;

  const equippedLineForSlot = resolveMarchLineSpecForSlot(loadout, selectedSquadSlot).id;
  const equippedStreakForSlot = resolveKillStreakSpecForSlot(loadout, selectedSquadSlot).id;

  const isCurrentEquipped =
    activeTab === "CASTLE_SKIN"
      ? loadout.castleSkinId === previewCastleId
      : activeTab === "MARCH_FLAG"
        ? loadout.marchFlagId === previewFlagId
        : activeTab === "MARCH_LINE"
          ? equippedLineForSlot === previewLineId
          : activeTab === "KILL_STREAK"
            ? equippedStreakForSlot === previewStreakId
            : false;

  const handleEquipCurrent = () => {
    if (activeTab === "CASTLE_SKIN") {
      commitLoadout({ ...loadout, castleSkinId: previewCastleId }, `주성 외형 [${activeCastleSpec.name}] 적용!`);
    } else if (activeTab === "MARCH_FLAG") {
      commitLoadout({ ...loadout, marchFlagId: previewFlagId }, `행군 깃발 [${activeFlagSpec.name}] 적용!`);
    } else if (activeTab === "MARCH_LINE") {
      commitLoadout(
        {
          ...loadout,
          bySquadSlot: {
            ...loadout.bySquadSlot,
            [selectedSquadSlot]: { ...loadout.bySquadSlot[selectedSquadSlot], marchLineId: previewLineId },
          },
        },
        `부대 ${selectedSquadSlot} 행군선 [${activeLineSpec.name}] 적용!`
      );
    } else if (activeTab === "KILL_STREAK") {
      commitLoadout(
        {
          ...loadout,
          bySquadSlot: {
            ...loadout.bySquadSlot,
            [selectedSquadSlot]: { ...loadout.bySquadSlot[selectedSquadSlot], killStreakId: previewStreakId },
          },
        },
        `부대 ${selectedSquadSlot} 연참 외형 [${activeStreakSpec.name}] 적용!`
      );
    }
  };

  const handleEquipAllSquads = () => {
    if (activeTab === "MARCH_LINE") {
      commitLoadout(
        equipMarchLineForAllSquads(loadout, previewLineId),
        `전 부대 행군선 [${activeLineSpec.name}] 일괄 장착!`
      );
    } else if (activeTab === "KILL_STREAK") {
      commitLoadout(
        equipKillStreakForAllSquads(loadout, previewStreakId),
        `전 부대 연참 외형 [${activeStreakSpec.name}] 일괄 장착!`
      );
    }
  };

  const navItems: ReadonlyArray<{
    readonly id: StudioTab;
    readonly label: string;
    readonly icon: typeof Castle;
  }> = [
    { id: "CASTLE_SKIN", label: "주성 외형", icon: Castle },
    { id: "MARCH_FLAG", label: "행군 깃발", icon: Flag },
    { id: "MARCH_LINE", label: "행군선", icon: Navigation },
    { id: "KILL_STREAK", label: "연참 외형", icon: Flame },
    { id: "FAIR_CAP", label: "공정 상한", icon: ShieldCheck },
  ];

  const currentSpec =
    activeTab === "CASTLE_SKIN"
      ? activeCastleSpec
      : activeTab === "MARCH_FLAG"
        ? activeFlagSpec
        : activeTab === "MARCH_LINE"
          ? activeLineSpec
          : activeStreakSpec;

  const isSquadScoped = activeTab === "MARCH_LINE" || activeTab === "KILL_STREAK";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-2 backdrop-blur-md">
      <div className="slg-frame slg-modal-shell flex h-[86vh] max-h-[680px] w-full max-w-5xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37]/80 bg-[#101620]/98">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between border-b border-[#BDA06E]/45 bg-gradient-to-r from-[#1A202C] via-[#171D28] to-[#1D1812] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#F0D395]" />
            <h2 className="text-sm font-black tracking-wide text-[#FFF7E2]">외형</h2>
            <span className="rounded border border-[#DFC186]/50 bg-[#241E14]/85 px-2 py-0.5 text-[10px] font-bold text-[#F0D395]">
              {nickname}
            </span>
            <span className="rounded border border-emerald-400/50 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              P2W 0% · 순수 치장
            </span>
          </div>
          <div className="flex items-center gap-2">
            {notice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow">
                <Check className="h-3 w-3" /> {notice}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] hover:bg-slate-800 hover:text-white"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3단 본문 (좌측 탭 | 중앙 라이브 프리뷰 | 우측 아이템 리스트) */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* 좌측 카테고리 네비게이션 */}
          <aside className="flex w-[124px] shrink-0 flex-col border-r border-[#BDA06E]/30 bg-[#0D131C]/95 p-2 sm:w-[144px]">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveTab(item.id);
                    }}
                    className={`flex w-full items-center gap-2 rounded-[3px] px-2.5 py-2 text-left text-[11.5px] font-black transition ${
                      active
                        ? "border border-[#E7C67E]/85 bg-gradient-to-r from-[#8A6D3B]/90 to-[#5E4724]/80 text-[#FFF8E4] shadow"
                        : "border border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-auto rounded border border-slate-700/60 bg-slate-900/60 p-2 text-[9.5px] leading-relaxed text-slate-400">
              <div className="font-bold text-amber-200/90">2차 확장 예정</div>
              <div>행군 이펙트 · 진법 외형 · 문양 · 이모티콘</div>
            </div>
          </aside>

          {/* 중앙 + 우측 */}
          {activeTab === "FAIR_CAP" ? (
            <div className="flex-1 overflow-y-auto p-4 text-xs text-slate-200">
              <div className="rounded border border-emerald-500/40 bg-emerald-950/25 p-4">
                <div className="flex items-center gap-2 text-sm font-black text-emerald-200">
                  <ShieldCheck className="h-4 w-4" /> PosMul SLG 공정 상한 &amp; P2W 0% 헌장
                </div>
                <p className="mt-2 leading-relaxed text-slate-300">
                  모든 외형(주성·행군 깃발·행군선·연참 배너)은 전투력·자원·행군 속도에 0%의 영향만 미칩니다.
                  기본 외형을 가장 깔끔하고 통일감 있게 유지한 위에서 개성을 표현할 수 있습니다.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded border border-slate-700/70 bg-slate-900/80 p-2.5">
                    <div className="text-[10px] text-slate-400">시즌 1 부대 병력 상한</div>
                    <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                      {SEASON1_FAIR_POWER_CAP.maxSquadTroops.toLocaleString()}명/장수
                    </div>
                  </div>
                  <div className="rounded border border-slate-700/70 bg-slate-900/80 p-2.5">
                    <div className="text-[10px] text-slate-400">무장 레벨 상한</div>
                    <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                      Lv.{SEASON1_FAIR_POWER_CAP.maxGeneralLevel}
                    </div>
                  </div>
                  <div className="rounded border border-slate-700/70 bg-slate-900/80 p-2.5">
                    <div className="text-[10px] text-slate-400">전법 레벨 상한</div>
                    <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                      Lv.{SEASON1_FAIR_POWER_CAP.maxTacticLevel}
                    </div>
                  </div>
                  <div className="rounded border border-slate-700/70 bg-slate-900/80 p-2.5">
                    <div className="text-[10px] text-slate-400">치장 전투 보너스</div>
                    <div className="mt-0.5 font-mono text-sm font-black text-emerald-300">0% (순수 외형)</div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col sm:flex-row">
              {/* 중앙 라이브 프리뷰 스테이지 */}
              <div className="relative flex min-h-[260px] flex-1 flex-col justify-between overflow-hidden bg-[#151D26] p-3">
                <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[3px] border border-[#BDA06E]/35 bg-gradient-to-b from-[#2A3928] via-[#3A4D31] to-[#232F21]">
                  {activeTab === "CASTLE_SKIN" ? (
                    <div className="relative flex h-full w-full flex-col items-center justify-center p-4">
                      <div
                        className="pointer-events-none absolute h-40 w-64 rounded-full blur-2xl"
                        style={{ backgroundColor: `${activeCastleSpec.accentHex}28` }}
                      />
                      <img
                        src={resolveCastleSkinAssetUrl(activeCastleSpec.id, 1)}
                        alt={activeCastleSpec.name}
                        className="relative z-10 max-h-[220px] w-auto object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.65)]"
                      />
                      <span className="relative z-10 mt-2 rounded border border-[#D4AF37]/60 bg-[#121822]/85 px-2.5 py-0.5 text-[10.5px] font-black text-[#FEF08A]">
                        👑 {nickname} · {activeCastleSpec.name}
                      </span>
                    </div>
                  ) : (
                    <LiveCosmeticCanvasPreview
                      category={activeTab}
                      marchFlagId={previewFlagId}
                      marchLineId={previewLineId}
                      killStreakId={previewStreakId}
                    />
                  )}
                </div>

                {/* 중앙 하단 상세 정보 바 */}
                <div className="mt-2.5 rounded-[3px] border border-[#BDA06E]/40 bg-[#0D131B]/95 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-[#FFF7E2]">{currentSpec.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                        {currentSpec.isDefault ? "기본 외형" : "치장 외형"}
                      </span>
                      <span className="text-[10px] text-slate-400">{currentSpec.acquireLabel}</span>
                    </div>

                    {isSquadScoped && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="부대 선택"
                          value={selectedSquadSlot}
                          onChange={(e) => setSelectedSquadSlot(Number(e.target.value))}
                          className="rounded border border-[#BDA06E]/55 bg-[#192230] px-2 py-1 text-[11px] font-bold text-[#F8E7BF]"
                        >
                          {[1, 2, 3, 4, 5].map((slot) => (
                            <option key={slot} value={slot}>
                              부대 {slot}
                            </option>
                          ))}
                        </select>
                        {isCurrentEquipped && (
                          <span className="rounded border border-emerald-400/55 bg-emerald-950/75 px-2 py-1 text-[10px] font-black text-emerald-200">
                            장착 중
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{currentSpec.desc}</p>
                </div>
              </div>

              {/* 우측 아이템 카드 리스트 + 장착 CTA */}
              <div className="flex w-full shrink-0 flex-col border-t border-[#BDA06E]/30 bg-[#111722]/98 p-3 sm:w-[244px] sm:border-l sm:border-t-0">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300">보유 외형</span>
                  <span className="font-mono font-bold text-amber-200">
                    획득 완료{" "}
                    {activeTab === "CASTLE_SKIN"
                      ? `${CASTLE_SKIN_CATALOG.length}/${CASTLE_SKIN_CATALOG.length}`
                      : activeTab === "MARCH_FLAG"
                        ? `${MARCH_FLAG_CATALOG.length}/${MARCH_FLAG_CATALOG.length}`
                        : activeTab === "MARCH_LINE"
                          ? `${MARCH_LINE_CATALOG.length}/${MARCH_LINE_CATALOG.length}`
                          : `${KILL_STREAK_COSMETIC_CATALOG.length}/${KILL_STREAK_COSMETIC_CATALOG.length}`}
                  </span>
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                  {activeTab === "CASTLE_SKIN" &&
                    CASTLE_SKIN_CATALOG.map((item) => {
                      const selected = previewCastleId === item.id;
                      const equipped = loadout.castleSkinId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setPreviewCastleId(item.id);
                          }}
                          className={`relative flex w-full items-center gap-2.5 rounded-[3px] border p-2 text-left transition ${
                            selected
                              ? "border-[#F0D395] bg-[#262015]"
                              : "border-slate-700/80 bg-[#161E2B] hover:border-slate-500"
                          }`}
                        >
                          <img
                            src={item.assetUrl}
                            alt={item.name}
                            className="h-12 w-12 shrink-0 rounded border border-slate-700/70 bg-slate-900/80 object-contain p-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-black text-[#FFF7E2]">{item.name}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {item.isDefault ? "기본" : "치장"}
                            </div>
                          </div>
                          {equipped && (
                            <span className="rounded bg-emerald-700/90 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                              사용 중
                            </span>
                          )}
                        </button>
                      );
                    })}

                  {activeTab === "MARCH_FLAG" &&
                    MARCH_FLAG_CATALOG.map((item) => {
                      const selected = previewFlagId === item.id;
                      const equipped = loadout.marchFlagId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setPreviewFlagId(item.id);
                          }}
                          className={`relative flex w-full items-center gap-2.5 rounded-[3px] border p-2 text-left transition ${
                            selected
                              ? "border-[#F0D395] bg-[#262015]"
                              : "border-slate-700/80 bg-[#161E2B] hover:border-slate-500"
                          }`}
                        >
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded border text-sm font-black shadow-inner"
                            style={{
                              background: `linear-gradient(135deg, ${item.clothPrimary}, ${item.clothSecondary})`,
                              borderColor: item.trimColor,
                              color: item.trimColor,
                            }}
                          >
                            {item.emblemText}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-black text-[#FFF7E2]">{item.name}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {item.isDefault ? "기본 군기" : "치장 군기"}
                            </div>
                          </div>
                          {equipped && (
                            <span className="rounded bg-emerald-700/90 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                              사용 중
                            </span>
                          )}
                        </button>
                      );
                    })}

                  {activeTab === "MARCH_LINE" &&
                    MARCH_LINE_CATALOG.map((item) => {
                      const selected = previewLineId === item.id;
                      const equipped = equippedLineForSlot === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setPreviewLineId(item.id);
                          }}
                          className={`relative flex w-full items-center gap-2.5 rounded-[3px] border p-2 text-left transition ${
                            selected
                              ? "border-[#F0D395] bg-[#262015]"
                              : "border-slate-700/80 bg-[#161E2B] hover:border-slate-500"
                          }`}
                        >
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-slate-700 bg-slate-950 font-mono text-xs font-black"
                            style={{ color: item.chevronHex }}
                          >
                            &gt;&gt;&gt;
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-black text-[#FFF7E2]">{item.name}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {item.isDefault ? "기본 화살표" : "치장 행군선"}
                            </div>
                          </div>
                          {equipped && (
                            <span className="rounded bg-emerald-700/90 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                              사용 중
                            </span>
                          )}
                        </button>
                      );
                    })}

                  {activeTab === "KILL_STREAK" &&
                    KILL_STREAK_COSMETIC_CATALOG.map((item) => {
                      const selected = previewStreakId === item.id;
                      const equipped = equippedStreakForSlot === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setPreviewStreakId(item.id);
                          }}
                          className={`relative flex w-full items-center gap-2.5 rounded-[3px] border p-2 text-left transition ${
                            selected
                              ? "border-[#F0D395] bg-[#262015]"
                              : "border-slate-700/80 bg-[#161E2B] hover:border-slate-500"
                          }`}
                        >
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded border text-[10px] font-black"
                            style={{
                              background: `linear-gradient(135deg, ${item.primaryHex}44, ${item.secondaryHex})`,
                              borderColor: item.primaryHex,
                              color: item.glowHex,
                            }}
                          >
                            <Sparkles className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-black text-[#FFF7E2]">{item.name}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400">{item.badgeTitle}</div>
                          </div>
                          {equipped && (
                            <span className="rounded bg-emerald-700/90 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                              사용 중
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>

                {/* 하단 장착 / 일괄 장착 버튼 */}
                <div className="mt-2.5 flex flex-col gap-1.5 border-t border-slate-700/70 pt-2.5">
                  <button
                    type="button"
                    disabled={isCurrentEquipped}
                    onClick={handleEquipCurrent}
                    className={`w-full rounded-[3px] py-2 text-xs font-black transition ${
                      isCurrentEquipped
                        ? "border border-slate-600/70 bg-slate-800/80 text-slate-400"
                        : "tactics-btn-gold text-[#1A1205] hover:brightness-110"
                    }`}
                  >
                    {isCurrentEquipped
                      ? "사용 중"
                      : isSquadScoped
                        ? `부대 ${selectedSquadSlot} 장착`
                        : "장착하기"}
                  </button>
                  {isSquadScoped && (
                    <button
                      type="button"
                      onClick={handleEquipAllSquads}
                      className="w-full rounded-[3px] border border-[#DFC186]/70 bg-[#2C2314] py-1.5 text-[11px] font-black text-[#F6DFAA] hover:bg-[#3A2E1A]"
                    >
                      전 부대 일괄 장착
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
