"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Dna, RefreshCw, Sparkles } from "lucide-react";
import { PREDICTION_AMBIENT_BG } from "../utils/prediction-visual-theme";

interface PredictionMascotLoungeBarProps {
  readonly activeCount: number;
  readonly totalPool: number;
}

interface LoungeMascotStep {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly avatar: string;
  readonly speech: string;
  readonly glowColor: string;
  readonly badgeClass: string;
}

const MASCOT_STEPS: readonly LoungeMascotStep[] = [
  {
    id: "ollie-1",
    name: "프레디",
    role: "예측 탐정 올빼미",
    avatar: "/images/characters/sprites/ollie/expr-1.png",
    speech:
      "가볍게 원탭으로 찍어보세요! 뒤에서는 나만의 의사결정 DNA 카드가 차곡차곡 자라납니다.",
    glowColor: "rgba(56,189,248,0.5)",
    badgeClass: "bg-sky-500/20 text-sky-200 border-sky-400/40",
  },
  {
    id: "ollie-2",
    name: "프레디",
    role: "적중 예감!",
    avatar: "/images/characters/sprites/ollie/expr-2.png",
    speech:
      "카드 캡슐을 누르면 페이지 이동 없이 3초 만에 참여 끝! 방금 포착된 DNA 시그널도 바로 떠요.",
    glowColor: "rgba(250,204,21,0.55)",
    badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
  },
  {
    id: "wavy-1",
    name: "웨이비",
    role: "MoneyWave 수달",
    avatar: "/images/characters/sprites/wavy/expr-1.png",
    speech:
      "매시 정각 황금 모래시계가 차올라요! 예측 적중으로 모은 PMC는 따뜻한 현실 기부로 이어집니다.",
    glowColor: "rgba(245,158,11,0.5)",
    badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
  },
  {
    id: "moa-1",
    name: "모아",
    role: "트렌드 쿼카",
    avatar: "/images/characters/sprites/moa/expr-1.png",
    speech:
      "경제부터 K-콘텐츠·소비 트렌드까지! 내 관심사와 진짜 적중 강점이 다른지 확인해 볼까요?",
    glowColor: "rgba(52,211,153,0.5)",
    badgeClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
  },
  {
    id: "beomi-4",
    name: "챔피",
    role: "승부사 호랑이",
    avatar: "/images/characters/sprites/beomi/expr-4.png",
    speech:
      "대중과 반대로 꽂는 역발상 승부수 어때요? 오늘의 Hot Topics에서 짜릿한 한 판 붙어봐요!",
    glowColor: "rgba(251,146,60,0.55)",
    badgeClass: "bg-orange-500/20 text-orange-200 border-orange-400/40",
  },
  {
    id: "ago-3",
    name: "아고",
    role: "아고라 펭귄",
    avatar: "/images/characters/sprites/ago/expr-3.png",
    speech:
      "상세페이지의 양측 균형 브리핑을 정독하면 ‘숙의·팩트체크 DNA’ 스탯이 쑥쑥 올라가요!",
    glowColor: "rgba(129,140,248,0.5)",
    badgeClass: "bg-indigo-500/20 text-indigo-200 border-indigo-400/40",
  },
];

const TRIO_AVATARS = [
  { name: "웨이비", src: "/images/characters/sprites/wavy/expr-1.png" },
  { name: "모아", src: "/images/characters/sprites/moa/expr-3.png" },
  { name: "챔피", src: "/images/characters/sprites/beomi/expr-1.png" },
] as const;

/**
 * 예측 피드 최상단 인터랙티브 '프레디 & 프렌즈 예측 스카우터 라운지 바'
 * - 100% 알파 투명 PNG 캐릭터 + 오로라 글래스 배경으로 세련됨과 귀여움을 동시에 전달
 */
export function PredictionMascotLoungeBar({
  activeCount,
  totalPool,
}: PredictionMascotLoungeBarProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const current = MASCOT_STEPS[stepIdx % MASCOT_STEPS.length];

  return (
    <section className="relative overflow-hidden rounded-2xl border border-sky-400/30 bg-gradient-to-r from-[#121936]/92 via-[#151a38]/88 to-[#1c1638]/92 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_12px_40px_rgba(56,189,248,0.14)] backdrop-blur-xl">
      {/* 오로라 배경 & 상단 1px 무지개빛 유리 반사광 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-300/80 via-50% to-transparent"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-[0.46] scale-105"
          style={{ backgroundImage: `url('${PREDICTION_AMBIENT_BG}')` }}
        />
        <div className="absolute -left-10 -top-12 h-36 w-52 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="absolute -right-8 -bottom-10 h-36 w-56 rounded-full bg-fuchsia-400/18 blur-3xl" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0d1329]/85 via-[#111731]/65 to-[#16132d]/78" />
      </div>

      <div className="relative z-10 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* 좌측: 클릭 시 표정과 친구가 바뀌는 투명 PNG 마스코트 + 말풍선 */}
        <button
          type="button"
          onClick={() => setStepIdx((prev) => prev + 1)}
          title="터치하면 포스멀 프렌즈가 다른 꿀팁을 알려줘요!"
          className="group flex min-w-0 flex-1 items-center gap-3.5 text-left"
        >
          <div className="relative h-14 w-14 shrink-0 flex items-center justify-center transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110">
            <div
              className="absolute inset-1 rounded-full blur-md opacity-70"
              style={{ backgroundColor: current.glowColor }}
            />
            <Image
              src={current.avatar}
              alt={`${current.name} (${current.role})`}
              width={56}
              height={56}
              unoptimized
              className="relative z-10 h-14 w-14 object-contain"
              style={{ filter: `drop-shadow(0 4px 12px ${current.glowColor})` }}
            />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10.5px] font-black text-white">
                <Sparkles className="h-3 w-3 text-amber-300" />
                <span>프렌즈 예측 스카우팅 라운지</span>
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${current.badgeClass}`}
              >
                {current.name} · {current.role}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-300/90">
                <RefreshCw className="h-2.5 w-2.5 text-sky-300" />
                <span>터치해 대화</span>
              </span>
            </div>

            <p className="text-xs sm:text-[13px] font-semibold text-slate-100 leading-snug line-clamp-2">
              “{current.speech}”
            </p>
          </div>
        </button>

        {/* 우측: 실시간 마켓 요약 + 미니 프렌즈 트리오 + Decision DNA / 도감 CTA */}
        <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 shrink-0">
          <div className="hidden xl:flex items-center -space-x-2 pr-1">
            {TRIO_AVATARS.map((item) => (
              <div
                key={item.name}
                title={item.name}
                className="relative h-8 w-8 rounded-full border border-white/20 bg-slate-900/70 backdrop-blur-md p-0.5 shadow-md"
              >
                <Image
                  src={item.src}
                  alt={item.name}
                  width={30}
                  height={30}
                  unoptimized
                  className="h-full w-full object-contain"
                />
              </div>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-white/12 bg-slate-950/55 px-3 py-1.5 text-[11px] backdrop-blur-md">
            <span className="text-slate-400">진행 중</span>
            <strong className="font-mono font-black text-sky-300">
              {activeCount}개
            </strong>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">풀</span>
            <strong className="font-mono font-black text-amber-300">
              {totalPool.toLocaleString()} PMC
            </strong>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 hover:from-sky-300 hover:to-emerald-300 px-3.5 py-2 text-xs font-black text-slate-950 shadow-lg shadow-sky-500/25 transition"
          >
            <Dna className="h-3.5 w-3.5" />
            <span>내 Decision DNA</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <Link
            href="/characters?focus=ollie"
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-slate-100 transition"
          >
            <span>프렌즈 도감</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
