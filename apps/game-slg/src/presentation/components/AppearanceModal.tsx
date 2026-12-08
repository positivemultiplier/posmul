"use client";

import { useEffect, useState } from "react";
import { Check, Crown, Flag, Palette, Sparkles, X } from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

export interface LordAppearancePrefs {
  readonly castleSkin: "CLASSIC" | "DONATION_GOLD" | "IRON_FORTRESS" | "JADE_CITADEL";
  readonly bannerIcon: "WEI" | "SHU" | "WU" | "QUN" | "DONATION";
  readonly title: string;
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

interface AppearanceModalProps {
  readonly nickname: string;
  readonly onClose: () => void;
}

/** 정통 삼국지 SLG 외형(주성 스킨 · 행군 깃발 · 군주 칭호) 커스터마이징 모달 */
export function AppearanceModal({ nickname, onClose }: AppearanceModalProps) {
  const [prefs, setPrefs] = useState<LordAppearancePrefs>({
    castleSkin: "CLASSIC",
    bannerIcon: "DONATION",
    title: "중원 개척자",
  });
  const [savedNotice, setSavedNotice] = useState(false);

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

  const updatePrefs = (patch: Partial<LordAppearancePrefs>) => {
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
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const activeBanner = BANNERS.find((b) => b.id === prefs.bannerIcon) ?? BANNERS[0]!;
  const activeSkin = CASTLE_SKINS.find((s) => s.id === prefs.castleSkin) ?? CASTLE_SKINS[0]!;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-md">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        <div className="flex items-center justify-between border-b border-[#BDA06E]/30 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#F0D395]" />
            <h2 className="text-sm font-bold tracking-wider text-[#EFE7D6]">외형 (성채 스킨 · 깃발 · 칭호)</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-[#C4A874] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* 실시간 군주 외형 미리보기 배너 */}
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
            {savedNotice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-3 py-1 text-xs font-bold text-white">
                <Check className="h-3.5 w-3.5" /> 외형 적용 완료!
              </span>
            )}
          </div>

          {/* 1. 주성 성채 스킨 */}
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

          {/* 2. 행군 깃발 문장 */}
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

          {/* 3. 군주 명예 칭호 */}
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
        </div>
      </div>
    </div>
  );
}
