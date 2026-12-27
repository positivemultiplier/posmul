"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  FileText,
  Lock,
  Palette,
  RotateCcw,
  ScrollText,
  Share2,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from "lucide-react";
import type {
  GeneralEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import { EQUIPMENT_CATALOG, getEquipmentByCode } from "@/domain/services/equipment-catalog";
import { getGeneralBuildProfile } from "@/domain/services/general-build-guide";
import { getTacticByName, TACTIC_SCALING_META, TACTICS_CATALOG } from "@/domain/services/tactics-catalog";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import {
  resolveGeneralEntranceClips,
  resolveGeneralMotionVideoUrl,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { SeamlessCinematicPlayer } from "./SeamlessCinematicPlayer";
import { SignatureSkillShowcaseCard } from "./SignatureSkillShowcaseCard";
import { soundEngine } from "../assets/sound-engine";

interface HeroDetailSheetProps {
  readonly generals: ReadonlyArray<GeneralEntity>;
  readonly initialIndex: number;
  readonly ownedByGeneralId: ReadonlyMap<string, PlayerGeneralEntity>;
  readonly equipments?: ReadonlyArray<PlayerEquipmentEntity>;
  readonly isPending?: boolean;
  readonly onOpenTraining?: (pgId: string) => void;
  readonly onUpgradeGeneral?: (params: {
    pgId: string;
    tactic1: string | null;
    tactic2: string | null;
    addMight: number;
    addIntellect: number;
    addLeadership: number;
    addSpeed: number;
  }) => void;
  readonly onEquipItem?: (equipmentId: string, pgId: string | null) => void;
  readonly onTrainExp?: (pgId: string) => void;
  readonly onClose: () => void;
}

const FACTION_META: Readonly<
  Record<GeneralEntity["faction"], { label: string; bg: string; border: string }>
> = {
  WEI: { label: "위", bg: "bg-[#2C4669]", border: "border-[#7AA6DE]" },
  SHU: { label: "촉", bg: "bg-[#245A45]", border: "border-[#6EC49F]" },
  WU: { label: "오", bg: "bg-[#753224]", border: "border-[#E38D74]" },
  QUN: { label: "군", bg: "bg-[#4A3B63]", border: "border-[#B89FE0]" },
};

const TROOP_KEYS: TroopType[] = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

function getBestTroopIcon(general: GeneralEntity): string {
  const best = TROOP_KEYS.find((t) => general.aptitudes[t] === "S") ?? "SPEAR";
  if (best === "CAVALRY") return "/assets/ui/units/unit-cavalry.svg";
  if (best === "SHIELD") return "/assets/ui/units/unit-shield.svg";
  if (best === "ARCHER") return "/assets/ui/units/unit-archer.svg";
  if (best === "SIEGE") return "/assets/ui/units/unit-siege.svg";
  return "/assets/ui/units/unit-spear.svg";
}

function getRoleBadges(general: GeneralEntity): [string, string] {
  if (general.intellect >= general.might + 8) return ["계략", "후열"];
  if (general.leadership >= general.might) return ["방어", "전열"];
  if (general.speed >= 88) return ["기습", "전열"];
  return ["병기", "주력"];
}

/**
 * AAA 정통 삼국지 SLG 풀페이지 세로형 무장 상세 화면
 * - 상단 풀블리드 일러스트 + 좌측 세로 이름·세력·각성 별 + 좌우 < > 무장 넘기기
 * - 원형 레벨 배지 · 체력 · 경험치 · 4대 속성(성장률) · 3단 전법 슬롯 · 병법 3칸
 * - 하단 4탭 [정보 | 장비 | 열전 | 외형] + [돌아가기]
 */
export function HeroDetailSheet({
  generals,
  initialIndex,
  ownedByGeneralId,
  equipments = [],
  isPending = false,
  onOpenTraining,
  onUpgradeGeneral,
  onEquipItem,
  onTrainExp,
  onClose,
}: HeroDetailSheetProps) {
  const [idx, setIdx] = useState(
    Math.max(0, Math.min(initialIndex, Math.max(0, generals.length - 1)))
  );
  const [bottomTab, setBottomTab] = useState<"INFO" | "EQUIP" | "BIO" | "SKIN">("INFO");
  const [copiedHint, setCopiedHint] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [entrancePlaying, setEntrancePlaying] = useState(true);
  const [entranceClipIdx, setEntranceClipIdx] = useState(0);
  const [entranceReplayKey, setEntranceReplayKey] = useState(0);
  const [inspectedSkill, setInspectedSkill] = useState<{
    readonly isSignature?: boolean;
    readonly slotIndex?: 1 | 2;
    readonly title: string;
    readonly badge: string;
    readonly desc: string;
    readonly canEdit: boolean;
  } | null>(null);
  const [quickTacticChoice, setQuickTacticChoice] = useState<string>("");

  // ESC 키로 상세 화면만 깔끔히 닫기 (뒤쪽 창고 모달 유지)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft" && generals.length > 1) {
        soundEngine.playClick();
        setInspectedSkill(null);
        setIdx((prev) => (prev - 1 + generals.length) % generals.length);
      } else if (e.key === "ArrowRight" && generals.length > 1) {
        soundEngine.playClick();
        setInspectedSkill(null);
        setIdx((prev) => (prev + 1) % generals.length);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [generals.length, onClose]);

  const general = generals[idx];
  if (!general) return null;

  const pg = ownedByGeneralId.get(general.id) ?? null;
  const portraitSrc = resolveGeneralPortraitUrl(general);
  const entranceClips = resolveGeneralEntranceClips(general);
  const motionVideoSrc = resolveGeneralMotionVideoUrl(general);
  const canPlayEntrance = Boolean(entranceClips.length > 0 && motionEnabled && entrancePlaying);
  const canPlayMotionVideo = Boolean(!canPlayEntrance && motionVideoSrc && motionEnabled);
  const fac = FACTION_META[general.faction];
  const profile = getGeneralBuildProfile(general);
  const [role1, role2] = getRoleBadges(general);

  const level = pg?.level ?? 1;
  const stars = pg?.stars ?? 0;
  const stamina = Math.min(100, pg?.stamina ?? 100);
  const maxStamina = 100;
  const exp = pg?.exp ?? 0;
  const nextExp = Math.max(250, level * 250);

  // 레벨·보너스 반영 실전 스탯 & 성장률
  const mightGrowth = Number((general.might * 0.021).toFixed(2));
  const intGrowth = Number((general.intellect * 0.02).toFixed(2));
  const ldrGrowth = Number((general.leadership * 0.022).toFixed(2));
  const spdGrowth = Number((general.speed * 0.019).toFixed(2));

  const effMight = Math.round(general.might + (level - 1) * mightGrowth + (pg?.bonusMight ?? 0));
  const effInt = Math.round(general.intellect + (level - 1) * intGrowth + (pg?.bonusIntellect ?? 0));
  const effLdr = Math.round(general.leadership + (level - 1) * ldrGrowth + (pg?.bonusLeadership ?? 0));
  const effSpd = Math.round(general.speed + (level - 1) * spdGrowth + (pg?.bonusSpeed ?? 0));

  const tactic1Spec = pg?.equippedTactic1 ? getTacticByName(pg.equippedTactic1) : null;
  const tactic2Spec = pg?.equippedTactic2 ? getTacticByName(pg.equippedTactic2) : null;
  const tacticLv = pg?.tacticLevel ?? 1;

  const goPrev = () => {
    soundEngine.playClick();
    setInspectedSkill(null);
    setEntranceClipIdx(0);
    setEntrancePlaying(true);
    setIdx((prev) => (prev - 1 + generals.length) % generals.length);
  };
  const goNext = () => {
    soundEngine.playClick();
    setInspectedSkill(null);
    setEntranceClipIdx(0);
    setEntrancePlaying(true);
    setIdx((prev) => (prev + 1) % generals.length);
  };

  const heroEquips = pg ? equipments.filter((e) => e.equippedPgId === pg.id) : [];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/88 p-2 backdrop-blur-md"
    >
      <div className="relative flex h-[88vh] max-h-[820px] w-full max-w-[460px] flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/55 bg-[#16181D] shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
        {/* ============================================================
            상단 풀블리드 AAA 일러스트 / 듀얼버퍼 심리스 3D 등장 시네마틱 (원본 풀프레임 100% · 크기 점프 0px!)
           ============================================================ */}
        <div className="relative h-[340px] w-full shrink-0 overflow-hidden bg-[#0D1016] sm:h-[380px]">
          <SeamlessCinematicPlayer
            clips={entranceClips}
            idleLoopUrl={motionVideoSrc}
            posterUrl={portraitSrc}
            alt={general.name}
            playEntrance={motionEnabled}
            motionEnabled={motionEnabled}
            replayKey={entranceReplayKey}
            enableNativeAudio={true}
            playbackRate={1.0}
            onActiveClipChange={setEntranceClipIdx}
            onEntranceComplete={() => {
              setEntrancePlaying(false);
              soundEngine.setCinematicDucking(false);
            }}
          >
            {/* 고유 전법 시전 시네마틱 캘리그래피 배너 */}
            {canPlayEntrance && (
              <div className="pointer-events-none absolute inset-x-0 bottom-11 z-10 flex justify-center px-4">
                <div className="flex items-center gap-2 rounded-[2px] border border-[#F3D58E]/85 bg-gradient-to-r from-black/20 via-[#24160A]/92 to-black/20 px-4 py-1.5 shadow-[0_0_24px_rgba(245,158,11,0.55)] backdrop-blur-[2px]">
                  <Swords className="h-3.5 w-3.5 text-amber-300" />
                  <span className="text-[10px] font-bold tracking-widest text-amber-300/90">
                    고유 전법
                  </span>
                  <span className="font-serif text-sm font-black tracking-[0.18em] text-[#FFF4D1] drop-shadow">
                    {general.skillName}
                  </span>
                </div>
              </div>
            )}
          </SeamlessCinematicPlayer>

          {/* 우상단 등장 시네마틱 다시보기 & 동태 전환 칩 */}
          {portraitSrc && (
            <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
              {entranceClips.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.setCinematicDucking(true);
                    setMotionEnabled(true);
                    setEntranceClipIdx(0);
                    setEntrancePlaying(true);
                    setEntranceReplayKey((k) => k + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-red-400/80 bg-gradient-to-r from-red-950/90 to-amber-950/90 px-2.5 py-1 text-[10px] font-black text-amber-200 shadow-md backdrop-blur-sm transition hover:brightness-125"
                >
                  <Zap className="h-3 w-3 text-amber-300" />
                  {canPlayEntrance ? `등장 연출 ${entranceClipIdx + 1}/${entranceClips.length}` : "등장 연출"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setMotionEnabled((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black shadow-md backdrop-blur-sm transition ${
                  motionEnabled
                    ? "border-amber-300/80 bg-amber-950/75 text-amber-200"
                    : "border-slate-500/60 bg-black/65 text-slate-300 hover:text-white"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {canPlayEntrance
                  ? "3D 시네마틱 ON"
                  : canPlayMotionVideo
                    ? "대기 루프 ON"
                    : motionEnabled
                      ? "동태 ON"
                      : "정지"}
              </button>
            </div>
          )}

          {/* 하단 다크 그라데이션 페이드 (레퍼런스처럼 자연스럽게 UI로 녹아듦) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#16181D] via-[#16181D]/65 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/50 to-transparent" />

          {/* 좌상단: 세력 리본 + 세로 무장명 + 각성 5별 세로열 */}
          <div className="absolute left-3 top-3 flex items-start gap-2">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 items-center justify-center border font-serif text-sm font-black text-[#FFF7E2] shadow-md ${fac.bg} ${fac.border}`}
              >
                {fac.label}
              </div>
              <div className="mt-1 flex flex-col items-center rounded-[2px] bg-black/65 px-1.5 py-2 backdrop-blur-[2px]">
                {general.name.split("").map((ch, i) => (
                  <span
                    key={i}
                    className="font-serif text-[15px] font-bold leading-tight text-[#F5ECD7] drop-shadow"
                  >
                    {ch}
                  </span>
                ))}
              </div>
              {/* 주력 병종 원형 마크 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getBestTroopIcon(general)}
                alt="병종"
                className="mt-1.5 h-7 w-7 rounded-full border border-[#DFC186]/70 bg-black/80 p-0.5 shadow"
              />
            </div>

            {/* 각성/등급 세로 별 5개 */}
            <div className="mt-1 flex flex-col gap-1">
              {Array.from({ length: Math.max(3, general.rarity) }).map((_, i) => {
                const lit = pg ? i < stars : i < general.rarity;
                return (
                  <span
                    key={i}
                    className={`h-3.5 w-3.5 rotate-45 border transition ${
                      lit
                        ? "border-[#FFE5A8] bg-gradient-to-b from-[#FACC15] to-[#B45309] shadow-[0_0_8px_rgba(250,204,21,0.8)]"
                        : "border-slate-500/70 bg-black/55"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* 좌우 무장 전환 화살표 (< >) */}
          {generals.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="이전 무장"
                className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-[#F0D395] backdrop-blur-xs transition hover:bg-black/75"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="다음 무장"
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-[#F0D395] backdrop-blur-xs transition hover:bg-black/75"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          {/* 일러스트 하단 오버레이: [조합 · 공략 · 공유] & 우측 역할 태그 */}
          <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {pg && onOpenTraining && (
                <button
                  type="button"
                  onClick={() => onOpenTraining(pg.id)}
                  title="육성·전법 관리"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-[#BDA06E]/55 bg-black/70 text-[#EFE7D6] hover:border-[#F0D395]"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setBottomTab("BIO");
                }}
                className="rounded-full border border-[#6E7A8A]/60 bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-[#E5E9F0] hover:border-[#DFC186]"
              >
                조합 · 공략
              </button>
              <button
                type="button"
                title="무장 정보 클립보드 복사"
                onClick={() => {
                  soundEngine.playClick();
                  const subTactics = pg
                    ? [pg.equippedTactic1, pg.equippedTactic2].filter(Boolean).join("/")
                    : "";
                  const shareText = `[${fac.label}] ${general.name} (${general.rarity}★${pg ? ` · Lv.${level} · 돌파 ${stars}★` : ""}) | 무력 ${effMight} · 지력 ${effInt} · 통솔 ${effLdr} · 선공 ${effSpd} | 고유전법: ${general.skillName}${subTactics ? ` · 보조전법: ${subTactics}` : ""}`;
                  if (typeof navigator !== "undefined" && navigator.clipboard) {
                    navigator.clipboard.writeText(shareText).catch(() => undefined);
                  }
                  setCopiedHint(true);
                  window.setTimeout(() => setCopiedHint(false), 1600);
                }}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-[#6E7A8A]/60 bg-black/70 text-[#E5E9F0] hover:border-[#DFC186]"
              >
                <Share2 className="h-3 w-3" />
              </button>
              {copiedHint && <span className="text-[10px] font-bold text-amber-300">클립보드에 복사됨!</span>}
            </div>

            <div className="flex items-center gap-1">
              <span className="rounded-[2px] border border-sky-400/50 bg-[#1B2B42]/90 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                {role1}
              </span>
              <span className="rounded-[2px] border border-amber-500/50 bg-[#3B2618]/90 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                {role2}
              </span>
            </div>
          </div>
        </div>

        {/* ============================================================
            본문 스크롤 영역 (탭: 정보 / 장비 / 열전 / 외형)
           ============================================================ */}
        <div className="flex-1 space-y-3 overflow-y-auto px-3.5 pb-3 pt-1">
          {bottomTab === "INFO" && (
            <>
              {/* 원형 레벨 + 체력 + 경험치 + 훈련/교체 스트립 */}
              <div className="flex items-center gap-3 rounded-[3px] border border-[#343A46] bg-[#1D2027] px-3 py-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#C8A96E] bg-[#14161B] font-mono text-lg font-black text-[#F5DDA6] shadow-inner">
                  {pg ? level : "—"}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#AEB6C2]">체력</span>
                    <span className="font-mono font-semibold text-[#EFE7D6]">
                      {pg ? `${stamina}/${maxStamina}` : "미획득"}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-black/60">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${pg ? Math.min(100, (stamina / maxStamina) * 100) : 0}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#AEB6C2]">경험치</span>
                    <span className="font-mono text-[10px] text-[#C8D0DC]">
                      {pg ? `${exp}/${nextExp}` : "등용관 획득"}
                    </span>
                  </div>
                </div>
                {pg && onTrainExp ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playLevelupChime();
                      onTrainExp(pg.id);
                    }}
                    className="flex shrink-0 flex-col items-center rounded border border-[#C8A96E]/55 bg-[#26231C] px-2.5 py-1.5 text-[10px] font-bold text-[#F0D395] hover:bg-[#332E24] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    훈련
                  </button>
                ) : (
                  <span className="shrink-0 rounded bg-stone-800 px-2 py-1 text-[10px] font-bold text-stone-400">
                    {pg ? "보유중" : "미보유"}
                  </span>
                )}
              </div>

              {/* 기본 속성 2×2 표 (성장률 초록색 표시!) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#C8D0DC]">기본 속성</span>
                  {pg && onOpenTraining && (
                    <button
                      type="button"
                      onClick={() => onOpenTraining(pg.id)}
                      className="rounded-[2px] border border-[#5B6575] bg-[#242933] px-2.5 py-0.5 text-[10px] font-bold text-[#EFE7D6] hover:border-[#DFC186]"
                    >
                      ↗ 속성치 · 육성
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-[3px] border border-[#2C313B] bg-[#1B1E24] px-3 py-2.5 text-xs">
                  <AttrCell icon={<Swords className="h-3.5 w-3.5 text-slate-300" />} label="무력" val={effMight} growth={mightGrowth} />
                  <AttrCell icon={<Sparkles className="h-3.5 w-3.5 text-slate-300" />} label="지력" val={effInt} growth={intGrowth} />
                  <AttrCell icon={<Shield className="h-3.5 w-3.5 text-slate-300" />} label="통솔" val={effLdr} growth={ldrGrowth} />
                  <AttrCell icon={<Zap className="h-3.5 w-3.5 text-slate-300" />} label="선공" val={effSpd} growth={spdGrowth} />
                </div>
              </div>

              {/* 3단 전법 슬롯 (클릭 시 현재 무장 스킬 상세 팝업 → 원할 때만 동일 무장 육성 이동!) */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    const pct = Math.round(general.skillRate <= 1 ? general.skillRate * 100 : general.skillRate);
                    setInspectedSkill({
                      isSignature: true,
                      title: general.skillName,
                      badge: `고유 전법 · 발동 ${pct}% · Lv.${tacticLv}`,
                      desc: general.skillDesc,
                      canEdit: Boolean(pg && onOpenTraining),
                    });
                  }}
                  className="flex w-full items-center justify-between rounded-[3px] border border-[#C8A96E]/75 bg-gradient-to-r from-[#2A261E] to-[#1D2026] px-3 py-2.5 text-left transition hover:brightness-110"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DFC186] bg-black/60 font-mono text-[11px] font-black text-[#F4D89C]">
                      {tacticLv}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#FFF3D1]">{general.skillName}</p>
                      <p className="line-clamp-1 text-[10px] text-[#AEB6C2]">{general.skillDesc}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded border border-amber-400/50 bg-amber-950/60 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                    고유
                  </span>
                </button>

                <TacticSlotRow
                  levelBadge={tactic1Spec ? String(tacticLv) : null}
                  title={
                    tactic1Spec
                      ? tactic1Spec.name
                      : pg
                        ? "보조 전법 1 (클릭해 확인/장착)"
                        : "보조 전법 1 (등용 후 장착 가능)"
                  }
                  sub={tactic1Spec ? tactic1Spec.description : "보유 무장 육성에서 보조 전법을 장착할 수 있습니다"}
                  locked={!pg}
                  onClick={() => {
                    soundEngine.playClick();
                    setQuickTacticChoice(pg?.equippedTactic1 ?? profile.bestTactics[0] ?? "");
                    setInspectedSkill({
                      slotIndex: 1,
                      title: tactic1Spec ? tactic1Spec.name : `${general.name} · 보조 전법 1`,
                      badge: tactic1Spec ? `${tactic1Spec.grade}급 · 발동 ${tactic1Spec.triggerRate}%` : "미장착 슬롯",
                      desc: tactic1Spec
                        ? tactic1Spec.description
                        : `${general.name}의 추천 전법(${profile.bestTactics.join(" / ")})을 바로 선택해 장착할 수 있습니다.`,
                      canEdit: Boolean(pg && (onUpgradeGeneral || onOpenTraining)),
                    });
                  }}
                />
                <TacticSlotRow
                  levelBadge={tactic2Spec ? String(tacticLv) : null}
                  title={tactic2Spec ? tactic2Spec.name : pg ? "보조 전법 2 (클릭해 확인/장착)" : "보조 전법 2 (등용 후 장착 가능)"}
                  sub={tactic2Spec ? tactic2Spec.description : "클릭해서 보조 전법을 바로 장착하거나 교체하세요"}
                  locked={!pg}
                  onClick={() => {
                    soundEngine.playClick();
                    setQuickTacticChoice(pg?.equippedTactic2 ?? profile.bestTactics[1] ?? "");
                    setInspectedSkill({
                      slotIndex: 2,
                      title: tactic2Spec ? tactic2Spec.name : `${general.name} · 보조 전법 2`,
                      badge: tactic2Spec ? `${tactic2Spec.grade}급 · 발동 ${tactic2Spec.triggerRate}%` : "보조 전법 슬롯",
                      desc: tactic2Spec
                        ? tactic2Spec.description
                        : `${general.name}의 두 번째 보조 전법을 바로 선택해 장착할 수 있습니다.`,
                      canEdit: Boolean(pg && (onUpgradeGeneral || onOpenTraining)),
                    });
                  }}
                />

                {/* 선택된 전법 인라인 상세 팝업 (고유 전법 클릭 시 3D 시네마틱 세트 카드!) */}
                {inspectedSkill &&
                  (inspectedSkill.isSignature ? (
                    <SignatureSkillShowcaseCard
                      general={general}
                      tacticLevel={tacticLv}
                      canEdit={inspectedSkill.canEdit}
                      onPlayCinematic={() => {
                        soundEngine.setCinematicDucking(true);
                        setMotionEnabled(true);
                        setEntranceClipIdx(0);
                        setEntrancePlaying(true);
                        setEntranceReplayKey((k) => k + 1);
                      }}
                      onOpenTraining={pg && onOpenTraining ? () => onOpenTraining(pg.id) : undefined}
                      onClose={() => setInspectedSkill(null)}
                    />
                  ) : (
                    <div className="rounded-[3px] border border-[#E8CFA0]/70 bg-[#111419] p-3 text-xs shadow-lg">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {inspectedSkill.badge}
                          </span>
                          <p className="mt-1 text-sm font-black text-[#FFF7E2]">{inspectedSkill.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInspectedSkill(null)}
                          className="text-[11px] text-slate-400 hover:text-white"
                        >
                          닫기 ✕
                        </button>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-[#CFD6E0]">{inspectedSkill.desc}</p>
                      {pg && inspectedSkill.slotIndex && onUpgradeGeneral && (
                        <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2">
                          <select
                            value={quickTacticChoice}
                            onChange={(e) => setQuickTacticChoice(e.target.value)}
                            className="w-full rounded-[2px] border border-[#536478] bg-[#161D27] px-2 py-1.5 text-xs text-[#FFF7E2]"
                          >
                            <option value="">-- 장착 해제 --</option>
                            {TACTICS_CATALOG.map((t) => (
                              <option key={t.id} value={t.name}>
                                {profile.bestTactics.includes(t.name) ? "★추천 " : ""}[{t.category}·{TACTIC_SCALING_META[t.scaling].label}] {t.name} ({t.triggerRate}%)
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              soundEngine.playClick();
                              const nextT1 =
                                inspectedSkill.slotIndex === 1
                                  ? quickTacticChoice || null
                                  : pg.equippedTactic1 ?? null;
                              const nextT2 =
                                inspectedSkill.slotIndex === 2
                                  ? quickTacticChoice || null
                                  : pg.equippedTactic2 ?? null;
                              onUpgradeGeneral({
                                pgId: pg.id,
                                tactic1: nextT1,
                                tactic2: nextT2,
                                addMight: 0,
                                addIntellect: 0,
                                addLeadership: 0,
                                addSpeed: 0,
                              });
                              setInspectedSkill(null);
                            }}
                            className="tactics-btn-gold w-full rounded-[2px] py-1.5 text-center text-xs font-black disabled:opacity-45"
                          >
                            보조 전법 {inspectedSkill.slotIndex} 즉시 장착 적용
                          </button>
                        </div>
                      )}
                      {inspectedSkill.canEdit && pg && onOpenTraining && (
                        <button
                          type="button"
                          onClick={() => onOpenTraining(pg.id)}
                          className="mt-2 w-full rounded-[2px] border border-[#BDA06E]/55 bg-[#1B222C] py-1.5 text-center text-[11px] font-bold text-[#F0D395] hover:bg-[#252E3B]"
                        >
                          {general.name} 상세 육성 · 보물 · 스탯 배분 열기 ▸
                        </button>
                      )}
                    </div>
                  ))}
              </div>

              {/* 병법(병서) 3칸 스트립 (레퍼런스 하단 시그니처 바!) */}
              <div className="flex items-stretch overflow-hidden rounded-[3px] border border-[#464D5A] bg-[#20242C]">
                <div className="flex w-10 shrink-0 flex-col items-center justify-center border-r border-[#464D5A] bg-[#2B251E] py-2">
                  <span className="font-serif text-[11px] font-bold leading-tight text-[#E8CFA0]">
                    병<br />법
                  </span>
                  <span className="mt-0.5 rounded bg-red-800 px-1 text-[8px] font-black text-amber-100">
                    書
                  </span>
                </div>
                <div className="grid flex-1 grid-cols-3 divide-x divide-[#343A46]">
                  {[
                    { name: "기정", unlockLv: 1 },
                    { name: "용병", unlockLv: 10 },
                    { name: "군략", unlockLv: 20 },
                  ].map((book, bIdx) => {
                    const opened = Boolean(pg && level >= book.unlockLv);
                    return (
                      <div
                        key={book.name}
                        className="flex flex-col items-center justify-center py-2.5 text-center"
                      >
                        {opened ? (
                          <>
                            <BookOpen className="h-5 w-5 text-[#E8CFA0]" />
                            <span className="mt-1 text-[10px] font-bold text-[#EFE7D6]">
                              {book.name} {bIdx + 1}책
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4 text-slate-500" />
                            <span className="mt-1 text-[9px] text-slate-400">Lv.{book.unlockLv} 개방</span>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {bottomTab === "EQUIP" && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#F0D395]">
                장착 중인 보물 ({heroEquips.length}/3)
              </p>
              {!pg ? (
                <p className="rounded border border-slate-700 bg-[#1B1E24] p-4 text-center text-xs text-slate-400">
                  무장을 획득한 뒤 무기·명마·병서를 장착할 수 있습니다.
                </p>
              ) : (
                <div className="space-y-2">
                  {equipments.length === 0 ? (
                    <p className="rounded border border-slate-700 bg-[#1B1E24] p-4 text-center text-xs text-slate-400">
                      보유 중인 장비가 없습니다. 내정 대장간에서 단조해 보세요!
                    </p>
                  ) : (
                    [...equipments]
                      .sort((a, b) => {
                        const rank = (eq: PlayerEquipmentEntity) =>
                          eq.equippedPgId === pg.id ? 0 : !eq.equippedPgId ? 1 : 2;
                        return rank(a) - rank(b) || b.rarity - a.rarity;
                      })
                      .map((eq) => {
                        const spec = getEquipmentByCode(eq.itemCode) ?? EQUIPMENT_CATALOG[0];
                        const equippedHere = eq.equippedPgId === pg.id;
                        const equippedElsewhere = Boolean(eq.equippedPgId && !equippedHere);
                        return (
                          <div
                            key={eq.id}
                            className={`flex items-center justify-between gap-2 rounded border p-2.5 ${
                              equippedHere
                                ? "border-emerald-400/55 bg-emerald-950/25"
                                : "border-[#3B4250] bg-[#1C2027]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-[#FFF3D1]">
                                  {spec?.name ?? eq.itemCode} ({eq.rarity}★)
                                </p>
                                {equippedElsewhere && (
                                  <span className="shrink-0 rounded bg-amber-950/75 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                    타 무장 장착중
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[10px] text-slate-300">{spec?.passiveDesc}</p>
                            </div>
                            {onEquipItem && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => onEquipItem(eq.id, equippedHere ? null : pg.id)}
                                className={`shrink-0 rounded px-2.5 py-1 text-[10px] font-bold ${
                                  equippedHere
                                    ? "border border-red-400/60 bg-red-950/60 text-red-200"
                                    : "tactics-btn-gold"
                                }`}
                              >
                                {equippedHere ? "해제" : equippedElsewhere ? "교체 장착" : "장착"}
                              </button>
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
              )}
            </div>
          )}

          {bottomTab === "BIO" && (
            <div className="space-y-3 rounded border border-[#343A46] bg-[#1C2027] p-3.5 text-xs">
              <div>
                <p className="font-bold text-[#F0D395]">무장 열전 & 전술 역할</p>
                <p className="mt-1 leading-relaxed text-[#D0D7E2]">{profile.loreDesc}</p>
              </div>
              <div>
                <p className="font-bold text-[#F0D395]">추천 정답 전법 조합</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {profile.bestTactics.map((t) => (
                    <span
                      key={t}
                      className="rounded border border-[#C8A96E]/55 bg-[#2A251B] px-2.5 py-1 text-[11px] font-bold text-[#FFF3D1]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-bold text-[#F0D395]">5대 병종 적성</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TROOP_KEYS.map((k) => (
                    <span
                      key={k}
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                        general.aptitudes[k] === "S"
                          ? "border-amber-400/70 bg-amber-950/60 text-amber-200"
                          : "border-slate-700 bg-slate-900 text-slate-300"
                      }`}
                    >
                      {TROOP_LABELS[k]} {general.aptitudes[k]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {bottomTab === "SKIN" && (
            <div className="space-y-2.5 rounded border border-[#343A46] bg-[#1C2027] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-bold text-[#F0D395]">
                  <Palette className="h-4 w-4" />
                  {general.name} 외형 · 동태(動態) 모션 스킨
                </p>
                <span className="rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  순수 치장 · 능력치 무관
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setMotionEnabled(false);
                  }}
                  className={`rounded border p-2.5 text-left transition ${
                    !motionEnabled
                      ? "border-[#E8CFA0] bg-[#2D2518] text-[#FFF3D1]"
                      : "border-[#343A46] bg-[#14171D] text-slate-300 hover:border-[#6B7280]"
                  }`}
                >
                  <p className="text-xs font-black">기본 정식 외형</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">AAA 3:4 고정 키아트</p>
                  <span className="mt-2 inline-block rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold text-[#DFC186]">
                    {!motionEnabled ? "적용 중" : "기본 보유"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setMotionEnabled(true);
                    setEntrancePlaying(true);
                    setEntranceReplayKey((k) => k + 1);
                  }}
                  className={`rounded border p-2.5 text-left transition ${
                    motionEnabled
                      ? "border-amber-300 bg-gradient-to-b from-[#3A2B15] to-[#211A10] text-[#FFF3D1]"
                      : "border-[#343A46] bg-[#14171D] text-slate-300 hover:border-amber-400/60"
                  }`}
                >
                  <p className="flex items-center gap-1 text-xs font-black text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    전장 각성 동태
                  </p>
                  <p className="mt-0.5 text-[10px] text-amber-100/80">
                    {motionVideoSrc ? "720p 심리스 루프 모션" : "동태 모션 출시 예정"}
                  </p>
                  <span className="mt-2 inline-block rounded bg-amber-950/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                    {motionVideoSrc
                      ? motionEnabled
                        ? "동태 미리보기 중"
                        : "미리보기 · 적용"
                      : "준비 중"}
                  </span>
                </button>
              </div>

              <p className="text-[10.5px] leading-relaxed text-slate-400">
                동태 스킨은 전투력에 영향을 주지 않는 순수 치장 외형이며, 치장 판매 순이익(EAT)은 PosMul 기부 성채 풀과 MoneyWave 생태계에 환원됩니다.
              </p>
            </div>
          )}
        </div>

        {/* ============================================================
            하단 고정 4탭 [정보 | 장비 | 열전 | 외형] + [↩ 돌아가기]
           ============================================================ */}
        <div className="shrink-0 border-t border-[#343A46] bg-[#121418]">
          <div className="grid grid-cols-4 divide-x divide-[#262B34] text-xs font-bold">
            {(
              [
                { id: "INFO", label: "정보", icon: <FileText className="h-3.5 w-3.5" /> },
                { id: "EQUIP", label: "장비", icon: <Shield className="h-3.5 w-3.5" /> },
                { id: "BIO", label: "열전", icon: <ScrollText className="h-3.5 w-3.5" /> },
                { id: "SKIN", label: "외형", icon: <Palette className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setBottomTab(t.id);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 transition ${
                  bottomTab === t.id
                    ? "border-t-2 border-[#E8CFA0] bg-gradient-to-b from-[#433722] to-[#262015] text-[#FFF3D1]"
                    : "text-[#A7B0BD] hover:bg-[#1A1E25] hover:text-white"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-[#242830] px-3 py-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold text-[#DFC186] hover:bg-[#1E222B] hover:text-white"
            >
              <CornerUpLeft className="h-4 w-4" />
              돌아가기
            </button>
            <span className="font-mono text-[10px] text-slate-400">
              {idx + 1} / {generals.length}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AttrCell({
  icon,
  label,
  val,
  growth,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly val: number;
  readonly growth: number;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1.5 text-[#C4CCD8]">
        {icon}
        {label}
      </span>
      <span className="font-mono font-bold text-[#FFF7E2]">
        {val} <span className="text-[10px] font-semibold text-emerald-400">({growth.toFixed(2)})</span>
      </span>
    </div>
  );
}

function TacticSlotRow({
  levelBadge,
  title,
  sub,
  locked,
  onClick,
}: {
  readonly levelBadge: string | null;
  readonly title: string;
  readonly sub: string;
  readonly locked: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-[3px] border px-3 py-2 text-left transition ${
        locked
          ? "border-[#2D323C] bg-[#181B21]/80 text-slate-400"
          : "border-[#454D5C] bg-[#1F232B] text-[#EFE7D6] hover:border-[#BDA06E]"
      }`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-bold ${
          locked
            ? "border-[#525B6B] bg-black/50 text-slate-500"
            : levelBadge
              ? "border-[#DFC186]/70 bg-[#2B2316] text-[#F4D89C]"
              : "border-emerald-400/60 bg-emerald-950/60 text-emerald-300"
        }`}
      >
        {levelBadge ?? (locked ? <Lock className="h-3 w-3 text-slate-500" /> : "+")}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold">{title}</p>
        <p className="truncate text-[10px] text-slate-400">{sub}</p>
      </div>
    </button>
  );
}
