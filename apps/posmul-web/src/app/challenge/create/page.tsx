"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  Zap,
  Clock,
  Lock,
  Globe,
  Copy,
  Check,
  Flame,
  Link2,
} from "lucide-react";
import { CHALLENGE_PRESETS, ChallengePreset } from "../types";
import { createChallengeAction } from "../actions/challenge.actions";

function CreateChallengeFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const linkedGameId = searchParams.get("linkedGameId") || undefined;
  const linkedSlug = searchParams.get("linkedSlug") || undefined;
  const linkedTitle = searchParams.get("linkedTitle") || undefined;
  const isTailMode = Boolean(linkedGameId || linkedTitle);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    isTailMode ? "" : "coffee"
  );
  const [title, setTitle] = useState(
    isTailMode ? "" : CHALLENGE_PRESETS[0].title
  );
  const [category, setCategory] = useState<
    "CASUAL" | "SPORTS" | "FANDOM" | "COMPANY" | "COUPLE" | "STUDY"
  >(isTailMode ? "SPORTS" : CHALLENGE_PRESETS[0].category);
  const [options, setOptions] = useState<string[]>(
    isTailMode ? ["그렇다 (Yes)", "아니다 (No)"] : CHALLENGE_PRESETS[0].options
  );
  const [durationHours, setDurationHours] = useState<number>(
    isTailMode ? 3 : CHALLENGE_PRESETS[0].defaultDurationHours
  );
  const [hostOptionIndex, setHostOptionIndex] = useState<number>(0);
  const [hostBetAmount, setHostBetAmount] = useState<number>(300);
  // 적극적 참여 유도: 기본값 PUBLIC (단톡방 공유 + 오픈 피드 동시 노출)
  const [visibility, setVisibility] = useState<"PRIVATE" | "PUBLIC">("PUBLIC");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdChallengeId, setCreatedChallengeId] = useState<string | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const handleSelectPreset = (preset: ChallengePreset) => {
    setSelectedPresetId(preset.id);
    setTitle(preset.title);
    setCategory(preset.category);
    setOptions([...preset.options]);
    setDurationHours(preset.defaultDurationHours);
    setHostOptionIndex(0);
  };

  const handleOptionChange = (idx: number, val: string) => {
    const updated = [...options];
    updated[idx] = val;
    setOptions(updated);
  };

  const handleAddOption = () => {
    if (options.length < 4) {
      setOptions([...options, `선택지 ${options.length + 1}`]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("질문을 입력해주세요!");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createChallengeAction({
        title,
        options,
        category,
        visibility,
        durationHours,
        hostOptionIndex,
        hostBetAmount,
        linkedGameId,
        linkedGameSlug: linkedSlug,
        linkedGameTitle: linkedTitle,
      });

      if (res.success && res.challengeId) {
        setCreatedChallengeId(res.challengeId);
      } else if (res.requireLogin) {
        if (
          confirm(
            "챌린지 룸을 개설하려면 로그인이 필요합니다. 로그인 페이지로 이동할까요?"
          )
        ) {
          router.push(`/auth/login?redirectTo=/challenge/create`);
        }
      } else {
        alert(res.error || "챌린지 생성에 실패했습니다.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "오류가 발생했습니다.";
      alert(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyLink = () => {
    if (!createdChallengeId) return;
    const url = `${window.location.origin}/challenge/${createdChallengeId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareTwitter = () => {
    if (!createdChallengeId) return;
    const url = `${window.location.origin}/challenge/${createdChallengeId}`;
    const hostChoice = options[hostOptionIndex] || "내 선택";
    const tweetText = `[PosMul 예측 대결 챌린지]\n"${title}"\n\n나는 [${hostChoice}]에 ${hostBetAmount} PMP로 예측 참여했다! 반대 의견 있는 사람 도전해봐!\n${url}`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`,
      "_blank"
    );
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 py-6 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* 상단 네비게이션 헤더 */}
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
          <Link
            href={linkedSlug ? `/prediction/${linkedSlug}` : "/challenge"}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{linkedSlug ? "공식 게임으로 돌아가기" : "챌린지 로비로"}</span>
          </Link>
          <div className="flex items-center gap-1 text-xs text-amber-400 font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>내 첫 참여 {hostBetAmount.toLocaleString()} PMP 예치 (수수료 0%)</span>
          </div>
        </div>

        {/* 연계 챌린지 배너 */}
        {isTailMode && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-slate-900 border border-amber-500/40 flex items-start gap-2.5 text-xs">
            <Link2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black text-amber-300">
                공식 예측 연계 챌린지 모드
              </div>
              <div className="text-slate-300 line-clamp-1">
                원본 마켓: <strong className="text-white">{linkedTitle}</strong>
              </div>
              <p className="text-[11px] text-slate-400">
                여기서 만든 챌린지는 친구 링크 공유뿐 아니라 원본 예측 페이지에도 함께 노출됩니다!
              </p>
            </div>
          </div>
        )}

        {/* 타이틀 배너 */}
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[11px] font-black">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>{isTailMode ? "공식 이슈 연계 챌린지" : "단독 & 연계 예측 챌린지"}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {isTailMode
              ? "이 이슈로 예측 챌린지 만들기"
              : "10초 만에 예측 챌린지 만들기"}
          </h1>
          <p className="text-xs text-slate-400">
            카톡·SNS로 친구를 초대해 예측 판단력을 겨루고, 1:1 라이벌 전적과 황금 승리 인증서를 쌓아보세요! (수수료 0% · 현금성 없음)
          </p>
        </div>

        {/* 1. 6대 일상 프리셋 템플릿 선택 바 */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-300">
            빠른 프리셋 템플릿 선택 (탭하면 자동 작성!)
          </label>
          <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
            {CHALLENGE_PRESETS.map((preset) => {
              const isSelected = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shrink-0 transition-all border ${
                    isSelected
                      ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md font-extrabold scale-[1.02]"
                      : "bg-[#111520] text-slate-400 border-white/[0.08] hover:text-white hover:bg-slate-800"
                  }`}
                >
                  <span>{preset.icon}</span>
                  <span>{preset.categoryLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 폼 입력창 */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 bg-[#111520] border border-white/[0.08] p-5 sm:p-6 rounded-3xl shadow-xl"
        >
          {/* 질문 제목 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
              <span>챌린지 예측 질문</span>
              <span className="text-[10px] text-slate-500 font-normal">
                참여자 합의 가능 기준 권장
              </span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isTailMode
                  ? "예: 전반전 추가시간 4분 넘을까? / 손흥민 전반에 넘어진다?"
                  : "예: 오늘 북런던 더비 손흥민 골 넣을까?"
              }
              required
              className="w-full bg-[#0c0f17] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-amber-400 font-medium"
            />
          </div>

          {/* 선택지 목록 (2~4개) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300">
                선택지 설정 (내가 걸 항목을 선택하세요)
              </label>
              {options.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="text-[11px] text-sky-400 hover:underline font-bold"
                >
                  + 선택지 추가 (최대 4개)
                </button>
              )}
            </div>

            <div className="space-y-2">
              {options.map((opt, idx) => {
                const isHostPick = hostOptionIndex === idx;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHostOptionIndex(idx)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-black shrink-0 border transition ${
                        isHostPick
                          ? "bg-red-500 text-white border-red-400 shadow-md"
                          : "bg-slate-900 text-slate-400 border-white/[0.06] hover:text-white"
                      }`}
                    >
                      {isHostPick ? "내 픽" : `선택 ${idx + 1}`}
                    </button>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handleOptionChange(idx, e.target.value)}
                      placeholder={`선택지 ${idx + 1}`}
                      required
                      className="flex-1 bg-[#0c0f17] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              * 붉은색 [내 픽]으로 지정된 선택지에 방장의 초기 예측 참여가 반영됩니다.
            </p>
          </div>

          {/* 내 참여 PMP 설정 */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
              <span>내 참여 포인트 (PMP)</span>
              <span className="text-amber-400 text-xs font-black">
                {hostBetAmount.toLocaleString()} PMP
              </span>
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[100, 300, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setHostBetAmount(amt)}
                  className={`py-2 rounded-xl text-xs font-mono font-bold border transition ${
                    hostBetAmount === amt
                      ? "bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md"
                      : "bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white"
                  }`}
                >
                  +{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* 마감 시간 설정 */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>참여 마감 시간 (경기/상황 시작 시점)</span>
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "1시간 뒤", hours: 1 },
                { label: "3시간 뒤", hours: 3 },
                { label: "6시간 뒤", hours: 6 },
                { label: "24시간 뒤", hours: 24 },
              ].map((d) => (
                <button
                  key={d.hours}
                  type="button"
                  onClick={() => setDurationHours(d.hours)}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${
                    durationHours === d.hours
                      ? "bg-sky-500 text-slate-950 border-sky-400 font-black shadow-md"
                      : "bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* 공개 범위 토글 */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <label className="text-xs font-bold text-slate-300">
              공개 범위 설정
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVisibility("PUBLIC")}
                className={`p-3 rounded-2xl text-left border transition flex items-start gap-2.5 ${
                  visibility === "PUBLIC"
                    ? "bg-slate-900 border-sky-400/80 shadow-md"
                    : "bg-slate-950/50 border-white/[0.06] text-slate-500"
                }`}
              >
                <Globe
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    visibility === "PUBLIC" ? "text-sky-400" : "text-slate-500"
                  }`}
                />
                <div className="space-y-0.5">
                  <div
                    className={`text-xs font-bold ${
                      visibility === "PUBLIC" ? "text-white" : "text-slate-400"
                    }`}
                  >
                    오픈 챌린지 (추천)
                  </div>
                  <div className="text-[10px] text-slate-500">
                    링크 공유 + 공개 피드 노출로 더 많은 도전자와 판단력 대결! (수수료 0%)
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVisibility("PRIVATE")}
                className={`p-3 rounded-2xl text-left border transition flex items-start gap-2.5 ${
                  visibility === "PRIVATE"
                    ? "bg-slate-900 border-amber-400/80 shadow-md"
                    : "bg-slate-950/50 border-white/[0.06] text-slate-500"
                }`}
              >
                <Lock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    visibility === "PRIVATE"
                      ? "text-amber-400"
                      : "text-slate-500"
                  }`}
                />
                <div className="space-y-0.5">
                  <div
                    className={`text-xs font-bold ${
                      visibility === "PRIVATE" ? "text-white" : "text-slate-400"
                    }`}
                  >
                    단톡방 비공개 (프라이빗)
                  </div>
                  <div className="text-[10px] text-slate-500">
                    링크 아는 친구끼리 시작 (5명 이상 모이면 자동 오픈 승격)
                  </div>
                </div>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 hover:from-amber-400 hover:to-red-400 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <span>PMP 참여 예치 및 챌린지 개설 중...</span>
            ) : (
              <>
                <Flame className="w-4 h-4" />
                <span>예측 챌린지 열고 카톡/트위터로 공유하기</span>
              </>
            )}
          </button>
        </form>

        {/* 개설 완료 팝업 모달 */}
        {createdChallengeId && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#111520] border border-amber-500/40 rounded-3xl p-6 max-w-md w-full space-y-5 shadow-2xl text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto text-xl">
                
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-black text-white">
                  예측 대결 챌린지가 개설되었습니다!
                </h3>
                <p className="text-xs text-slate-400">
                  아래 링크를 친구 단톡방이나 트위터에 올려 도전자를 모집하세요!
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleShareTwitter}
                  className="w-full py-3 rounded-xl bg-black hover:bg-slate-900 border border-white/20 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition"
                >
                  <span className="font-mono text-sm font-black">𝕏</span>
                  <span>트위터(X)에 도발장 올리기</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition"
                >
                  {copied ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>
                    {copied
                      ? "초대 링크 복사 완료!"
                      : "카카오톡/단톡방 초대 링크 복사하기"}
                  </span>
                </button>

                <Link
                  href={`/challenge/${createdChallengeId}`}
                  className="block w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold transition border border-white/[0.08]"
                >
                  챌린지 방으로 바로 입장하기 →
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CreateChallengePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] text-slate-400 flex items-center justify-center text-xs">
          챌린지 생성 화면을 불러오는 중...
        </div>
      }
    >
      <CreateChallengeFormContent />
    </Suspense>
  );
}
