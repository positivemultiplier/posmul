"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Brain,
  Flame,
  Sprout,
  Copy,
  Check,
  Swords,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Compass,
  ShieldCheck,
} from "lucide-react";
import {
  SAMPLE_FM_DNA_PROFILE,
  type FmDecisionDnaProfile,
  type FmDetailStat,
  type FmPlayerTrait,
} from "../lib/fm-decision-dna";
import { HexRadarChart } from "./HexRadarChart";

interface FmDecisionDnaCardProps {
  realProfile: FmDecisionDnaProfile;
  displayName: string;
}

function getStatBadgeStyle(val: number | null): string {
  if (val === null) {
    return "bg-slate-900/90 text-slate-500 border-slate-800";
  }
  if (val >= 16) {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-400/45 shadow-[0_0_10px_rgba(16,185,129,0.2)]";
  }
  if (val >= 11) {
    return "bg-sky-500/15 text-sky-300 border-sky-400/35";
  }
  return "bg-slate-800/80 text-slate-300 border-slate-700";
}

function getTraitStyle(tone: FmPlayerTrait["tone"]): string {
  switch (tone) {
    case "emerald":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-400/35";
    case "sky":
      return "bg-sky-500/15 text-sky-300 border-sky-400/35";
    case "amber":
      return "bg-amber-500/15 text-amber-300 border-amber-400/35";
    case "purple":
      return "bg-purple-500/15 text-purple-300 border-purple-400/35";
    case "rose":
      return "bg-rose-500/15 text-rose-300 border-rose-400/35";
  }
}

function StatColumn({
  title,
  subtitle,
  icon,
  stats,
  accentBorder,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  stats: FmDetailStat[];
  accentBorder: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-slate-950/75 border ${accentBorder} p-4 space-y-3`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          {icon}
          <div>
            <div className="text-xs font-black text-white">{title}</div>
            <div className="text-[10px] text-slate-500">{subtitle}</div>
          </div>
        </div>
        <span className="text-[10px] font-mono text-slate-500">1~20</span>
      </div>

      <div className="space-y-1.5">
        {stats.map((st) => (
          <div
            key={st.key}
            title={st.sourceHint}
            className="flex items-center justify-between gap-2 py-1 px-1.5 rounded-lg hover:bg-white/[0.03] transition group"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-200 truncate">
                {st.label}
              </div>
              <div className="text-[10px] text-slate-500 truncate hidden group-hover:block">
                {st.sourceHint}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {st.delta > 0 && (
                <span
                  className="text-emerald-400 inline-flex items-center text-[10px] font-mono font-black"
                  title={`전월 대비 +${st.delta} 성장`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              )}
              {st.delta < 0 && (
                <span
                  className="text-rose-400 inline-flex items-center text-[10px] font-mono font-black"
                  title={`전월 대비 ${st.delta}`}
                >
                  <ArrowDownRight className="w-3.5 h-3.5" />
                </span>
              )}
              <span
                className={`w-8 text-center py-0.5 rounded-md border text-xs font-mono font-black ${getStatBadgeStyle(
                  st.value
                )}`}
              >
                {st.value === null ? "?" : st.value}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FmDecisionDnaCard({
  realProfile,
  displayName,
}: FmDecisionDnaCardProps) {
  // 실데이터 해금 스탯이 적을 때도 대표님이 FM 완전체 화면을 1클릭으로 비교 체험 가능
  const [previewMode, setPreviewMode] = useState<"real" | "sample">(
    realProfile.scoutedCount >= 6 ? "real" : "sample"
  );
  const [copied, setCopied] = useState(false);

  const profile = previewMode === "sample" ? SAMPLE_FM_DNA_PROFILE : realProfile;

  const handleCopyDna = () => {
    const lines = [
      `[PosMul Decision DNA — ${displayName}${profile.isSamplePreview ? " (샘플)" : ""}]`,
      `종합 OVR: ${profile.overallRating} | 유형: ${profile.decisionType.code} (${profile.decisionType.title})`,
      `6각형: ${profile.hexAxes.map((a) => `${a.label} ${a.score}`).join(" · ")}`,
      `라이벌 궁합: ${profile.decisionType.rivalCode} — 나랑 판단력 한판 붙어볼래? https://posmul.com/challenge`,
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#0d1322] via-[#0b101c] to-[#080b13] border border-emerald-500/25 p-5 sm:p-6 shadow-2xl space-y-6">
      {/* 1. 상단 선수 카드 헤더 (OVR · 4글자 유형 · 실데이터/샘플 토글) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="flex items-start sm:items-center gap-4">
          {/* FM 스타일 종합 OVR 육각 쉴드 */}
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/25 via-sky-500/20 to-slate-900 border-2 border-emerald-400/60 flex flex-col items-center justify-center shrink-0 shadow-lg shadow-emerald-500/15">
            <span className="text-[10px] font-black tracking-widest text-emerald-300 uppercase">
              OVR
            </span>
            <span className="text-2xl font-black font-mono text-white leading-none">
              {profile.overallRating}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-black inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>PosMul Decision DNA</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-mono font-black">
                {profile.decisionType.code}
              </span>
              <span className="text-sm sm:text-base font-black text-white">
                {profile.decisionType.title}
              </span>
              {profile.isSamplePreview && (
                <span className="px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/35 text-purple-200 text-[10px] font-bold">
                  FM 풀스탯 미리보기
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {profile.decisionType.tagline}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span>
                스카우팅 해금:{" "}
                <strong className="text-slate-200 font-mono">
                  {profile.scoutedCount} / {profile.totalStatCount}
                </strong>
                개 세부 스탯
              </span>
              <span>·</span>
              <span>
                라이벌 궁합 유형:{" "}
                <strong className="text-amber-300 font-mono">
                  {profile.decisionType.rivalCode}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* 우측 컨트롤: 실데이터 vs FM 풀스탯 미리보기 토글 + 공유 */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setPreviewMode("real")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                previewMode === "real"
                  ? "bg-sky-500 text-slate-950 font-black"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              내 실데이터 ({realProfile.scoutedCount}/24)
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("sample")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 ${
                previewMode === "sample"
                  ? "bg-emerald-500 text-slate-950 font-black"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>FM 풀스탯 미리보기</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyDna}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "복사됨" : "DNA 공유"}</span>
          </button>
        </div>
      </div>

      {/* 2. 중단 핵심 비주얼: 좌측 6각형 레이더 / 우측 행동 4축 MBTI + 관심사 우주 + 히든 특성 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* 좌측 5컬럼: FM 6각형 레이더 */}
        <div className="lg:col-span-5 rounded-2xl bg-slate-950/65 border border-white/[0.06] p-5 flex flex-col items-center justify-center space-y-2">
          <div className="text-xs font-black text-slate-300 flex items-center gap-1.5 self-start">
            <Compass className="w-4 h-4 text-emerald-400" />
            <span>6각형 의사결정 레이더 (0~99)</span>
          </div>
          <div className="py-3">
            <HexRadarChart axes={profile.hexAxes} size={236} />
          </div>
          <p className="text-[11px] text-slate-500 text-center">
            24개 세부 행동 스탯을 베이지안 수축 공식으로 집계한 종합 능력치입니다.
          </p>
        </div>

        {/* 우측 7컬럼: 4축 행동 성향(MBTI 진화판) + 히든 특성 + 관심사 스펙트럼 */}
        <div className="lg:col-span-7 space-y-4">
          {/* 행동 기반 4축 성향 바 */}
          <div className="rounded-2xl bg-slate-950/65 border border-white/[0.06] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-white">
                행동 기반 4축 성향 ({profile.decisionType.code})
              </span>
              <span className="text-[10px] text-slate-500">
                설문이 아닌 실제 예측·숙의·기부 로그 자동 판정
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {profile.decisionType.axes.map((ax, i) => (
                <div key={i} className="space-y-1 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span className={ax.pick === "L" ? "text-emerald-300" : "text-slate-500"}>
                      {ax.left}
                    </span>
                    <span className={ax.pick === "R" ? "text-sky-300" : "text-slate-500"}>
                      {ax.right}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-900 rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${ax.ratio}%` }}
                      className={
                        ax.pick === "L"
                          ? "bg-gradient-to-r from-emerald-500 to-teal-400 h-full"
                          : "bg-slate-700 h-full"
                      }
                    />
                    <div
                      style={{ width: `${100 - ax.ratio}%` }}
                      className={
                        ax.pick === "R"
                          ? "bg-gradient-to-r from-sky-500 to-cyan-400 h-full"
                          : "bg-slate-800 h-full"
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 히든 특성 (Player Traits) */}
          <div className="rounded-2xl bg-slate-950/65 border border-white/[0.06] p-4 space-y-2.5">
            <div className="text-xs font-black text-white">
              해금된 히든 특성 (Player Traits · {profile.traits.length})
            </div>
            {profile.traits.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                브리핑 정독, 역발상 적중, 챌린지 승리, K-물품 기부가 쌓이면 고유 특성이 자동 해금됩니다.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profile.traits.map((tr) => (
                  <span
                    key={tr.id}
                    title={tr.desc}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold ${getTraitStyle(
                      tr.tone
                    )}`}
                  >
                    {tr.title}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 나의 관심사 스펙트럼 (선언 관심 vs 실제 행동) */}
          <div className="rounded-2xl bg-slate-950/65 border border-white/[0.06] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-white">
                관심사 스펙트럼 (내가 생각하는 나 vs 실제 행동하는 나)
              </span>
              <span className="text-[10px] text-sky-300">★ = 프로필 설정</span>
            </div>
            <div className="space-y-1.5">
              {profile.interestSpectrum.map((sl) => (
                <div key={sl.key} className="flex items-center gap-2.5 text-[11px]">
                  <span className="w-24 text-slate-300 font-semibold truncate shrink-0">
                    {sl.declared ? "★ " : ""}
                    {sl.label}
                  </span>
                  <div className="flex-1 h-2 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.max(sl.actualPct, sl.count > 0 ? 6 : 0)}%` }}
                      className={`h-full rounded-full ${
                        sl.declared
                          ? "bg-gradient-to-r from-sky-500 to-cyan-400"
                          : "bg-gradient-to-r from-amber-500 to-orange-400"
                      }`}
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-slate-400 shrink-0">
                    {sl.actualPct}%
                  </span>
                </div>
              ))}
            </div>
            {profile.interestGapNote && (
              <p className="text-[11px] text-amber-300/90 pt-1 leading-relaxed">
                💡 {profile.interestGapNote}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 3. 하단 FM 시그니처: 3대 영역 × 24개 세부 스탯 테이블 */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-black text-white flex items-center gap-2">
            <span>FM 세부 능력치 (3대 영역 × 24개 스탯)</span>
            <span className="text-[11px] font-normal text-slate-500">
              — 항목에 마우스를 올리면 산출 근거가 표시됩니다
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono">
            <span className="text-emerald-300 font-bold">■ 16~20 월드클래스</span>
            <span className="text-sky-300 font-bold">■ 11~15 우수</span>
            <span className="text-slate-400">■ 1~10 성장 중</span>
            <span className="text-slate-500">■ ? 미측정(체험 시 해금)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <StatColumn
            title="분석 · 지성 (Analytical)"
            subtitle="정보 해석 · 확률 정밀도"
            icon={<Brain className="w-4 h-4 text-sky-400" />}
            stats={profile.analytical}
            accentBorder="border-sky-500/25"
          />
          <StatColumn
            title="멘탈 · 성향 (Mental)"
            subtitle="편향 제어 · 역발상 · 승부욕"
            icon={<Flame className="w-4 h-4 text-amber-400" />}
            stats={profile.mental}
            accentBorder="border-amber-500/25"
          />
          <StatColumn
            title="생태계 · 임팩트 (Impact)"
            subtitle="공익 나눔 · 공론 · 꾸준함"
            icon={<Sprout className="w-4 h-4 text-emerald-400" />}
            stats={profile.impact}
            accentBorder="border-emerald-500/25"
          />
        </div>
      </div>

      {/* 4. 하단 보안 안내 & 챌린지 연동 */}
      <div className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-1.5 text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>
            Decision DNA는 오직 본인 성장 확인용 자기 거울(Self-Mirror)이며, 외부 광고 타겟팅과 100% 분리됩니다 (ADR-007).
          </span>
        </div>
        <Link
          href="/challenge"
          className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 text-xs font-black inline-flex items-center justify-center gap-1.5 shrink-0 transition"
        >
          <Swords className="w-3.5 h-3.5" />
          <span>내 스탯으로 친구와 챌린지</span>
        </Link>
      </div>
    </section>
  );
}
