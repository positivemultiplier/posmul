"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  ScanLine,
  Sparkles,
  Wrench,
} from "lucide-react";
import { StatusPill, SurfaceCard } from "@/components/ui/primitives";

export interface AgentToolEvent {
  id: string;
  toolName:
    | "scan_and_grade_page"
    | "get_weak_options"
    | "record_verbal_ox_result"
    | "get_today_review_queue";
  summary: string;
  status: "done" | "running";
  timestamp: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

interface LiveCoachPanelProps {
  onTriggerQuickCapture: () => void;
  isScanning: boolean;
  cameraActive: boolean;
  onToggleCamera: () => void;
  toolEvents: AgentToolEvent[];
  weakOptionCount: number;
  disguisedCount: number;
  entryMode?: "live" | "quick";
}

const WAVE_BARS = [14, 24, 34, 20, 30, 18, 28, 16];
const VOICE_CAPTURE_TRIGGERS = ["채점", "스캔", "찍어", "판독", "검사"];

export function LiveCoachPanel({
  onTriggerQuickCapture,
  isScanning,
  cameraActive,
  onToggleCamera,
  toolEvents,
  weakOptionCount,
  disguisedCount,
  entryMode = "live",
}: LiveCoachPanelProps) {
  const [micActive, setMicActive] = useState(false);
  const [transcript, setTranscript] = useState<string>("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const triggerRef = useRef(onTriggerQuickCapture);
  triggerRef.current = onTriggerQuickCapture;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // 무시
      }
      recognitionRef.current = null;
    };
  }, []);

  const stopMic = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // 무시
    }
    recognitionRef.current = null;
    setMicActive(false);
  };

  const toggleMic = () => {
    if (micActive) {
      stopMic();
      return;
    }

    setVoiceNotice(null);
    if (typeof window === "undefined") return;

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const RecognitionCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setVoiceNotice(
        "현재 브라우저는 Web Speech 음성 인식을 지원하지 않습니다. 아래 [정밀 채점] 버튼을 바로 사용해 주세요."
      );
      return;
    }

    try {
      const rec = new RecognitionCtor();
      rec.lang = "ko-KR";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        if (lastIdx < 0) return;
        const latest = event.results[lastIdx];
        const spoken = latest[0]?.transcript?.trim() ?? "";
        if (!spoken) return;
        setTranscript(spoken);

        if (
          latest.isFinal &&
          VOICE_CAPTURE_TRIGGERS.some((kw) => spoken.includes(kw))
        ) {
          setVoiceNotice(`음성 명령 "${spoken}" 감지 → 정밀 채점을 실행합니다.`);
          triggerRef.current();
        }
      };

      rec.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceNotice("마이크 권한이 거부되었습니다. 브라우저 설정에서 마이크를 허용해 주세요.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setVoiceNotice(`음성 인식 오류(${event.error}). 정밀 채점 버튼으로 계속할 수 있습니다.`);
        }
        setMicActive(false);
        recognitionRef.current = null;
      };

      rec.onend = () => {
        setMicActive(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setMicActive(true);
    } catch {
      setVoiceNotice("음성 인식을 시작할 수 없습니다. 정밀 채점 버튼을 사용해 주세요.");
      setMicActive(false);
      recognitionRef.current = null;
    }
  };

  return (
    <SurfaceCard className="p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[15px] font-semibold tracking-tight text-[var(--hp-text)]">
              AI 라이브 회독 코치
            </h2>
            <StatusPill tone={cameraActive || micActive ? "brand" : "neutral"}>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  cameraActive || micActive
                    ? "bg-[var(--hp-brand)] animate-pulse"
                    : "bg-[var(--hp-text-3)]"
                }`}
              />
              <span>
                {micActive
                  ? "음성 인식 중"
                  : cameraActive
                    ? "카메라 연결됨"
                    : entryMode === "quick"
                      ? "빠른 스캔 모드"
                      : "준비됨"}
              </span>
            </StatusPill>
          </div>
          <p className="text-[12.5px] text-[var(--hp-text-2)] mt-1 leading-relaxed">
            {entryMode === "quick"
              ? "종이책 1장을 바로 촬영하거나 마킹 시험지를 스캔해 위장 정답과 ★/X 약점을 즉시 분류합니다."
              : "마이크를 켜고 \"채점해 줘\"라고 말하거나 정밀 채점을 눌러 69단원 회독표와 약점 O/X에 반영하세요."}
          </p>
        </div>
      </div>

      {/* 미니멀 음성 파형 인디케이터 */}
      <div className="rounded-xl bg-[var(--hp-surface-2)] border border-[var(--hp-border)] p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex items-center gap-[3px] h-9 px-2 shrink-0"
            aria-hidden="true"
          >
            {WAVE_BARS.map((height, idx) => (
              <span
                key={idx}
                className={`w-[3px] rounded-full transition-all duration-300 ${
                  micActive || isScanning
                    ? "bg-[var(--hp-brand)] animate-pulse"
                    : "bg-[var(--hp-text-3)]/45"
                }`}
                style={{
                  height: micActive || isScanning ? `${height}px` : "8px",
                  animationDelay: `${idx * 90}ms`,
                }}
              />
            ))}
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold text-[var(--hp-text)] truncate">
              {isScanning
                ? "고해상도 마킹 판독 중..."
                : micActive
                  ? transcript
                    ? `인식됨: "${transcript}"`
                    : "마이크 켜짐 · \"이 페이지 채점해 줘\"라고 말해 보세요"
                  : "Web Speech 음성 명령 + 고해상도 Vision 채점"}
            </div>
            <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5 hp-tabular">
              약점 선지 {weakOptionCount}건 · 위장 정답 {disguisedCount}건 · Gemini Live 실시간 대화 Phase 2 예정
            </div>
          </div>
        </div>
      </div>

      {voiceNotice && (
        <div className="rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-border)] px-3 py-2 text-[11.5px] text-[var(--hp-warn)] flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{voiceNotice}</span>
        </div>
      )}

      {/* 하단 제어 버튼 3종 */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onTriggerQuickCapture}
          disabled={isScanning}
          className="h-11 px-2 rounded-xl hp-cta-brand text-[12px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
        >
          {isScanning ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ScanLine className="w-4 h-4 stroke-[1.9]" />
          )}
          <span>정밀 채점</span>
        </button>

        <button
          type="button"
          onClick={toggleMic}
          className={`h-11 px-2 rounded-xl border text-[12px] font-semibold flex items-center justify-center gap-1.5 transition ${
            micActive
              ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)] text-[var(--hp-brand)]"
              : "bg-[var(--hp-surface)] border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          }`}
        >
          {micActive ? (
            <Mic className="w-4 h-4 stroke-[1.8]" />
          ) : (
            <MicOff className="w-4 h-4 stroke-[1.8]" />
          )}
          <span>{micActive ? "음성 중지" : "음성 명령"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          className="h-11 px-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] hover:bg-[var(--hp-surface-2)] text-[var(--hp-text)] text-[12px] font-semibold flex items-center justify-center gap-1.5 transition"
        >
          <Camera className="w-4 h-4 stroke-[1.8]" />
          <span>{cameraActive ? "카메라 끄기" : "카메라 켜기"}</span>
        </button>
      </div>

      {/* 실시간 Agent Tool 실행 칩 */}
      <div className="space-y-2 pt-2 border-t border-[var(--hp-border)]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--hp-text-3)]">
          <Wrench className="w-3.5 h-3.5 stroke-[1.75]" />
          <span>Agent Tool 실행 로그</span>
        </div>

        {toolEvents.length === 0 ? (
          <div className="px-3 py-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11.5px] text-[var(--hp-text-3)] flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 stroke-[1.75] shrink-0" />
            <span>
              정밀 채점을 실행하면 <code className="font-mono text-[11px]">scan_and_grade_page</code>{" "}
              호출과 DB 반영 내역이 이곳에 표시됩니다.
            </span>
          </div>
        ) : (
          <div className="space-y-1.5">
            {toolEvents.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="px-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {ev.status === "done" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hp-success)] shrink-0" />
                  ) : (
                    <Loader2 className="w-3.5 h-3.5 text-[var(--hp-brand)] animate-spin shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[var(--hp-brand)] truncate">
                      {ev.toolName}
                    </div>
                    <div className="text-[11.5px] text-[var(--hp-text-2)] truncate">
                      {ev.summary}
                    </div>
                  </div>
                </div>
                <span className="text-[10.5px] hp-tabular text-[var(--hp-text-3)] shrink-0">
                  {ev.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}
