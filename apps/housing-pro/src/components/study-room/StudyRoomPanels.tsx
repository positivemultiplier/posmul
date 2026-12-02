"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  ExternalLink,
  Pause,
  Play,
  Send,
  Sparkles,
  Square,
  Target,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { StudyRoomDewNote } from "@/domain/garden/types";
import { AMBIENT_TRACKS, type AmbientSoundTrack } from "@/lib/study-ambient-audio";
import { getHealingRoomUrl } from "@/lib/posmul-urls";

export interface StudyFocusPlanOption {
  id: string;
  kind: "todo" | "cell";
  title: string;
  badge: string;
  color: string;
  completed: boolean;
  todoId?: string;
  cellIndex?: number;
  subjectId?: string;
  subjectTitle?: string;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface StudyTimerControlCardProps {
  planOptions: StudyFocusPlanOption[];
  selectedPlanId: string | null;
  fallbackTitle: string;
  elapsedSec: number;
  focusModeMin: 0 | 25 | 50;
  focusProgressPct: number;
  isRunning: boolean;
  isResting: boolean;
  isDeepFocus: boolean;
  bgmTrack: AmbientSoundTrack;
  onSelectPlan: (planId: string | null) => void;
  onTogglePlanDone: (option: StudyFocusPlanOption) => void;
  onSelectMode: (m: 0 | 25 | 50) => void;
  onStart: () => void;
  onToggleRest: () => void;
  onFinish: () => void;
  onSelectBgm: (track: AmbientSoundTrack) => void;
}

export function StudyTimerControlCard({
  planOptions,
  selectedPlanId,
  fallbackTitle,
  elapsedSec,
  focusModeMin,
  focusProgressPct,
  isRunning,
  isResting,
  isDeepFocus,
  bgmTrack,
  onSelectPlan,
  onTogglePlanDone,
  onSelectMode,
  onStart,
  onToggleRest,
  onFinish,
  onSelectBgm,
}: StudyTimerControlCardProps) {
  const [planPickerOpen, setPlanPickerOpen] = useState(false);
  const [showRemaining, setShowRemaining] = useState(false);

  const selectedPlan = planOptions.find((p) => p.id === selectedPlanId) ?? null;
  const targetTotalSec = focusModeMin > 0 ? focusModeMin * 60 : 3600;
  const displayClockSec =
    showRemaining && focusModeMin > 0 ? Math.max(0, targetTotalSec - elapsedSec) : elapsedSec;

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - focusProgressPct / 100);

  return (
    <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 space-y-3.5">
      {/* 1. 오늘 공부 계획 포커스 헤더 + 원탭 계획 피커 */}
      <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] overflow-hidden">
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPlanPickerOpen((o) => !o)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left"
          >
            <Target className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] text-[var(--hp-text-3)]">
                {selectedPlan ? `선택된 공부 계획 · ${selectedPlan.badge}` : "자유 집중 목표"}
              </p>
              <p className="text-xs font-bold text-[var(--hp-text)] truncate mt-0.5">
                {selectedPlan ? selectedPlan.title : fallbackTitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPlanPickerOpen((o) => !o)}
            className="px-2 py-1 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[10.5px] font-medium text-[var(--hp-text-2)] flex items-center gap-0.5 shrink-0"
          >
            <span>계획 선택</span>
            {planPickerOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {planPickerOpen && (
          <div className="border-t border-[var(--hp-border)] px-2.5 py-2 space-y-1.5 max-h-44 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onSelectPlan(null);
                setPlanPickerOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between border transition ${
                selectedPlanId === null
                  ? "bg-emerald-500/15 border-emerald-400/45 text-emerald-200 font-semibold"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              <span>자유 집중 ({fallbackTitle})</span>
              {selectedPlanId === null && <Check className="w-3 h-3" />}
            </button>

            {planOptions.map((opt) => {
              const active = opt.id === selectedPlanId;
              return (
                <div
                  key={opt.id}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition ${
                    active
                      ? "bg-emerald-500/15 border-emerald-400/45"
                      : "bg-[var(--hp-surface)] border-[var(--hp-border)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onTogglePlanDone(opt)}
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      opt.completed
                        ? "bg-emerald-500 border-emerald-400 text-slate-950"
                        : "border-[var(--hp-border-strong)]"
                    }`}
                    title="완료 체크 및 사과 수확"
                  >
                    {opt.completed && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPlan(opt.id);
                      setPlanPickerOpen(false);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={`text-[11px] font-medium truncate ${
                        opt.completed ? "line-through text-[var(--hp-text-3)]" : "text-[var(--hp-text)]"
                      }`}
                    >
                      {opt.title}
                    </p>
                    <p className="text-[9.5px] text-[var(--hp-text-3)]">{opt.badge}</p>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. 중앙 원형 포커스 다이얼 + 25/50/자유 모드 */}
      <div className="flex flex-col items-center gap-3 pt-1">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)]">
          {([25, 50, 0] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={isRunning}
              onClick={() => onSelectMode(m)}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition ${
                focusModeMin === m
                  ? "bg-amber-400 text-slate-950 shadow-sm"
                  : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
              }`}
            >
              {m === 0 ? "자유 집중" : `${m}분 뽀모도로`}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => focusModeMin > 0 && setShowRemaining((v) => !v)}
          className="relative w-[156px] h-[156px] flex items-center justify-center group"
          title={focusModeMin > 0 ? "탭하여 경과/남은 시간 전환" : undefined}
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 156 156">
            <circle
              cx={78}
              cy={78}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={6}
            />
            <circle
              cx={78}
              cy={78}
              r={radius}
              fill="none"
              stroke={isDeepFocus ? "#34D399" : "#FBBF24"}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <div className="text-center">
            <span className="text-[10px] font-medium text-[var(--hp-text-3)] block">
              {showRemaining && focusModeMin > 0
                ? "남은 집중 시간"
                : isDeepFocus
                  ? "Deep Focus"
                  : isResting
                    ? "잠시 휴식 중"
                    : "준비 완료"}
            </span>
            <span className="text-[28px] font-light tracking-tight hp-tabular block mt-0.5">
              {formatClock(displayClockSec)}
            </span>
            <span className="text-[10px] text-[var(--hp-warn)] font-semibold hp-tabular">
              {focusProgressPct}%
            </span>
          </div>
        </button>

        {/* 시작 / 휴식 / 종료 액션 */}
        <div className="w-full grid grid-cols-3 gap-2">
          {!isRunning ? (
            <button
              type="button"
              onClick={onStart}
              className="col-span-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow transition"
            >
              <Play className="w-4 h-4 fill-current" />
              집중 시작 (스터디룸 착석)
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleRest}
                className="col-span-2 py-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {isResting ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                    다시 집중하기
                  </>
                ) : (
                  <>
                    <Coffee className="w-3.5 h-3.5 text-amber-400" />
                    잠시 휴식
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onFinish}
                className="py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-300 text-xs font-bold flex items-center justify-center gap-1"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                종료
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3. 슬림 1줄 사운드 & 힐링룸 BGM 독 */}
      <div className="pt-2.5 border-t border-[var(--hp-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => onSelectBgm("none")}
            className={`px-2 py-1 rounded-lg text-[10.5px] border shrink-0 flex items-center gap-1 ${
              bgmTrack === "none"
                ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            {bgmTrack === "none" ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            <span>무음</span>
          </button>
          {AMBIENT_TRACKS.map((tr) => (
            <button
              key={tr.id}
              type="button"
              onClick={() => onSelectBgm(tr.id)}
              className={`px-2 py-1 rounded-lg text-[10.5px] border shrink-0 ${
                bgmTrack === tr.id
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/45 font-semibold"
                  : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              {tr.label.replace("독서실 ", "").replace("창밖 ", "").replace(" 타닥임", "").replace(" 패드", "")}
            </button>
          ))}
        </div>
        <a
          href={getHealingRoomUrl()}
          target="_blank"
          rel="noreferrer"
          className="text-[10.5px] text-[var(--hp-warn)] font-semibold flex items-center gap-0.5 shrink-0 hover:underline"
          title="내 힐링룸 AI 음악 열기"
        >
          <span>BGM</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </section>
  );
}

interface DewGuestbookPanelProps {
  notes: StudyRoomDewNote[];
  inputValue: string;
  onChangeInput: (val: string) => void;
  onSubmit: () => void;
}

export function DewGuestbookPanel({
  notes,
  inputValue,
  onChangeInput,
  onSubmit,
}: DewGuestbookPanelProps) {
  return (
    <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold">이슬 방명록 (아침 해가 뜨면 초기화)</h2>
        <span className="text-[10.5px] text-[var(--hp-text-2)]">채팅 없는 한 줄 응원</span>
      </div>
      <div className="flex gap-1.5">
        <input
          type="text"
          maxLength={80}
          value={inputValue}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="함께 버티는 이웃에게 따뜻한 한 줄..."
          className="flex-1 px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
        />
        <button
          type="button"
          onClick={onSubmit}
          className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          남기기
        </button>
      </div>
      <div className="space-y-1.5 max-h-32 overflow-y-auto">
        {notes.length === 0 ? (
          <p className="text-[11px] text-[var(--hp-text-3)]">
            오늘의 첫 번째 이슬 응원 문구를 남겨보세요.
          </p>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] flex items-center justify-between gap-2"
            >
              <span className="truncate">{note.message}</span>
              <span className="text-[10px] text-[var(--hp-text-3)] shrink-0">
                {note.authorNickname}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

interface PostFocusReflectionModalProps {
  open: boolean;
  focusedMinutes: number;
  question: string;
  answer: string;
  tags: string;
  hasTargetCell: boolean;
  onChangeAnswer: (val: string) => void;
  onChangeTags: (val: string) => void;
  onSave: (alsoHarvestCell: boolean) => void;
  onClose: () => void;
}

export function PostFocusReflectionModal({
  open,
  focusedMinutes,
  question,
  answer,
  tags,
  hasTargetCell,
  onChangeAnswer,
  onChangeTags,
  onSave,
  onClose,
}: PostFocusReflectionModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-[420px] rounded-2xl bg-[var(--hp-surface)] border border-amber-400/40 p-4 space-y-3 shadow-2xl">
        <div className="flex items-center gap-3">
          <img
            src="/art/gardener-mascot.jpg"
            alt="정원사 AI"
            className="w-12 h-12 rounded-full object-cover object-[62%_28%] border-2 border-amber-300/70 shadow shrink-0"
          />
          <div>
            <div className="flex items-center gap-1 text-[var(--hp-warn)] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>정원사 AI · 고급 거름 질문</span>
            </div>
            <p className="text-[11px] text-[var(--hp-text-2)] mt-0.5">
              {focusedMinutes}분 집중 완료! 짧은 사유 한 줄을 남겨주세요
            </p>
          </div>
        </div>
        <p className="text-xs text-[var(--hp-text)] leading-relaxed bg-[var(--hp-bg)] p-3 rounded-xl border border-[var(--hp-border)]">
          &ldquo;{question}&rdquo;
        </p>
        <textarea
          rows={3}
          value={answer}
          onChange={(e) => onChangeAnswer(e.target.value)}
          placeholder="짧은 한 문장만 적어도 고급 거름(+30 양분 · 황금 열매 · +15 PMP)이 됩니다."
          className="w-full px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
        />
        <input
          type="text"
          value={tags}
          onChange={(e) => onChangeTags(e.target.value)}
          placeholder="태그 (쉼표로 구분)"
          className="w-full px-3 py-1.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px]"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onSave(hasTargetCell)}
            className="py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
          >
            {hasTargetCell ? "거름 저장 + 계획 수확" : "고급 거름 저장"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs text-[var(--hp-text-2)] flex items-center justify-center gap-1"
          >
            <Pause className="w-3 h-3" />
            다음에 적기
          </button>
        </div>
      </div>
    </div>
  );
}
