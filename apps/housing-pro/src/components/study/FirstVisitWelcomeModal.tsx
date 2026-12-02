"use client";

import {
  BookOpen,
  Camera,
  Clock,
  Play,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";

export const WELCOME_SEEN_STORAGE_KEY = "housing_pro_welcome_seen_v1";

interface FirstVisitWelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onStartWithTocScan: () => void;
  onStartWithPresetDemo: () => void;
  onStartTimerNow: () => void;
}

/**
 * 첫 접속자를 위한 10초 원스크린 온보딩 웰컴 시트
 * - 이 앱이 무엇인지 3초 만에 이해시키고, 지금 바로 눌러야 할 3가지 명확한 시작점을 제공
 */
export function FirstVisitWelcomeModal({
  open,
  onClose,
  onStartWithTocScan,
  onStartWithPresetDemo,
  onStartTimerNow,
}: FirstVisitWelcomeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] rounded-2xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-5 space-y-4 shadow-2xl text-[var(--hp-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 배지 + 닫기 */}
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-[var(--hp-info)] text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              <span>Power J 스터디 · 회독 · 기출 올인원</span>
            </span>
            <h2 className="text-lg font-bold tracking-tight leading-snug">
              목차 찍고, 10분 계획하고,
              <br />
              바로 스톱워치로 회독하세요
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)] shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3초 기능 요약 3칩 */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-1">
            <Camera className="w-4 h-4 text-[var(--hp-warn)] mx-auto" />
            <div className="text-[11px] font-semibold">목차 자동구성</div>
          </div>
          <div className="p-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-1">
            <Target className="w-4 h-4 text-[var(--hp-info)] mx-auto" />
            <div className="text-[11px] font-semibold">10분 일치율</div>
          </div>
          <div className="p-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-1">
            <Users className="w-4 h-4 text-[var(--hp-success)] mx-auto" />
            <div className="text-[11px] font-semibold">실시간 랭킹</div>
          </div>
        </div>

        {/* 지금 바로 시작하는 3가지 명확한 선택지 */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--hp-text-2)]">
            어떻게 시작해 볼까요? (언제든 수정 가능)
          </p>

          <button
            type="button"
            onClick={onStartWithTocScan}
            className="w-full p-3.5 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-left flex items-center gap-3 shadow-sm hover:opacity-92 transition"
          >
            <div className="w-9 h-9 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
              <Camera className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold">1. 내 교재 목차 사진 찍고 시작하기</div>
              <div className="text-[11px] opacity-80 mt-0.5">
                사진만 올리면 단원 깊이(Depth) 자동 구성 · 모든 수험서 OK
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onStartWithPresetDemo}
            className="w-full p-3.5 rounded-xl bg-[var(--hp-surface)] border border-emerald-500/40 hover:border-emerald-500/70 text-left flex items-center gap-3 transition"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-4.5 h-4.5 text-[var(--hp-success)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--hp-text)]">
                2. 오늘 계획 자동 세팅하고 바로 체험하기
              </div>
              <div className="text-[11px] text-[var(--hp-text-2)] mt-0.5">
                오늘 할 일 2개 + 10분 시간표를 자동으로 채워 바로 써보기
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onStartTimerNow}
            className="w-full p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-left flex items-center gap-3 transition"
          >
            <div className="w-9 h-9 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 text-[var(--hp-info)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--hp-text)]">
                3. 복잡한 설정 없이 지금 바로 타이머 켜기
              </div>
              <div className="text-[11px] text-[var(--hp-text-2)] mt-0.5">
                스톱워치 시작하면 10분 타임라인에 자동 기록됩니다
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 text-xs text-[var(--hp-text-3)] hover:text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
        >
          <Clock className="w-3 h-3" />
          <span>건너뛰고 화면 먼저 둘러보기</span>
        </button>
      </div>
    </div>
  );
}
