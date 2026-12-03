"use client";

import React, { useState } from "react";
import {
  Eye,
  Lock,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Send,
  TrendingUp,
  Gift,
  ShieldCheck,
} from "lucide-react";
import { SponsorYoutubePlayer } from "./SponsorYoutubePlayer";

interface CommentItem {
  id: string;
  author: string;
  pick: "YES" | "NO";
  body: string;
  time: string;
}

const INITIAL_COMMENTS: CommentItem[] = [
  {
    id: "c1",
    author: "광주동구_분석가",
    pick: "YES",
    body: "초반 24시간 31만 뷰면 숏츠 알고리즘 탄 상태라 7일 내 100만 무난히 넘을 듯합니다. 디자인 임팩트가 크네요.",
    time: "방금 전",
  },
  {
    id: "c2",
    author: "데이터마케터K",
    pick: "NO",
    body: "동종 가전 CF는 첫 이틀 반짝하고 4일 차부터 조회수 곡선이 꺾이는 경우가 많습니다. 85만 선에서 멈출 것으로 봅니다.",
    time: "12분 전",
  },
];

export function DraftACinemaViews() {
  const [unlocked, setUnlocked] = useState(false);
  const [selectedSide, setSelectedSide] = useState<"YES" | "NO">("YES");
  const [stakePmp, setStakePmp] = useState(300);
  const [confidence, setConfidence] = useState(75);
  const [submitted, setSubmitted] = useState(false);

  const [yesPool, setYesPool] = useState(58200);
  const [noPool, setNoPool] = useState(41800);
  const [comments, setComments] = useState<CommentItem[]>(INITIAL_COMMENTS);
  const [commentText, setCommentText] = useState("");

  const totalPool = yesPool + noPool;
  const yesRatio = Math.round((yesPool / totalPool) * 100);
  const noRatio = 100 - yesRatio;

  const currentViews = 312480;
  const targetViews = 1000000;
  const viewProgressPct = Math.round((currentViews / targetViews) * 100);

  const handleParticipate = () => {
    if (!unlocked || submitted) return;
    if (selectedSide === "YES") {
      setYesPool((prev) => prev + stakePmp);
    } else {
      setNoPool((prev) => prev + stakePmp);
    }
    setSubmitted(true);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setComments((prev) => [
      {
        id: `c-${Date.now()}`,
        author: "나 (시민 참여자)",
        pick: selectedSide,
        body: commentText.trim(),
        time: "방금 전",
      },
      ...prev,
    ]);
    setCommentText("");
  };

  const handleReset = () => {
    setUnlocked(false);
    setSubmitted(false);
  };

  return (
    <div className="space-y-6">
      {/* 메인 2단 그리드: 좌측 시네마 + 균형 브리핑 / 우측 실시간 오라클 + 예측 패널 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 좌측 7컬럼: YouTube 시네마 + 양쪽 균형 흥행 브리핑 */}
        <div className="lg:col-span-7 space-y-5">
          <SponsorYoutubePlayer
            defaultVideoId="dQw4w9WgXcQ"
            requiredSeconds={30}
            rewardPmp={50}
            sponsorName="A테크 코리아"
            donationCause="적중자 PMC로 지역아동센터 국산 고효율 가전 직배송 후원"
            unlocked={unlocked}
            onUnlock={() => setUnlocked(true)}
            onReset={handleReset}
          />

          {/* 양쪽 균형 흥행 브리핑 */}
          <div className="rounded-3xl bg-[#111520] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-sky-400" />
                <span>AI 양쪽 균형 흥행 브리핑 (데이터 근거)</span>
              </h3>
              <span className="text-[11px] text-slate-500">공식 오라클: YouTube Data API</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-sky-950/35 border border-sky-500/25 p-4 space-y-2">
                <div className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>100만 돌파 긍정 근거 (Yes)</span>
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>공개 24시간 만에 31.2만 뷰 달성 (카테고리 평균 대비 1.8배 속도)</li>
                  <li>핵심 기능 시연 장면이 숏츠·커뮤니티로 자발 확산 중</li>
                </ul>
              </div>

              <div className="rounded-2xl bg-rose-950/35 border border-rose-500/25 p-4 space-y-2">
                <div className="text-xs font-black text-rose-300 flex items-center gap-1.5">
                  <ThumbsDown className="w-3.5 h-3.5" />
                  <span>100만 미만 신중 근거 (No)</span>
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>동종 신제품 캠페인 최근 3편의 7일 평균 조회수는 74만 뷰</li>
                  <li>3일 차 이후 유료 집행 종료 시 오가닉 유입 둔화 패턴 반복</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* 우측 5컬럼: 실시간 YouTube 오라클 + 예측 참여 패널 */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          {/* 실시간 조회수 오라클 카드 */}
          <div className="rounded-3xl bg-[#111520] border border-sky-500/30 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between text-xs">
              <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-black inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                <span>실시간 YouTube 오라클</span>
              </span>
              <span className="font-mono text-amber-300 font-bold">마감 D-5 14:22</span>
            </div>

            <h2 className="text-lg font-black text-white leading-snug break-keep">
              "A테크 신제품 공식 런칭 CF, 공개 7일 내 유튜브 조회수 100만 회를 돌파할까?"
            </h2>

            {/* 조회수 진행 바 */}
            <div className="rounded-2xl bg-slate-950/80 border border-white/[0.06] p-3.5 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-400">현재 공식 조회수</span>
                <span className="text-lg font-black font-mono text-white">
                  {currentViews.toLocaleString()}
                  <span className="text-xs text-slate-500 font-normal"> / 1,000,000회</span>
                </span>
              </div>
              <div className="h-2.5 bg-slate-900 rounded-full overflow-hidden">
                <div
                  style={{ width: `${viewProgressPct}%` }}
                  className="h-full bg-gradient-to-r from-sky-500 to-cyan-400"
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>달성률 {viewProgressPct}%</span>
                <span className="text-emerald-400 font-semibold">
                  후원 기부 풀: 국산 제습기 5대 상당 (확정 예산 담보)
                </span>
              </div>
            </div>

            {/* 현재 시민 예측 분포 */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-black">
                <span className="text-sky-400">100만 돌파 ({yesRatio}%)</span>
                <span className="text-rose-400">100만 미만 ({noRatio}%)</span>
              </div>
              <div className="h-3 bg-slate-900 rounded-full overflow-hidden flex">
                <div style={{ width: `${yesRatio}%` }} className="bg-sky-500 h-full transition-all" />
                <div style={{ width: `${noRatio}%` }} className="bg-rose-500 h-full transition-all" />
              </div>
              <div className="text-[11px] text-slate-500 text-right font-mono">
                총 참여 풀 {totalPool.toLocaleString()} PMP
              </div>
            </div>

            {/* 예측 참여 폼 (시청 완료 전 잠금) */}
            {!unlocked ? (
              <div className="rounded-2xl bg-amber-950/40 border border-amber-500/30 p-4 text-center space-y-2">
                <Lock className="w-5 h-5 text-amber-400 mx-auto" />
                <div className="text-xs font-bold text-amber-200">
                  좌측 광고를 30초 시청하면 예측이 해금됩니다!
                </div>
                <p className="text-[11px] text-slate-400">
                  시청 완료 시 +50 PMP를 받고 바로 참여할 수 있습니다. (좌측 &apos;데모 즉시 완료&apos;로 바로 확인 가능)
                </p>
              </div>
            ) : submitted ? (
              <div className="rounded-2xl bg-emerald-950/50 border border-emerald-500/40 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-black text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>스폰서 예측 참여 완료!</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  선택: <strong className="text-white">{selectedSide === "YES" ? "100만 돌파 (Yes)" : "100만 미만 (No)"}</strong> ·{" "}
                  <strong className="text-amber-300">{stakePmp} PMP</strong> · 확신도{" "}
                  <strong className="text-sky-300">{confidence}%</strong>
                </p>
                <div className="pt-1 border-t border-emerald-500/20 text-[11px] text-emerald-200/80 flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 shrink-0" />
                  <span>적중 시 A테크 후원 풀에서 PMC(공익 물품 배분 티켓)가 지급됩니다.</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 pt-2 border-t border-white/[0.08]">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSide("YES")}
                    className={`p-3 rounded-2xl border text-left transition ${
                      selectedSide === "YES"
                        ? "bg-sky-500/20 border-sky-400 text-white shadow-md"
                        : "bg-slate-950/60 border-white/[0.08] text-slate-400 hover:text-white"
                    }`}
                  >
                    <div className="text-xs font-black">100만 돌파 (Yes)</div>
                    <div className="text-[11px] font-mono text-sky-300 mt-0.5">{yesRatio}% 선택 중</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSide("NO")}
                    className={`p-3 rounded-2xl border text-left transition ${
                      selectedSide === "NO"
                        ? "bg-rose-500/20 border-rose-400 text-white shadow-md"
                        : "bg-slate-950/60 border-white/[0.08] text-slate-400 hover:text-white"
                    }`}
                  >
                    <div className="text-xs font-black">100만 미만 (No)</div>
                    <div className="text-[11px] font-mono text-rose-300 mt-0.5">{noRatio}% 선택 중</div>
                  </button>
                </div>

                {/* 참여 PMP & 확신도 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-bold">참여 PMP</span>
                    <div className="flex gap-1.5">
                      {[100, 300, 500, 1000].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setStakePmp(v)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                            stakePmp === v
                              ? "bg-amber-400 text-slate-950 border-amber-300"
                              : "bg-slate-900 text-slate-400 border-white/[0.08]"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-bold">내 확신도 (메타인지)</span>
                    <div className="flex gap-1.5">
                      {[60, 75, 90].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setConfidence(c)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                            confidence === c
                              ? "bg-sky-400 text-slate-950 border-sky-300"
                              : "bg-slate-900 text-slate-400 border-white/[0.08]"
                          }`}
                        >
                          {c}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleParticipate}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 text-slate-950 font-black text-sm shadow-xl transition"
                >
                  {selectedSide === "YES" ? "100만 돌파" : "100만 미만"}에 {stakePmp} PMP 예측 참여
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>정치·토론 기록 미연동 · 기업에는 익명 집계 통계만 제공 (ADR-007)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 하단: 광고 한줄평 토론 (자연스러운 제품 각인) */}
      <div className="rounded-3xl bg-[#111520] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-amber-400" />
            <span>광고 흥행 분석 & 제품 한줄평 ({comments.length})</span>
          </h3>
          <span className="text-[11px] text-slate-500">유저들이 스스로 제품 장단점을 토론</span>
        </div>

        <form onSubmit={handleAddComment} className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="이 광고가 100만 뷰를 넘을지/못 넘을지 근거를 남겨보세요..."
            className="flex-1 bg-slate-950 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>등록</span>
          </button>
        </form>

        <div className="space-y-2.5">
          {comments.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/[0.05] space-y-1 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-200">{c.author}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    c.pick === "YES"
                      ? "bg-sky-500/20 text-sky-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {c.pick === "YES" ? "100만 돌파 픽" : "100만 미만 픽"}
                </span>
                <span className="text-[10px] text-slate-500">{c.time}</span>
              </div>
              <p className="text-slate-300 leading-relaxed">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
