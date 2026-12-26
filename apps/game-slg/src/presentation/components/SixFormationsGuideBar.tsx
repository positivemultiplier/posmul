"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Compass } from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

interface FormationSpec {
  readonly id: string;
  readonly name: string;
  readonly hanja: string;
  readonly effect: string;
  readonly bestFor: string;
  readonly badgeCls: string;
}

const SIX_FORMATIONS: ReadonlyArray<FormationSpec> = [
  {
    id: "JIXING",
    name: "기형진",
    hanja: "箕形阵",
    effect: "전열 받는 피해 -6% · 후열 가하는 피해 +12%",
    bestFor: "1탱 2딜 표준(서성·대교·손책/주유)",
    badgeCls: "border-amber-400/50 bg-amber-950/55 text-amber-200",
  },
  {
    id: "ZHUIXING",
    name: "추형진",
    hanja: "锥形阵",
    effect: "전열 가하는 피해 +16% · 후열 받는 피해 -5%",
    bestFor: "전열 극딜 돌파 · 선공 폭딜 조합",
    badgeCls: "border-rose-400/50 bg-rose-950/55 text-rose-200",
  },
  {
    id: "FANGYUAN",
    name: "방원진",
    hanja: "方圆阵",
    effect: "전열 받는 피해 -8% (최고 감뎀 탱킹)",
    bestFor: "장기전 버티기 · 회복·반격 덱",
    badgeCls: "border-sky-400/50 bg-sky-950/55 text-sky-200",
  },
  {
    id: "YANXING",
    name: "안형진",
    hanja: "雁形阵",
    effect: "후열 가하는 피해 집중 증폭 (쌍후열 화력)",
    bestFor: "충의궁(유장황) · 책사 쌍핵 딜러",
    badgeCls: "border-emerald-400/50 bg-emerald-950/55 text-emerald-200",
  },
  {
    id: "YIZI",
    name: "일사진",
    hanja: "一字阵",
    effect: "전·중·후 균형 배치 (유비·관우·장비 기본 해금)",
    bestFor: "도원결의 · 초반 개척 범용 편성",
    badgeCls: "border-slate-400/50 bg-slate-900/75 text-slate-200",
  },
  {
    id: "YULIN",
    name: "어린진",
    hanja: "鱼鳞阵",
    effect: "전열 선공·반격 시너지 강화",
    bestFor: "기병 속공 · 반격 특화 조합",
    badgeCls: "border-purple-400/50 bg-purple-950/55 text-purple-200",
  },
];

/**
 * Sprint 63: 《삼국지: 천하결전》 정통 6대 진형 효과 & 추천 조합 퀵 레퍼런스 바
 */
export function SixFormationsGuideBar() {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded border border-[#BDA06E]/40 bg-[#121822]/95 px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setOpen((prev) => !prev);
        }}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Compass className="h-3.5 w-3.5 text-[#F0D395]" />
          <span className="font-black text-[#F5D68E]">
            정통 6대 진형(阵型) 효과 · 추천 조합 가이드
          </span>
          <span className="rounded border border-amber-400/35 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
            기형 · 추형 · 방원 · 안형 · 일사 · 어린
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-amber-200" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-amber-200" />
        )}
      </button>

      {open && (
        <div className="mt-2 grid grid-cols-1 gap-1.5 border-t border-[#BDA06E]/20 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {SIX_FORMATIONS.map((f) => (
            <div
              key={f.id}
              className="rounded border border-slate-700/70 bg-[#0D131C] p-2 text-[10.5px]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-black text-[#FFF3D1]">
                  {f.name} <span className="font-normal text-slate-400">({f.hanja})</span>
                </span>
                <span className={`rounded border px-1.5 py-px text-[9px] font-bold ${f.badgeCls}`}>
                  진형
                </span>
              </div>
              <p className="mt-1 font-semibold text-amber-200">{f.effect}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">추천: {f.bestFor}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
