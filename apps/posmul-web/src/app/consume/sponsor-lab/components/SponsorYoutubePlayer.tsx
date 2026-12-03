"use client";

import React, { useEffect, useState } from "react";
import {
  Play,
  CheckCircle2,
  Clock,
  Sparkles,
  Youtube,
  FastForward,
  RotateCcw,
} from "lucide-react";

interface SponsorYoutubePlayerProps {
  defaultVideoId: string;
  requiredSeconds?: number;
  rewardPmp?: number;
  sponsorName: string;
  donationCause: string;
  unlocked: boolean;
  onUnlock: () => void;
  onReset?: () => void;
}

function extractYoutubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").slice(0, 11);
      return id.length === 11 ? id : null;
    }
    const v = u.searchParams.get("v");
    if (v && v.length === 11) return v;
    const match = u.pathname.match(/\/(?:embed|shorts)\/([a-zA-Z0-9_-]{11})/);
    if (match?.[1]) return match[1];
  } catch {
    return null;
  }
  return null;
}

export function SponsorYoutubePlayer({
  defaultVideoId,
  requiredSeconds = 30,
  rewardPmp = 50,
  sponsorName,
  donationCause,
  unlocked,
  onUnlock,
  onReset,
}: SponsorYoutubePlayerProps) {
  const [videoId, setVideoId] = useState(defaultVideoId);
  const [urlInput, setUrlInput] = useState("");
  const [isTracking, setIsTracking] = useState(false);
  const [watchedSec, setWatchedSec] = useState(0);

  useEffect(() => {
    if (!isTracking || unlocked) return;
    const id = setInterval(() => {
      setWatchedSec((prev) => {
        const next = prev + 1;
        if (next >= requiredSeconds) {
          setIsTracking(false);
          onUnlock();
          return requiredSeconds;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isTracking, unlocked, requiredSeconds, onUnlock]);

  const progressPct = unlocked
    ? 100
    : Math.min(100, Math.round((watchedSec / requiredSeconds) * 100));

  const handleApplyVideo = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = extractYoutubeId(urlInput);
    if (!parsed) return;
    setVideoId(parsed);
    setUrlInput("");
  };

  const handleQuickComplete = () => {
    setWatchedSec(requiredSeconds);
    setIsTracking(false);
    onUnlock();
  };

  const handleResetDemo = () => {
    setWatchedSec(0);
    setIsTracking(false);
    onReset?.();
  };

  return (
    <div className="rounded-3xl bg-[#111520] border border-white/[0.08] overflow-hidden shadow-2xl">
      {/* 착한 앞광고 공식 스폰서 배너 (ADR-007 의무 표기) */}
      <div className="px-4 py-3 bg-gradient-to-r from-emerald-950/70 via-teal-950/50 to-slate-900 border-b border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black text-[11px]">
            스폰서 · {sponsorName} 기부 후원 예측
          </span>
          <span className="text-slate-300 font-medium hidden sm:inline">
            {donationCause}
          </span>
        </div>
        <span className="text-[11px] text-emerald-300/80 font-semibold">
          공정위 표시·광고 기준 준수 (유료 광고 포함)
        </span>
      </div>

      {/* 16:9 YouTube 임베드 플레이어 */}
      <div className="relative w-full aspect-video bg-black">
        <iframe
          className="w-full h-full"
          src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
          title={`${sponsorName} 스폰서 광고 영상`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
        {!isTracking && !unlocked && (
          <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex justify-end">
            <button
              type="button"
              onClick={() => setIsTracking(true)}
              className="pointer-events-auto px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-lg inline-flex items-center gap-1.5 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>시청 타이머 시작 ({requiredSeconds}초 → +{rewardPmp} PMP)</span>
            </button>
          </div>
        )}
      </div>

      {/* 시청 게이지 & 테스트 컨트롤 */}
      <div className="p-4 space-y-3 bg-[#0c101a]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {unlocked ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-black">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  시청 완료! +{rewardPmp} PMP 적립 & 예측 참여 해금됨
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                <Clock className="w-4 h-4" />
                <span>
                  광고 시청 게이지: {watchedSec}초 / {requiredSeconds}초 ({progressPct}%)
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!unlocked && (
              <>
                {!isTracking && (
                  <button
                    type="button"
                    onClick={() => setIsTracking(true)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>카운트 시작</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleQuickComplete}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <FastForward className="w-3 h-3" />
                  <span>데모 즉시 완료</span>
                </button>
              </>
            )}
            {unlocked && onReset && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>처음부터 다시 체험</span>
              </button>
            )}
          </div>
        </div>

        {/* 프로그레스 바 */}
        <div className="h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-white/[0.06]">
          <div
            style={{ width: `${progressPct}%` }}
            className={`h-full transition-all duration-500 ${
              unlocked
                ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                : "bg-gradient-to-r from-amber-500 to-orange-400"
            }`}
          />
        </div>

        {/* 대표님 테스트용: 아무 유튜브 광고 URL 붙여넣기 */}
        <form
          onSubmit={handleApplyVideo}
          className="pt-1 flex items-center gap-2 text-xs"
        >
          <Youtube className="w-4 h-4 text-rose-400 shrink-0" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="테스트할 YouTube 광고 URL 또는 영상 ID를 붙여넣고 변경해 보세요..."
            className="flex-1 bg-slate-950 border border-white/[0.08] rounded-xl px-3 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold shrink-0"
          >
            영상 변경
          </button>
        </form>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>
            시청 완료 시 <strong className="text-slate-300">오직 PMP</strong>만 지급되며, 아래 예측 적중 시 스폰서 후원 풀에서 <strong className="text-emerald-300">PMC(공익 물품 배분 티켓)</strong>가 발행됩니다.
          </span>
        </div>
      </div>
    </div>
  );
}
