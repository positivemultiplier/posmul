"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Trophy,
  TrendingUp,
  Film,
  Building2,
  Bot,
  Users,
  Swords,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Sparkles,
  MessageSquare,
  Send,
  Play,
  RotateCcw,
  Sliders,
  MapPin,
  Crown,
} from "lucide-react";
import {
  CATEGORY_LEAGUES,
  type LeagueCategoryKey,
  type LeagueStandingMember,
  type LockerComment,
} from "./data/league-samples";

const CATEGORY_TABS: Array<{
  key: LeagueCategoryKey;
  label: string;
  sub: string;
  icon: React.ReactNode;
}> = [
  { key: "economy", label: "증시 · 경제 리그", sub: "평일 장 리듬", icon: <TrendingUp className="w-4 h-4" /> },
  { key: "culture", label: "문화 · 예술 · 소비 리그", sub: "주간 차트 · 스폰서", icon: <Film className="w-4 h-4" /> },
  { key: "housing", label: "주거 · 생활경제 리그", sub: "Housing-Pro 전문가 톤", icon: <Building2 className="w-4 h-4" /> },
];

function sortStandings(list: LeagueStandingMember[]): LeagueStandingMember[] {
  return [...list].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return a.brierScore - b.brierScore; // 동점 시 Brier 정밀도 우선 (메타인지 원칙)
  });
}

export default function PredictionLeagueLabPage() {
  const [catKey, setCatKey] = useState<LeagueCategoryKey>("economy");
  const [simulatedWins, setSimulatedWins] = useState<Record<LeagueCategoryKey, boolean>>({
    economy: false,
    culture: false,
    housing: false,
  });
  const [extraComments, setExtraComments] = useState<Record<LeagueCategoryKey, LockerComment[]>>({
    economy: [],
    culture: [],
    housing: [],
  });
  const [commentInput, setCommentInput] = useState("");

  // Phase 2 프리뷰: 다마고치 분신 몰트봇 FM 전술 슬라이더 (주거 전문가 리그에선 기본 숨김)
  const [showPhase2Tactics, setShowPhase2Tactics] = useState(false);
  const [tacticFactWeight, setTacticFactWeight] = useState(75);
  const [tacticContrarian, setTacticContrarian] = useState(60);
  const [tacticAntiOverconf, setTacticAntiOverconf] = useState(70);

  const league = CATEGORY_LEAGUES[catKey];
  const isSimulatedWin = simulatedWins[catKey];

  // 시뮬레이션 승리 버튼 클릭 시 조별 순위표 실시간 재정렬 (승점 +3, 상대 패 +1)
  const standings = sortStandings(
    league.standings.map((m) => {
      if (!isSimulatedWin) return m;
      if (m.isMe) {
        return {
          ...m,
          wins: m.wins + 1,
          points: m.points + 3,
          brierScore: Number(Math.max(0.08, m.brierScore - 0.01).toFixed(2)),
        };
      }
      if (m.id === league.rivalId) {
        return { ...m, losses: m.losses + 1 };
      }
      return m;
    })
  );

  const myRank = standings.findIndex((m) => m.isMe) + 1;
  const mergedComments = [...extraComments[catKey], ...league.lockerComments];

  const handleSimulateWin = () => {
    setSimulatedWins((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    const item: LockerComment = {
      id: `u-${Date.now()}`,
      author: "나 (주권시민)",
      badge: `${myRank}위`,
      body: commentInput.trim(),
      time: "방금 전",
    };
    setExtraComments((prev) => ({
      ...prev,
      [catKey]: [item, ...prev[catKey]],
    }));
    setCommentInput("");
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 1. 상단 헤더: 시즌 승강제 리그 vs 전체 누적 랭킹(/ranking) 역할 명확 분리 */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0e1629] via-[#131b30] to-[#0d1726] border border-amber-400/25 p-5 sm:p-6 shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/prediction"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>예측 마켓으로</span>
            </Link>

            {/* 핵심 구분 배지: 시즌 리그 vs 전체 누적 랭킹 */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-black inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                <span>현재: 카테고리별 시즌 승강제 리그 (단기 1:1 · PMP 보상)</span>
              </span>
              <Link
                href="/ranking"
                className="px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-sky-400/35 text-sky-300 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>전체 누적 랭킹 (전국·읍면동 명예의 전당) →</span>
              </Link>
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              PosMul 카테고리별 승강제 리그 (IDEA-006 프로토타입)
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              전체 누적 랭킹과 분리된 <strong className="text-slate-200">8~12인 조별 시즌 승강전</strong>입니다. 관심 분야 리그에서 인간 유저 및 공식 <strong className="text-sky-300">[AI 스파링 봇]</strong>과 1:1 승부를 펼쳐 승격과 PMP 보상을 획득하세요.
            </p>
          </div>

          {/* Phase 1 핵심 3대 카테고리 리그 선택 탭 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CATEGORY_TABS.map((tab) => {
              const active = catKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCatKey(tab.key)}
                  className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
                    active
                      ? "bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10"
                      : "bg-slate-950/60 border-white/[0.08] hover:border-white/25"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {tab.icon}
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-black text-white">{tab.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tab.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 메인 2단 그리드: 좌측(7) 조별 승강제 순위표 / 우측(5) 1:1 매치업 + 라커룸 + Phase 2 몰트봇 전술 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 좌측 7컬럼: 8인 조별 승강제 순위표 */}
          <div className="lg:col-span-7 rounded-3xl bg-[#111520] border border-white/[0.09] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-300 text-[11px] font-black">
                    {league.divisionName}
                  </span>
                  <span className="text-[11px] text-slate-400 font-semibold">
                    인간 {league.humanCount}명 + 공식 AI 스파링 {league.aiBotCount}봇
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-white">
                  {league.title} — 조별 순위표
                </h2>
                <p className="text-[11px] text-slate-400">{league.scheduleRule}</p>
              </div>

              <div className="text-right text-[11px] space-y-0.5">
                <div className="text-emerald-300 font-bold">↑ 1~2위 승격 (+{league.promotionRewardPmp} PMP)</div>
                <div className="text-rose-400 font-bold">↓ 7~8위 강등</div>
              </div>
            </div>

            {/* 순위표 리스트 */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-12 px-3 py-1 text-[10px] font-bold text-slate-500 uppercase">
                <span className="col-span-1">순위</span>
                <span className="col-span-5">참가자 (인간 · AI 스파링)</span>
                <span className="col-span-2 text-center">승-무-패</span>
                <span className="col-span-2 text-center">Brier</span>
                <span className="col-span-2 text-right">승점</span>
              </div>

              {standings.map((member, idx) => {
                const rank = idx + 1;
                const isPromo = rank <= 2;
                const isReleg = rank >= 7;

                return (
                  <div
                    key={member.id}
                    className={`grid grid-cols-12 items-center px-3 py-2.5 rounded-2xl border text-xs transition-all ${
                      member.isMe
                        ? "bg-amber-500/15 border-amber-400/60 shadow-md"
                        : isPromo
                        ? "bg-emerald-950/25 border-emerald-500/25"
                        : isReleg
                        ? "bg-rose-950/20 border-rose-500/20"
                        : "bg-slate-950/60 border-white/[0.05]"
                    }`}
                  >
                    {/* 순위 + 승강 화살표 */}
                    <div className="col-span-1 flex items-center gap-0.5 font-mono font-black">
                      <span
                        className={
                          isPromo
                            ? "text-emerald-400"
                            : isReleg
                            ? "text-rose-400"
                            : "text-slate-300"
                        }
                      >
                        {rank}
                      </span>
                      {isPromo && <ArrowUp className="w-3 h-3 text-emerald-400" />}
                      {isReleg && <ArrowDown className="w-3 h-3 text-rose-400" />}
                    </div>

                    {/* 참가자명 & 배지 */}
                    <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-2">
                      {member.isAiBot ? (
                        <span
                          title="빈자리를 채우는 공식 AI 스파링 봇 (PMP/PMC 보상 0원)"
                          className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-black inline-flex items-center gap-0.5 shrink-0"
                        >
                          <Bot className="w-2.5 h-2.5" />
                          <span>AI</span>
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px] font-bold shrink-0">
                          {member.dnaCode || "시민"}
                        </span>
                      )}
                      <span
                        className={`truncate font-bold ${
                          member.isMe ? "text-amber-300 font-black" : "text-slate-200"
                        }`}
                      >
                        {member.isMe ? "★ " : ""}
                        {member.name}
                      </span>
                    </div>

                    {/* 전적 */}
                    <div className="col-span-2 text-center font-mono text-[11px] text-slate-300">
                      {member.wins}-{member.draws}-{member.losses}
                    </div>

                    {/* Brier 정밀도 (동점자 타이브레이커) */}
                    <div className="col-span-2 text-center font-mono text-[11px] text-sky-300">
                      {member.brierScore.toFixed(2)}
                    </div>

                    {/* 승점 */}
                    <div className="col-span-2 text-right font-mono font-black text-white">
                      {member.points}
                      <span className="text-[10px] text-slate-500 font-normal ml-0.5">pt</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 온기 지도 연계 & 경제 헌법 안내 */}
            <div className="pt-2 space-y-2 text-[11px]">
              <div className="p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/25 flex items-center justify-between gap-2 text-emerald-200">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{league.impactMapRewardText}</span>
                </span>
                <Link href="/donation/map" className="text-emerald-300 font-black shrink-0 hover:underline">
                  온기 지도 →
                </Link>
              </div>
              <div className="flex items-center gap-1.5 text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>
                  승점 동점 시 <strong className="text-slate-300">Brier 정밀도</strong> 우선 · 공식 AI 스파링 봇은 <strong className="text-slate-300">PMP/PMC 보상 0원</strong> · 인간 유저 유입 시 다음 시즌 자동 교체
                </span>
              </div>
            </div>
          </div>

          {/* 우측 5컬럼: 이번 라운드 1:1 매치업 + 라커룸 썰전 + Phase 2 몰트봇 전술 프리뷰 */}
          <div className="lg:col-span-5 space-y-5">
            {/* 이번 라운드 1:1 매치업 */}
            <div className="rounded-3xl bg-[#111520] border border-amber-500/30 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 font-black inline-flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5" />
                  <span>{league.roundLabel}</span>
                </span>
                <span className="font-mono text-slate-400">내 현재 순위 #{myRank}</span>
              </div>

              {/* 1:1 VS 배너 */}
              <div className="rounded-2xl bg-slate-950/80 border border-white/[0.06] p-4 flex items-center justify-between gap-2">
                <div className="text-center flex-1">
                  <div className="text-[10px] text-amber-300 font-black">나 (OVR 84)</div>
                  <div className="text-sm font-black text-white mt-0.5">주권시민</div>
                </div>
                <div className="px-3 py-1 rounded-xl bg-slate-900 border border-white/10 font-mono font-black text-sm text-amber-400">
                  {isSimulatedWin ? "2 : 1 승!" : "1 : 0 진행"}
                </div>
                <div className="text-center flex-1">
                  <div className="text-[10px] text-sky-300 font-black">
                    {league.rivalIsBot ? `🤖 AI 스파링 (OVR ${league.rivalOvr})` : `상대 시민 (OVR ${league.rivalOvr})`}
                  </div>
                  <div className="text-sm font-black text-slate-200 mt-0.5 truncate">
                    {league.rivalName}
                  </div>
                </div>
              </div>

              {/* 이번 라운드 3문제 대결 현황 */}
              <div className="space-y-2">
                {league.matchQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-white/[0.06] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-200 truncate">{q.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                          q.status === "WON" || isSimulatedWin
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        {q.status === "WON" ? "적중 +1" : isSimulatedWin ? "정산 완료" : "정산 대기"}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>
                        내 픽: <strong className="text-amber-300">{q.myPick}</strong>
                      </span>
                      <span>
                        상대 픽: <strong className="text-slate-300">{q.rivalPick}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* 1클릭 시뮬레이션 버튼 */}
              <button
                type="button"
                onClick={handleSimulateWin}
                className={`w-full py-3 rounded-2xl text-xs font-black inline-flex items-center justify-center gap-2 transition shadow-lg ${
                  isSimulatedWin
                    ? "bg-slate-800 hover:bg-slate-700 text-slate-200"
                    : "bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950"
                }`}
              >
                {isSimulatedWin ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>시뮬레이션 되돌리기</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>이번 라운드 승리 시뮬레이션 (승점 +3 → 순위 변동 보기!)</span>
                  </>
                )}
              </button>
            </div>

            {/* 조별 라커룸 썰전 (Forum 연계 — 이사회 절충안 반영) */}
            <div className="rounded-3xl bg-[#111520] border border-white/[0.08] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-sky-400" />
                  <span>조별 라커룸 썰전 (Forum 연계 · {mergedComments.length})</span>
                </h3>
                <span className="text-[10px] text-slate-500">같은 조 8명 전용</span>
              </div>

              <div className="space-y-2 max-h-[150px] overflow-y-auto pr-1">
                {mergedComments.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-xl bg-slate-950/70 border border-white/[0.05] text-xs space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-slate-200">{c.author}</span>
                      <span className="px-1.5 py-0.2 rounded bg-slate-800 text-amber-300 font-mono text-[10px]">
                        {c.badge}
                      </span>
                      <span className="text-[10px] text-slate-500 ml-auto">{c.time}</span>
                    </div>
                    <p className="text-slate-300 text-[11px]">{c.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="같은 조 경쟁자들에게 판세 분석 한마디..."
                  className="flex-1 bg-slate-950 border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            {/* Phase 2 예고: 다마고치 분신 몰트봇 FM 전술판 (주거 전문가 리그에서는 톤 분리!) */}
            {!league.isProfessionalTone ? (
              <div className="rounded-3xl bg-gradient-to-br from-purple-950/35 via-[#111520] to-slate-950 border border-purple-500/30 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    <div>
                      <div className="text-xs font-black text-white">
                        Phase 2 예고 · 내 분신 몰트봇 FM 전술판
                      </div>
                      <div className="text-[10px] text-purple-300/80">
                        포스멀 캐릭터를 코칭해 AI 리그에서 PMB → PMP 획득 (일일 150 Cap)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPhase2Tactics((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/35 text-purple-200 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>{showPhase2Tactics ? "접기" : "미리보기"}</span>
                  </button>
                </div>

                {showPhase2Tactics && (
                  <div className="space-y-3 pt-2 border-t border-purple-500/20 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-300 font-bold">팩트/데이터 비중</span>
                        <span className="font-mono text-sky-300">{tacticFactWeight}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={95}
                        value={tacticFactWeight}
                        onChange={(e) => setTacticFactWeight(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-300 font-bold">역발상 배짱 (대중 쏠림 저항)</span>
                        <span className="font-mono text-purple-300">{tacticContrarian}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={95}
                        value={tacticContrarian}
                        onChange={(e) => setTacticContrarian(Number(e.target.value))}
                        className="w-full accent-purple-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-300 font-bold">과신 억제 강도 (Brier 보정)</span>
                        <span className="font-mono text-emerald-300">{tacticAntiOverconf}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={95}
                        value={tacticAntiOverconf}
                        onChange={(e) => setTacticAntiOverconf(Number(e.target.value))}
                        className="w-full accent-emerald-400"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 bg-slate-950/70 p-2.5 rounded-xl border border-white/[0.06]">
                      🤖 <strong>봇 라커룸 보고:</strong> &ldquo;감독님 전술 반영 완료! 데이터 비중 {tacticFactWeight}% · 역발상 {tacticContrarian}% 세팅으로 다음 AI 리그 라운드 출전 준비됐습니다!&rdquo;
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-950/70 border border-white/[0.08] p-4 text-xs text-slate-400 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong className="text-slate-200">Housing-Pro 전문가 톤 적용:</strong> 주거·생활경제 리그에서는 게임 캐릭터 연출을 숨기고 실무·지표 분석 중심으로 운영합니다.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
