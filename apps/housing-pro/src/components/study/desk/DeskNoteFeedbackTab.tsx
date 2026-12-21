"use client";

import { useState } from "react";
import { Flag, Mic, MicOff, Save } from "lucide-react";

interface DeskNoteFeedbackTabProps {
  stickyNote: string;
  onChangeStickyNote: (val: string) => void;
  onSaveStickyNote: () => void;
  savingTrace: boolean;
  onSubmitFeedback: (
    category: "LAW_AMENDED" | "TYPO_OR_ANSWER" | "UX_IDEA" | "OTHER",
    note: string
  ) => Promise<string>;
}

/**
 * 문항 고정 포스트잇 메모(+ 음성 1초 STT) & 대표님 테스트베드 1초 현장 오류/개정법령 제보 탭
 */
export function DeskNoteFeedbackTab({
  stickyNote,
  onChangeStickyNote,
  onSaveStickyNote,
  savingTrace,
  onSubmitFeedback,
}: DeskNoteFeedbackTabProps) {
  const [listeningVoice, setListeningVoice] = useState(false);
  const [fbCategory, setFbCategory] = useState<
    "LAW_AMENDED" | "TYPO_OR_ANSWER" | "UX_IDEA" | "OTHER"
  >("LAW_AMENDED");
  const [fbNote, setFbNote] = useState("");
  const [fbStatusMsg, setFbStatusMsg] = useState<string | null>(null);
  const [submittingFb, setSubmittingFb] = useState(false);

  const handleVoiceMemo = () => {
    if (typeof window === "undefined") return;
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setFbStatusMsg(
        "이 브라우저에서는 음성 인식이 제한됩니다. 태블릿 키보드 마이크 버튼을 사용해 주세요."
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "ko-KR";
    rec.interimResults = false;
    setListeningVoice(true);
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
      if (spoken) {
        onChangeStickyNote(stickyNote ? `${stickyNote}\n${spoken}` : spoken);
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    rec.start();
  };

  const handleSendFeedback = async () => {
    if (submittingFb || fbNote.trim().length < 2) return;
    setSubmittingFb(true);
    setFbStatusMsg(null);
    const msg = await onSubmitFeedback(fbCategory, fbNote.trim());
    setFbStatusMsg(msg);
    setFbNote("");
    setSubmittingFb(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--hp-text)]">
            문항 포스트잇 메모 (다음 회독 자동 표시)
          </span>
          <button
            type="button"
            onClick={handleVoiceMemo}
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition ${
              listeningVoice
                ? "bg-[var(--hp-danger-soft)] border-[var(--hp-danger)] text-[var(--hp-danger)]"
                : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            {listeningVoice ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{listeningVoice ? "듣는 중..." : "음성 입력"}</span>
          </button>
        </div>

        <textarea
          value={stickyNote}
          onChange={(e) => onChangeStickyNote(e.target.value)}
          rows={4}
          maxLength={500}
          placeholder="예: 입대의 = 의결 / 임차인대표회의 = 협의! 과태료 500만 vs 1천만 주의"
          className="w-full rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3 text-xs text-[var(--hp-text)] leading-relaxed focus:outline-none focus:border-[var(--hp-brand)]"
        />

        <button
          type="button"
          onClick={onSaveStickyNote}
          disabled={savingTrace}
          className="w-full min-h-[42px] rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{savingTrace ? "저장 중..." : "포스트잇 · 형광펜 흔적 저장"}</span>
        </button>
      </div>

      <div className="pt-3 border-t border-[var(--hp-border)] space-y-2">
        <div className="text-xs font-semibold text-[var(--hp-text)] flex items-center gap-1.5">
          <Flag className="w-3.5 h-3.5 text-[var(--hp-warn)]" />
          <span>1초 현장 오류 · 개정법령 · UX 제보</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "LAW_AMENDED", label: "개정법령 의심" },
              { id: "TYPO_OR_ANSWER", label: "오타·정답 오류" },
              { id: "UX_IDEA", label: "UX 개선 메모" },
              { id: "OTHER", label: "기타 메모" },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFbCategory(cat.id)}
              className={`min-h-[38px] px-2 rounded-lg border text-[11px] font-medium transition ${
                fbCategory === cat.id
                  ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand)] text-[var(--hp-brand)]"
                  : "bg-[var(--hp-bg)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <textarea
          value={fbNote}
          onChange={(e) => setFbNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="현장에서 발견한 개정법령·오타·불편한 점을 1줄로 남겨주세요."
          className="w-full rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5 text-xs text-[var(--hp-text)] focus:outline-none focus:border-[var(--hp-brand)]"
        />

        <button
          type="button"
          onClick={() => void handleSendFeedback()}
          disabled={submittingFb || fbNote.trim().length < 2}
          className="w-full min-h-[40px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] hover:bg-[var(--hp-surface-2)] text-xs font-semibold text-[var(--hp-text)] disabled:opacity-45"
        >
          {submittingFb ? "전송 중..." : "검수 큐로 즉시 제보"}
        </button>

        {fbStatusMsg && (
          <p className="text-[11px] text-[var(--hp-brand)] font-medium">{fbStatusMsg}</p>
        )}
      </div>
    </div>
  );
}
