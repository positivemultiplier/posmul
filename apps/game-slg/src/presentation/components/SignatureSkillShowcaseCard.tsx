"use client";

import { Clapperboard, Film, Sparkles, Swords, X, Zap } from "lucide-react";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { getSignatureSkillArtSpec } from "@/domain/services/signature-skill-art";
import {
  resolveGeneralEntranceClips,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

interface SignatureSkillShowcaseCardProps {
  readonly general: GeneralEntity;
  readonly tacticLevel: number;
  readonly canEdit: boolean;
  readonly onPlayCinematic: () => void;
  readonly onOpenTraining?: () => void;
  readonly onClose: () => void;
}

const SKILL_TYPE_LABEL: Readonly<Record<GeneralEntity["skillType"], string>> = {
  ACTIVE: "액티브",
  COMMAND: "지휘",
  PASSIVE: "패시브",
};

/**
 * 무장 × 고유전법 × 3D 영화적 시네마틱 1:1 통합 아트 세트 패널
 * - 일반 전법 탭에 노출되지 않는 무장 전용 고유전법의 상세 설명 + 3막 카메라 워크 콘티 + 시네마틱 즉시 재생
 */
export function SignatureSkillShowcaseCard({
  general,
  tacticLevel,
  canEdit,
  onPlayCinematic,
  onOpenTraining,
  onClose,
}: SignatureSkillShowcaseCardProps) {
  const art = getSignatureSkillArtSpec(general.code, {
    name: general.name,
    skillName: general.skillName,
    skillDesc: general.skillDesc,
  });
  const entranceClips = resolveGeneralEntranceClips(general);
  const hasCinematicVideo = entranceClips.length > 0;
  const portraitSrc = resolveGeneralPortraitUrl(general);
  const ratePct = Math.round(general.skillRate <= 1 ? general.skillRate * 100 : general.skillRate);

  const acts = [
    {
      step: "ACT 1",
      title: art.act1Title,
      desc: art.act1Desc,
      thumbUrl: art.startKeyframeUrl ?? null,
    },
    {
      step: "ACT 2",
      title: art.act2Title,
      desc: art.act2Desc,
      thumbUrl: art.climaxKeyframeUrl ?? null,
    },
    {
      step: "ACT 3",
      title: art.act3Title,
      desc: art.act3Desc,
      thumbUrl: portraitSrc,
    },
  ];

  return (
    <div
      className="overflow-hidden rounded-[4px] border border-[#E8CFA0]/80 shadow-[0_12px_40px_rgba(0,0,0,0.85)]"
      style={{
        background: `linear-gradient(155deg, ${art.paletteFrom}E6 0%, #111419FA 45%, ${art.paletteTo}D9 100%)`,
      }}
    >
      {/* 헤더: 무장 전용 고유전법 세트 배지 */}
      <div className="flex items-start justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1">
            <span className="rounded border border-amber-300/70 bg-amber-950/85 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
              무장 고유 전법 · 일반 전법 탭 미노출
            </span>
            <span className="rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-slate-200">
              {SKILL_TYPE_LABEL[general.skillType]} · 발동 {ratePct}% · Lv.{tacticLevel}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 font-serif text-sm font-black tracking-wide text-[#FFF6DC]">
            <Swords className="h-3.5 w-3.5 text-amber-300" />
            {general.skillName}
          </p>
          <p className="text-[10px] font-semibold text-amber-200/85">{art.artTitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="고유 전법 닫기"
          className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2.5 p-3 text-xs">
        {/* 전투 효과 설명 */}
        <p className="rounded border border-white/10 bg-black/45 px-2.5 py-2 leading-relaxed text-[#E7ECF4]">
          {general.skillDesc}
        </p>

        {/* 3D 시네마틱 카메라 워크 시그니처 */}
        <div className="rounded border border-amber-400/35 bg-black/50 p-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black text-amber-300">
            <Clapperboard className="h-3.5 w-3.5" />
            <span>3D 시네마틱 카메라 워크 컨셉</span>
          </div>
          <p className="mt-0.5 text-[10px] font-semibold text-slate-200">{art.cameraSignature}</p>

          {/* 3막 스토리보드 프리뷰 */}
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {acts.map((act) => (
              <div
                key={act.step}
                className="overflow-hidden rounded-[2px] border border-white/15 bg-[#12151C]"
              >
                <div className="relative h-16 w-full overflow-hidden bg-black/70">
                  {act.thumbUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={act.thumbUrl}
                      alt={act.title}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800/80 to-black text-amber-200/60">
                      <Film className="h-4 w-4" />
                      <span className="mt-0.5 text-[8px] font-bold">콘티 기획</span>
                    </div>
                  )}
                  <span className="absolute left-1 top-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[8px] font-black text-amber-300">
                    {act.step}
                  </span>
                </div>
                <div className="p-1.5">
                  <p className="line-clamp-1 text-[9px] font-bold text-[#FFF2CE]">{act.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[8.5px] leading-snug text-slate-300">
                    {act.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 동시 해금 키 전법 시너지 & 액션 버튼 */}
        <div className="flex items-center justify-between rounded border border-emerald-400/30 bg-emerald-950/35 px-2.5 py-1.5 text-[10px]">
          <span className="flex items-center gap-1 font-bold text-emerald-200">
            <Sparkles className="h-3 w-3" />
            동시 해금 키 전법 세트
          </span>
          <span className="font-black text-amber-200">{art.pairedKeyTacticName}</span>
        </div>

        <div className="flex gap-1.5">
          {hasCinematicVideo ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playWarDrum();
                onPlayCinematic();
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-[2px] border border-amber-300 bg-gradient-to-r from-red-800 via-amber-700 to-red-800 py-2 text-[11px] font-black text-[#FFF7DF] shadow transition hover:brightness-125"
            >
              <Zap className="h-3.5 w-3.5 text-amber-200" />
              고유 전법 3D 시네마틱 재생 ▸
            </button>
          ) : (
            <div className="flex flex-1 items-center justify-center gap-1 rounded-[2px] border border-slate-600/60 bg-black/50 py-2 text-[10px] font-bold text-slate-300">
              <Film className="h-3.5 w-3.5 text-amber-300/80" />
              3D 시네마틱 제작 대기 (콘티 확정)
            </div>
          )}
          {canEdit && onOpenTraining && (
            <button
              type="button"
              onClick={onOpenTraining}
              className="tactics-btn-gold rounded-[2px] px-3 py-2 text-[11px] font-black"
            >
              강화 ▸
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
