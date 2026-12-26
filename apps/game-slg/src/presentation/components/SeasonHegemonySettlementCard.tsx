"use client";

import { useState } from "react";
import { Award, ChevronDown, ChevronUp, Lock, Trophy } from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

/**
 * Sprint 62: 《삼국지: 천하결전》 원작 시즌 패업 결산 · 명액 배분 · 명단 잠금 공식 가이드 카드
 */
export function SeasonHegemonySettlementCard() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded border border-amber-400/40 bg-[#121926]/95 p-3 text-xs">
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setExpanded((prev) => !prev);
        }}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-300" />
          <span className="font-black text-[#F5D68E]">
            정통 시즌 패업 결산 · 패업 명액(霸业名额) 배분 규칙
          </span>
          <span className="rounded border border-amber-400/40 bg-amber-950/60 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
            Top4: 120 / 80 / 50 / 30명 + 낙양 +30
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-amber-200" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-amber-200" />
        )}
      </button>

      {expanded && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-amber-400/20 pt-2.5 sm:grid-cols-3">
          <div className="rounded border border-amber-400/30 bg-[#0D131D] p-2.5">
            <div className="flex items-center gap-1 font-black text-amber-200">
              <Award className="h-3.5 w-3.5" />
              동맹 패업 명액 (霸业名额)
            </div>
            <ul className="mt-1 space-y-0.5 text-[10.5px] leading-relaxed text-slate-300">
              <li>• 패업 점수 Top 4 기본: <strong>120 / 80 / 50 / 30명</strong></li>
              <li>• 낙양 점령 <strong className="text-amber-300">+30명</strong> · 자원주 주부 <strong className="text-emerald-300">+20명/곳</strong> · 시작주 <strong className="text-sky-300">+10명/곳</strong></li>
              <li>• Top 4 동맹 관리진 자동 배정(정원 미차감 · 잔여 순연)</li>
            </ul>
          </div>

          <div className="rounded border border-sky-400/30 bg-[#0D131D] p-2.5">
            <div className="flex items-center gap-1 font-black text-sky-200">
              <Trophy className="h-3.5 w-3.5" />
              개인 시즌 점수 &amp; 보상 팩
            </div>
            <ul className="mt-1 space-y-0.5 text-[10.5px] leading-relaxed text-slate-300">
              <li>• 산정: <strong>무훈(전공) + 내구도 철거 + 적 격파 + 토지 개척</strong></li>
              <li>• 비중: <strong>개인 80% + 동맹 20%</strong> (차기 시즌 명예점수 전환)</li>
              <li>• 명액 진입 시 <strong className="text-amber-200">패업 카드팩</strong> · 미진입 시 <strong className="text-slate-200">축록 카드팩</strong></li>
            </ul>
          </div>

          <div className="rounded border border-rose-400/30 bg-[#0D131D] p-2.5">
            <div className="flex items-center gap-1 font-black text-rose-200">
              <Lock className="h-3.5 w-3.5" />
              동맹 명단 잠금 (후반 결산 보호)
            </div>
            <ul className="mt-1 space-y-0.5 text-[10.5px] leading-relaxed text-slate-300">
              <li>• 시즌 후반 자동 발동 — 합맹 기능 중단</li>
              <li>• 가입 2시간 경과 맹원 임의 추방 불가(보상 보호)</li>
              <li>• 탈퇴 시 동맹분 20% 일시 차감, 재가입 시 전액 복구</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
