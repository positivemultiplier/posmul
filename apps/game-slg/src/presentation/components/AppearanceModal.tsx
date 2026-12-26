"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Crown,
  Flag,
  Flame,
  Medal,
  Palette,
  Scale,
  ShieldCheck,
  Sparkles,
  Tent,
  X,
} from "lucide-react";
import {
  clampSquadPowerToSeasonCap,
  COMMANDER_SUBSCRIPTION_SPECS,
  DEFEAT_BRAND_SKINS,
  FORWARD_CAMP_SKINS,
  KILL_STREAK_SKINS,
  resolveRoleAndSubscriptionRankingMultiplier,
  SEASON1_FAIR_POWER_CAP,
  SUBSCRIPTION_ROLE_OVERLAP_RULES,
  type CommanderSubscriptionTier,
  type DefeatBrandSkinId,
  type ForwardCampSkinId,
  type KillStreakSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { soundEngine } from "../assets/sound-engine";

export type AppearanceModalTab = "SUBSCRIPTION" | "COSMETICS" | "LORD_STYLE";

export interface LordAppearancePrefs {
  readonly castleSkin: "CLASSIC" | "DONATION_GOLD" | "IRON_FORTRESS" | "JADE_CITADEL";
  readonly bannerIcon: "WEI" | "SHU" | "WU" | "QUN" | "DONATION";
  readonly title: string;
  readonly forwardCampSkin?: ForwardCampSkinId;
  readonly previewSubscriptionTier?: CommanderSubscriptionTier;
}

const STORAGE_KEY = "posmul_slg_appearance_v1";

const CASTLE_SKINS: ReadonlyArray<{
  readonly id: LordAppearancePrefs["castleSkin"];
  readonly name: string;
  readonly desc: string;
  readonly previewBg: string;
}> = [
  { id: "CLASSIC", name: "중원 정통 석성", desc: "균형 잡힌 회석 성곽과 청동 기와", previewBg: "from-stone-700 to-stone-900" },
  { id: "DONATION_GOLD", name: "황금 기부 성채", desc: "공익 성채 수성 영웅을 상징하는 황금 오라", previewBg: "from-amber-600 to-amber-950" },
  { id: "IRON_FORTRESS", name: "흑철 배수진 요새", desc: "끝까지 관문을 지키는 강철 방어선 외형", previewBg: "from-slate-600 to-slate-950" },
  { id: "JADE_CITADEL", name: "청룡 비취 궁성", desc: "우아한 비취빛 성루와 은빛 깃발", previewBg: "from-emerald-700 to-teal-950" },
];

const BANNERS: ReadonlyArray<{
  readonly id: LordAppearancePrefs["bannerIcon"];
  readonly label: string;
  readonly src: string;
}> = [
  { id: "WEI", label: "위(魏) 깃발", src: "/assets/ui/factions/faction-wei.svg" },
  { id: "SHU", label: "촉(蜀) 깃발", src: "/assets/ui/factions/faction-shu.svg" },
  { id: "WU", label: "오(吳) 깃발", src: "/assets/ui/factions/faction-wu.svg" },
  { id: "QUN", label: "군웅(群) 깃발", src: "/assets/ui/factions/faction-qun.svg" },
  { id: "DONATION", label: "기부 성채 인장", src: "/assets/ui/system/badge-donation-city.svg" },
];

const TITLES = [
  "중원 개척자",
  "배수진의 수호자",
  "천하 기부 영웅",
  "명장 수집가",
  "난세의 전략가",
];

const STREAK_LIST = Object.values(KILL_STREAK_SKINS);
const CAMP_LIST = Object.values(FORWARD_CAMP_SKINS);
const BRAND_LIST = Object.values(DEFEAT_BRAND_SKINS);

interface AppearanceModalProps {
  readonly nickname: string;
  readonly initialTab?: AppearanceModalTab;
  readonly activeKillStreakSkin?: KillStreakSkinId;
  readonly activeDefeatBrandSkin?: DefeatBrandSkinId;
  readonly onSelectKillStreakSkin?: (id: KillStreakSkinId) => void;
  readonly onSelectDefeatBrandSkin?: (id: DefeatBrandSkinId) => void;
  readonly onLaunchBrandPreviewOnMap?: () => void;
  readonly onClose: () => void;
}

/**
 * 72시간 3일천하 구독 등급(사단장/연대장/소대장)·공정 상한·치장 스킨 미리보기 통합 모달
 * - 결제 미연동 · 목록 & 미리보기 전용 (P2W 0% · 시즌 1 삼국지 정통 테마)
 */
export function AppearanceModal({
  nickname,
  initialTab = "SUBSCRIPTION",
  activeKillStreakSkin = "DEFAULT_FLAME",
  activeDefeatBrandSkin = "FLAME_BRAND",
  onSelectKillStreakSkin,
  onSelectDefeatBrandSkin,
  onLaunchBrandPreviewOnMap,
  onClose,
}: AppearanceModalProps) {
  const [tab, setTab] = useState<AppearanceModalTab>(initialTab);
  const [prefs, setPrefs] = useState<LordAppearancePrefs>({
    castleSkin: "CLASSIC",
    bannerIcon: "DONATION",
    title: "중원 개척자",
    forwardCampSkin: "DEFAULT_CAMP",
    previewSubscriptionTier: "NONE",
  });
  const [previewStreak, setPreviewStreak] = useState<KillStreakSkinId>(activeKillStreakSkin);
  const [previewBrand, setPreviewBrand] = useState<DefeatBrandSkinId>(activeDefeatBrandSkin);
  const [brandPreviewPlaying, setBrandPreviewPlaying] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setPreviewStreak(activeKillStreakSkin);
  }, [activeKillStreakSkin]);

  useEffect(() => {
    setPreviewBrand(activeDefeatBrandSkin);
  }, [activeDefeatBrandSkin]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LordAppearancePrefs>;
        setPrefs((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // 기본값 유지
    }
  }, []);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice((cur) => (cur === msg ? null : cur)), 2000);
  };

  const updatePrefs = (patch: Partial<LordAppearancePrefs>, notice = "미리보기 적용 완료!") => {
    soundEngine.playClick();
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent("posmul-slg-appearance-changed", { detail: next }));
      } catch {
        // 스토리지 제한 무시
      }
      return next;
    });
    flashNotice(notice);
  };

  const activeBanner = BANNERS.find((b) => b.id === prefs.bannerIcon) ?? BANNERS[0]!;
  const activeSkin = CASTLE_SKINS.find((s) => s.id === prefs.castleSkin) ?? CASTLE_SKINS[0]!;
  const activeCampSkin =
    FORWARD_CAMP_SKINS[prefs.forwardCampSkin ?? "DEFAULT_CAMP"] ?? FORWARD_CAMP_SKINS.DEFAULT_CAMP;
  const activeStreakSpec = KILL_STREAK_SKINS[previewStreak] ?? KILL_STREAK_SKINS.DEFAULT_FLAME;
  const activeBrandSpec = DEFEAT_BRAND_SKINS[previewBrand] ?? DEFEAT_BRAND_SKINS.FLAME_BRAND;
  const selectedTier: CommanderSubscriptionTier = prefs.previewSubscriptionTier ?? "NONE";

  // 사단장 4성 대여 무장을 시뮬레이션해도 시즌 1 공정 상한(2★ · 병력 1,000 · Lv.30)으로 자동 클램프됨을 실증
  const clampedDivisionDemo = clampSquadPowerToSeasonCap({
    rawTroops: 1400,
    rawGeneralLevel: 40,
    rawTacticLevel: 8,
    rawStars: 4,
    subscriptionTier: "DIVISION",
  });
  const overlapCheck = resolveRoleAndSubscriptionRankingMultiplier({
    roleId: "ENGINEER",
    subscriptionTier: selectedTier === "NONE" ? "DIVISION" : selectedTier,
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-md">
      <div className="slg-frame slg-modal-shell flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37]/80 bg-[#101620]/98">
        {/* 수묵 황실 의상각 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/appearance-pavilion-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 52%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/54 via-[#121926]/16 to-[#1B1510]/46" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Palette className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <h2 className="text-sm font-black tracking-wide text-[#FFF7E2] drop-shadow">
                구독 등급 · 공정 상한 &amp; 치장 스킨 미리보기
              </h2>
              <span className="rounded border border-[#DFC186]/60 bg-[#241E14]/85 px-2 py-0.5 text-[10px] font-black text-[#F0D395]">
                {activeSkin.name} · 「{prefs.title}」
              </span>
              <span className="rounded border border-emerald-400/55 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                P2W 0% · 미리보기 전용
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow">
                  <Check className="h-3 w-3" /> {savedNotice}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-slate-800 hover:text-white"
                aria-label="닫기"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* 탭 바 */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-700/70 bg-[#141B26] px-4 py-2">
          {(
            [
              { id: "SUBSCRIPTION", label: "구독 등급 & 공정 상한", icon: ShieldCheck },
              { id: "COSMETICS", label: "연참 · 막사 · 낙인 스킨 미리보기", icon: Flame },
              { id: "LORD_STYLE", label: "주성 외형 · 깃발 · 칭호", icon: Crown },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setTab(item.id);
                }}
                className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-black transition ${
                  tab === item.id
                    ? "tactics-btn-gold"
                    : "border border-slate-600/60 bg-slate-900/75 text-slate-300 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* 본문 */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-slate-100">
          {/* 탭 1: 구독 등급(사단장/연대장/소대장) & 시즌 공정 전력 상한 & 역할 우대 중복 규칙 */}
          {tab === "SUBSCRIPTION" && (
            <>
              {/* B-4: 시즌 1 공정 전력 상한 명시 박스 */}
              <div className="rounded-[4px] border-2 border-amber-400/55 bg-gradient-to-r from-[#241D11] via-[#171E2A] to-[#122026] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-[#FEF08A]">
                    <Scale className="h-4 w-4 text-amber-300" />
                    시즌 1 공정 전력 상한 (구독 대여 무장 포함 예외 없이 동일 적용)
                  </h3>
                  <span className="rounded bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    구독 전력 우위 상한 +0%
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <div className="rounded border border-slate-700/80 bg-slate-950/75 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-slate-400">부대 최대 병력</p>
                    <p className="font-mono text-sm font-black text-white">
                      {SEASON1_FAIR_POWER_CAP.maxSquadTroops.toLocaleString()}명
                    </p>
                  </div>
                  <div className="rounded border border-slate-700/80 bg-slate-950/75 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-slate-400">무장 레벨 상한</p>
                    <p className="font-mono text-sm font-black text-white">
                      Lv.{SEASON1_FAIR_POWER_CAP.maxGeneralLevel}
                    </p>
                  </div>
                  <div className="rounded border border-slate-700/80 bg-slate-950/75 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-slate-400">전법 레벨 상한</p>
                    <p className="font-mono text-sm font-black text-white">
                      Lv.{SEASON1_FAIR_POWER_CAP.maxTacticLevel}
                    </p>
                  </div>
                  <div className="rounded border border-slate-700/80 bg-slate-950/75 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-slate-400">실전 초월 상한</p>
                    <p className="font-mono text-sm font-black text-amber-300">
                      최대 {SEASON1_FAIR_POWER_CAP.maxEffectiveStars}★
                    </p>
                  </div>
                  <div className="rounded border border-slate-700/80 bg-slate-950/75 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-slate-400">부대 통솔 상한</p>
                    <p className="font-mono text-sm font-black text-emerald-300">
                      {SEASON1_FAIR_POWER_CAP.maxSquadCost}코스트
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[10.5px] text-amber-100/90">
                  예시 자동 보정: 사단장 4성 대여 무장(가정: 병력 1,400 · Lv.40 · 4★) 출전 시에도 시즌 1 전장에서는{" "}
                  <strong className="text-[#FEF08A]">
                    병력 {clampedDivisionDemo.effectiveTroops.toLocaleString()}명 · Lv.{clampedDivisionDemo.effectiveGeneralLevel} · 전법 Lv.{clampedDivisionDemo.effectiveTacticLevel} · {clampedDivisionDemo.effectiveStars}★
                  </strong>
                  로 자동 클램프됩니다.
                </p>
              </div>

              {/* B-3: 사단장 / 연대장 / 소대장 구독 혜택 카드 (결제 미연동) */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-[#F0D395]">
                    지휘관 구독 등급 안내 (사단장 · 연대장 · 소대장 — 치장 과금 중심 · 결제 미연동)
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    ※ 장비 미제공 · PMC 직접 지급 0건 · 세후 순이익(EAT)만 기부 풀·MoneyWave 분배
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {COMMANDER_SUBSCRIPTION_SPECS.map((tier) => {
                    const isPreviewSelected = selectedTier === tier.tier;
                    return (
                      <div
                        key={tier.tier}
                        className={`flex flex-col justify-between rounded-[4px] border p-3.5 ${
                          isPreviewSelected
                            ? "border-[#FACC15] bg-amber-950/30 shadow-[0_0_24px_rgba(250,204,21,0.16)]"
                            : "border-[#BDA06E]/45 bg-[#151C26]"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-serif text-base font-black text-[#FEF08A]">
                              {tier.title}
                            </span>
                            <span className="rounded border border-slate-600 bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-300">
                              Star {tier.requiredStars.toLocaleString()}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] font-bold text-sky-300">
                            {tier.monthlyPriceLabel}
                          </p>
                          <div className="mt-2.5 space-y-1.5 text-[10.5px]">
                            <p className="rounded border border-slate-700/70 bg-slate-900/75 px-2 py-1.5 text-slate-100">
                              🎖️ <strong>대여 구성:</strong> {tier.rentalSummary}
                            </p>
                            <p className="rounded border border-emerald-500/35 bg-emerald-950/30 px-2 py-1.5 text-emerald-200">
                              ✨ <strong>치장 혜택:</strong> {tier.cosmeticPerks}
                            </p>
                            <p className="rounded border border-amber-400/40 bg-amber-950/35 px-2 py-1.5 font-bold text-amber-200">
                              ⚖️ <strong>공정 상한:</strong> {tier.fairCapNotice}
                            </p>
                            <p className="text-[10px] text-slate-400">• {tier.permanentUpgradeNote}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updatePrefs(
                              { previewSubscriptionTier: tier.tier },
                              `${tier.title} 혜택 미리보기 선택 (결제 미연동)`
                            )
                          }
                          className={`mt-3 w-full rounded-[3px] py-1.5 text-[11px] font-black transition ${
                            isPreviewSelected
                              ? "tactics-btn-gold"
                              : "border border-slate-600 bg-slate-900 text-slate-200 hover:border-amber-400"
                          }`}
                        >
                          {isPreviewSelected ? `✓ ${tier.title} 미리보기 중` : `${tier.title} 구성 미리보기 (결제 없음)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* B-5: 무과금 역할 우대(공병·운송 ×1.5)와 구독 혜택 중복 시 규칙 명시 */}
              <div className="rounded-[4px] border border-emerald-400/50 bg-emerald-950/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-black text-emerald-200">
                    <Medal className="h-4 w-4 text-emerald-300" />
                    무과금 역할 우대(공병·운송 ×1.5) × 구독 혜택 중복 시 규칙
                  </h4>
                  <span className="rounded border border-emerald-400/60 bg-emerald-900/70 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-100">
                    최종 배율 상한 ×{overlapCheck.finalMultiplier.toFixed(1)} (구독 추가 +{overlapCheck.subscriptionBonusMultiplier}%)
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5 text-[11px] text-slate-200">
                  {SUBSCRIPTION_ROLE_OVERLAP_RULES.map((rule, idx) => (
                    <li key={rule} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 font-mono text-[9.5px] font-black text-emerald-200">
                        {idx + 1}
                      </span>
                      <span className="leading-snug">{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {/* 탭 2: 치장 과금 목록 & 미리보기 (연참·천하무쌍 / 전방 막사 / 패배 낙인 — 결제 미연동) */}
          {tab === "COSMETICS" && (
            <>
              <div className="rounded border border-sky-400/45 bg-sky-950/35 px-3 py-2 text-[11px] text-sky-100">
                🎨 <strong>치장 과금 중심 (P2W 0% · 결제 미연동):</strong> 아래 모든 연참·천하무쌍, 전방 막사, 패배 낙인 스킨은
                전투력·병력·회복속도 변화가 전혀 없는 순수 시각 치장이며 현재 <strong>목록 열람 및 미리보기 적용</strong>만 제공됩니다.
              </div>

              {/* C-6: 연참·천하무쌍 테마 스킨 라이브 미리보기 스테이지 + 목록 */}
              <div className="space-y-2.5 rounded-[4px] border border-[#BDA06E]/45 bg-[#151C27] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-[#FEF08A]">
                    <Flame className="h-4 w-4 text-orange-400" />
                    1. 연참 · 천하무쌍 테마 스킨 (삼국지 정통 5종)
                  </h3>
                  <span className="text-[10px] text-slate-400">클릭 시 아래 라이브 미리보기 &amp; 전장 연출에 즉시 반영</span>
                </div>

                {/* 라이브 미리보기 박스 */}
                <div
                  className="relative overflow-hidden rounded-[4px] border-2 px-4 py-4 text-center"
                  style={{
                    borderColor: activeStreakSpec.primaryColor,
                    background: `radial-gradient(circle at center, ${activeStreakSpec.glowColor.replace(/0\.\d+\)/, "0.28)")}, #0E131B 75%)`,
                  }}
                >
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black"
                    style={{
                      borderColor: activeStreakSpec.primaryColor,
                      color: activeStreakSpec.secondaryColor,
                      backgroundColor: "rgba(15,23,42,0.75)",
                    }}
                  >
                    {activeStreakSpec.emblemText} 미리보기 · {activeStreakSpec.label} ({activeStreakSpec.tierLabel})
                  </span>
                  <p
                    className="mt-2 font-serif text-3xl font-black tracking-[0.2em]"
                    style={{
                      color: activeStreakSpec.secondaryColor,
                      textShadow: `0 0 22px ${activeStreakSpec.glowColor}`,
                    }}
                  >
                    천하무쌍 · 10연참
                  </p>
                  <p className="mt-1.5 inline-block rounded-md border border-white/20 bg-black/60 px-3 py-1 text-xs font-bold text-white">
                    “{activeStreakSpec.defaultTaunt}” — {nickname}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {STREAK_LIST.map((s) => {
                    const active = previewStreak === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setPreviewStreak(s.id);
                          onSelectKillStreakSkin?.(s.id);
                          flashNotice(`${s.label} 미리보기 적용`);
                        }}
                        className={`rounded border p-2.5 text-left transition ${
                          active
                            ? "border-[#FACC15] bg-amber-950/35"
                            : "border-slate-700/80 bg-[#1A222E] hover:border-slate-500"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-white">
                            {s.emblemText} {s.label}
                          </span>
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                            {s.tierLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-300">도발: “{s.defaultTaunt}”</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* C-7: 전방 막사 스킨 목록 (4종) */}
              <div className="space-y-2.5 rounded-[4px] border border-[#BDA06E]/45 bg-[#151C27] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-[#FEF08A]">
                    <Tent className="h-4 w-4 text-amber-300" />
                    2. 전방 막사 스킨 목록 (4종 · 회복 분당 30 동일 · 치장 전용)
                  </h3>
                  <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    현재 미리보기: {activeCampSkin.icon} {activeCampSkin.label}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CAMP_LIST.map((camp) => {
                    const active = (prefs.forwardCampSkin ?? "DEFAULT_CAMP") === camp.id;
                    return (
                      <button
                        key={camp.id}
                        type="button"
                        onClick={() =>
                          updatePrefs({ forwardCampSkin: camp.id }, `${camp.label} 미리보기 적용`)
                        }
                        className={`flex items-center gap-3 rounded border p-2.5 text-left transition ${
                          active
                            ? "border-[#FACC15] bg-amber-950/30"
                            : "border-slate-700/80 bg-[#1A222E] hover:border-slate-500"
                        }`}
                      >
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded border border-white/20 bg-gradient-to-br ${camp.previewGradient} text-xl`}
                        >
                          {camp.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-black text-white">{camp.label}</p>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                              {camp.tierLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                            {camp.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* C-7 & B-7: 패배 낙인 스킨 목록 (5종) + 전용 미리보기 실행 버튼 */}
              <div className="space-y-2.5 rounded-[4px] border border-[#BDA06E]/45 bg-[#151C27] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-[#FEF08A]">
                    <Sparkles className="h-4 w-4 text-rose-300" />
                    3. 산개 퇴각 패배 낙인 스킨 목록 (5종 · 치장 전용)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSwordClash();
                        setBrandPreviewPlaying(true);
                        flashNotice(`${activeBrandSpec.label} 산개 퇴각 미리보기 재생!`);
                        window.setTimeout(() => setBrandPreviewPlaying(false), 3200);
                      }}
                      className="tactics-btn-gold rounded px-2.5 py-1 text-[10.5px] font-black"
                    >
                      👁️ 패배 낙인 미리보기 실행
                    </button>
                    {onLaunchBrandPreviewOnMap && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playWarDrum();
                          onSelectDefeatBrandSkin?.(previewBrand);
                          onClose();
                          onLaunchBrandPreviewOnMap();
                        }}
                        className="rounded border border-rose-400/65 bg-rose-950/70 px-2.5 py-1 text-[10.5px] font-black text-rose-200 hover:bg-rose-900/80"
                      >
                        🗺️ 전장 산개 연출로 바로 보기
                      </button>
                    )}
                  </div>
                </div>

                {/* B-7: 패배 낙인 산개 퇴각 라이브 미리보기 스테이지 */}
                <div
                  className="rounded-[4px] border px-3.5 py-3"
                  style={{
                    borderColor: activeBrandSpec.color,
                    background: "linear-gradient(135deg, rgba(18,24,36,0.96), rgba(32,16,24,0.88))",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">
                      선택 낙인:{" "}
                      <strong style={{ color: activeBrandSpec.color }}>
                        {activeBrandSpec.icon} {activeBrandSpec.label}
                      </strong>{" "}
                      ({activeBrandSpec.tagText})
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {brandPreviewPlaying ? "⚡ 360° 막사 산개 퇴각 재생 중..." : "미리보기 대기 중 (버튼 클릭 시 재생)"}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[10px]">
                    {["↖ 북서 막사 귀환", "↑ 중앙 교전 격파", "↗ 북동 막사 귀환"].map((dir, i) => (
                      <div
                        key={dir}
                        className={`rounded border px-2 py-2 transition-all duration-500 ${
                          brandPreviewPlaying
                            ? i === 1
                              ? "scale-105 border-amber-300 bg-amber-950/55"
                              : "translate-y-[-3px] border-rose-400/80 bg-rose-950/45"
                            : "border-slate-700/70 bg-slate-900/60"
                        }`}
                      >
                        <p className="font-black" style={{ color: activeBrandSpec.color }}>
                          {activeBrandSpec.icon} {activeBrandSpec.tagText}
                        </p>
                        <p className="mt-0.5 text-[9.5px] text-slate-300">{dir}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {BRAND_LIST.map((b) => {
                    const active = previewBrand === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setPreviewBrand(b.id);
                          onSelectDefeatBrandSkin?.(b.id);
                          setBrandPreviewPlaying(true);
                          window.setTimeout(() => setBrandPreviewPlaying(false), 2600);
                          flashNotice(`${b.label} 미리보기 적용`);
                        }}
                        className={`rounded border p-2.5 text-left transition ${
                          active
                            ? "border-[#FACC15] bg-amber-950/35"
                            : "border-slate-700/80 bg-[#1A222E] hover:border-slate-500"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-white">
                            {b.icon} {b.label}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-black"
                            style={{ color: b.color, backgroundColor: "rgba(15,23,42,0.9)" }}
                          >
                            {b.tagText}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-300">{b.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* 탭 3: 주성 외형 · 행군 깃발 · 군주 칭호 */}
          {tab === "LORD_STYLE" && (
            <>
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/50 bg-gradient-to-r ${activeSkin.previewBg} p-4`}
              >
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={activeBanner.src} alt={activeBanner.label} className="h-14 w-14 rounded-lg shadow-lg" />
                  <div>
                    <span className="inline-flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Crown className="h-3 w-3" /> {prefs.title}
                    </span>
                    <p className="mt-1 text-lg font-black text-white">{nickname}</p>
                    <p className="text-xs text-amber-100/85">적용 스킨: {activeSkin.name}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <Sparkles className="h-3.5 w-3.5" /> 주성 외형 스킨 (치장 전용 · 능력치 변화 없음)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CASTLE_SKINS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updatePrefs({ castleSkin: s.id })}
                      className={`rounded border p-3 text-left transition ${
                        prefs.castleSkin === s.id
                          ? "border-[#E8CFA0] bg-[#2B2418]"
                          : "border-[#465567]/60 bg-[#151C24] hover:border-[#BDA06E]/60"
                      }`}
                    >
                      <p className="text-xs font-bold text-[#FFF7E2]">{s.name}</p>
                      <p className="mt-0.5 text-[10px] text-slate-300">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <Flag className="h-3.5 w-3.5" /> 행군 · 영토 깃발 문장
                </h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {BANNERS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => updatePrefs({ bannerIcon: b.id })}
                      className={`flex flex-col items-center rounded border p-2.5 transition ${
                        prefs.bannerIcon === b.id
                          ? "border-[#E8CFA0] bg-[#2B2418]"
                          : "border-[#465567]/60 bg-[#151C24] hover:border-[#BDA06E]/60"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={b.src} alt={b.label} className="h-10 w-10" />
                      <span className="mt-1.5 text-[10px] font-bold text-[#EFE7D6]">{b.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <Crown className="h-3.5 w-3.5" /> 군주 명예 칭호
                </h3>
                <div className="flex flex-wrap gap-2">
                  {TITLES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updatePrefs({ title: t })}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        prefs.title === t
                          ? "tactics-btn-gold border-[#E8CFA0]"
                          : "border-[#465567] bg-[#151C24] text-slate-300 hover:border-[#BDA06E]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
