"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileJson,
  Play,
  Sparkles,
  Sun,
  Sunrise,
  Wand2,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { CozyAtmosphereLayer } from "@/components/garden/CozyAtmosphereLayer";
import { useProGarden } from "@/lib/pro-garden-store";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { computeForgettingCurveReminders } from "@/lib/forgetting-curve";
import { getStudySecondsForDate } from "@/lib/study-metrics";
import {
  buildGardenerPrompt,
  parseByoLlmResponse,
  type ByoLlmMessage,
  type GardenerPromptPreset,
  type RealStudyContextSnapshot,
} from "@/domain/ai-gardener/protocol";

const PROMPT_TABS: Array<{
  id: GardenerPromptPreset;
  label: string;
  desc: string;
  icon: typeof Sunrise;
}> = [
  {
    id: "MORNING_FIELD",
    label: "아침 · 밭 갈기",
    desc: "이월·망각 잡초를 진단해 오늘 3×3 밭 구성",
    icon: Sunrise,
  },
  {
    id: "POST_TIMER_FERTILIZER",
    label: "타이머 후 · 거름 주기",
    desc: "소크라테스 회고 문답을 황금 열매로 저장",
    icon: Sparkles,
  },
  {
    id: "WEEKEND_HARVEST",
    label: "주말 · 수확 결산",
    desc: "주간 몰입과 사유 키워드를 따뜻한 편지로 정리",
    icon: Sun,
  },
  {
    id: "IMPORT_TOC",
    label: "목차 → 씨앗 변환",
    desc: "책·강의 목차를 3×3 정원 단원 트리로 생성",
    icon: FileJson,
  },
];

const EXTERNAL_LLMS = [
  { label: "ChatGPT", url: "https://chatgpt.com" },
  { label: "Gemini", url: "https://gemini.google.com" },
  { label: "Claude", url: "https://claude.ai" },
];

function summarizeParsedMessage(msg: ByoLlmMessage): string[] {
  if (msg.action === "IMPORT_TOC_SCHEDULE") {
    return [
      `새 씨앗 "${msg.payload.projectTitle}" 생성`,
      `단원 ${msg.payload.units.length}개 등록 · 상위 ${msg.payload.plantTopUnitsCount}칸 밭에 배치`,
    ];
  }
  if (msg.action === "REBALANCE_DAILY_FIELD") {
    return [
      `오늘 3×3 밭 ${msg.payload.recommendedUnitIds.length}칸 재배치`,
      ...(msg.payload.selfPredictedCount
        ? [`아침 자기 예측 목표 ${msg.payload.selfPredictedCount}칸 설정`]
        : []),
    ];
  }
  if (msg.action === "SAVE_FRUIT_REFLECTION") {
    return [
      `${msg.payload.grade === "GOLDEN" ? "황금" : "일반"} 열매 "${msg.payload.unitTitle}" 아카이브 저장`,
      `태그 ${msg.payload.tags.length}개 · 고급 거름 +30 양분`,
    ];
  }
  const p = msg.payload;
  return [
    `완료 수확 ${p.completedUnitIds.length}칸${p.exceededGoal ? " (초과달성 황금 오라)" : ""}`,
    ...(p.carryoverUnitIds.length > 0 ? [`내일 이월 ${p.carryoverUnitIds.length}칸`] : []),
    ...(p.masteryUpdates.length > 0 ? [`O/★/X 마킹 ${p.masteryUpdates.length}건`] : []),
    ...(p.reflection ? ["소크라테스 회고 → 열매 아카이브 자동 저장"] : []),
  ];
}

export default function AiGardenerPage() {
  const { todayISO, projects, units, dailyField, memories, applyByoLlmMessage } = useProGarden();
  const { subjects, todos, studySessions, roundsByTopic, matrixLogs } = useStudyCurriculum();

  const [preset, setPreset] = useState<GardenerPromptPreset>("MORNING_FIELD");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedRetry, setCopiedRetry] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState("");
  const [applyResult, setApplyResult] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const studyContext = useMemo<RealStudyContextSnapshot>(() => {
    const todayFocusMinutes = Math.round(getStudySecondsForDate(studySessions, todayISO) / 60);
    const totalReviewRounds = Object.values(roundsByTopic).reduce(
      (sum, list) =>
        sum + list.filter((r) => r.status === "done" || r.status === "review").length,
      0
    );
    const todayTodos = todos
      .filter((t) => t.dueDate === todayISO)
      .map((t) => ({ title: t.title, completed: t.completed, subjectTitle: t.subjectTitle }));
    const forgetting = computeForgettingCurveReminders({
      todayISO,
      subjects,
      roundsByTopic,
      matrixLogs,
      maxItems: 5,
    });
    return {
      todayFocusMinutes,
      totalReviewRounds,
      todayTodos,
      forgettingAlerts: forgetting.urgentItems.map((item) => ({
        title: `${item.subject.shortTitle} · ${item.topic.title}`,
        urgencyLabel: item.urgencyLabel,
        retentionPct: item.retentionPct,
      })),
    };
  }, [matrixLogs, roundsByTopic, studySessions, subjects, todayISO, todos]);

  const generatedPrompt = useMemo(
    () =>
      buildGardenerPrompt({
        preset,
        todayISO,
        projects,
        units,
        dailyField,
        recentMemories: memories,
        studyContext,
      }),
    [preset, todayISO, projects, units, dailyField, memories, studyContext]
  );

  const parsedResult = useMemo(() => {
    if (!rawJsonInput.trim()) return null;
    return parseByoLlmResponse(rawJsonInput);
  }, [rawJsonInput]);

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(generatedPrompt);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleCopyRetryPrompt = async (retryText: string) => {
    await navigator.clipboard.writeText(retryText);
    setCopiedRetry(true);
    window.setTimeout(() => setCopiedRetry(false), 1800);
  };

  const handleFillSampleDemo = () => {
    const firstPlanted = dailyField.cells.find((c) => c.status === "PLANTED" && c.studyUnitId);
    const targetUid = firstPlanted?.studyUnitId || units[0]?.id || "unit_sample_1";
    const sample = {
      protocolVersion: "1.0",
      action: "SYNC_DAILY_PROGRESS",
      payload: {
        completedUnitIds: [targetUid],
        carryoverUnitIds: [],
        exceededGoal: true,
        masteryUpdates: [{ unitId: targetUid, mark: "STAR" }],
        reflection: {
          aiQuestion: "오늘 본 개념 중 가장 핵심이 되는 한 문장은?",
          userAnswer:
            "장기수선충당금 적립 요율과 사용 절차를 구분해 두면 기출 함정을 3초 만에 피할 수 있다.",
          tags: ["핵심정리", "회독1회차", "BYO-LLM"],
        },
        gardenerMessage:
          "오늘 핵심 단원을 끝내 황금 사과가 열렸어! 사유 기록도 열매 아카이브에 고이 담아둘게.",
      },
    };
    setRawJsonInput(`\`\`\`json\n${JSON.stringify(sample, null, 2)}\n\`\`\``);
  };

  const handleApplyJson = async () => {
    if (!parsedResult || !parsedResult.ok || isApplying) return;
    setIsApplying(true);
    try {
      const msg = await applyByoLlmMessage(parsedResult.data);
      setApplyResult(msg);
      setRawJsonInput("");
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <MobileAppShell>
      <div className="px-3.5 pt-3 pb-6 space-y-4">
        {/* 지브리 · 수채화 AI 정원사 마스코트 히어로 배너 */}
        <section className="relative overflow-hidden rounded-2xl border border-amber-300/35 shadow-xl bg-[#1A241D]">
          <div className="relative h-[168px] w-full overflow-hidden">
            <img
              src="/art/gardener-mascot.jpg"
              alt="pro.posmul.com 정원사 AI 마스코트"
              className="w-full h-full object-cover object-[50%_26%] select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/20" />
            <CozyAtmosphereLayer mode="morning" />
            <div className="absolute bottom-3 left-3.5 right-3.5 space-y-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-300/25 border border-amber-200/45 text-[10px] font-bold text-amber-200 backdrop-blur-md">
                <Sparkles className="w-3 h-3" />
                BYO-LLM · 구독료 0원 정원사 브릿지
              </span>
              <h1 className="text-[16px] font-bold text-white tracking-tight">
                AI 정원사와 오늘의 사과나무 가꾸기
              </h1>
              <p className="text-[11px] text-amber-100/85">
                오늘 순공 {studyContext.todayFocusMinutes}분 · 누적{" "}
                {studyContext.totalReviewRounds}회독 · 망각 경보{" "}
                {studyContext.forgettingAlerts.length}건 자동 연결됨
              </p>
            </div>
          </div>
        </section>

        {/* Step 1: 프롬프트 선택 & 원클릭 복사 + 외부 LLM 바로 열기 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
          <h2 className="text-xs font-bold">1단계 · 상황별 정원사 프롬프트 복사</h2>
          <div className="grid grid-cols-2 gap-1.5">
            {PROMPT_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = preset === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreset(tab.id)}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? "bg-amber-400/15 border-amber-400/50"
                      : "bg-[var(--hp-bg)] border-[var(--hp-border)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={`w-3.5 h-3.5 ${active ? "text-amber-300" : "text-[var(--hp-text-2)]"}`}
                    />
                    <span className="text-xs font-semibold">{tab.label}</span>
                  </div>
                  <p className="text-[10.5px] text-[var(--hp-text-2)] mt-1 line-clamp-2">
                    {tab.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <pre className="p-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] whitespace-pre-wrap max-h-40 overflow-y-auto font-mono">
            {generatedPrompt}
          </pre>

          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-amber-300 transition"
          >
            {copiedPrompt ? (
              <>
                <Check className="w-4 h-4" />
                복사 완료! 아래에서 내 LLM을 바로 여세요
              </>
            ) : (
              <>
                <ClipboardCopy className="w-4 h-4" />
                표준 정원사 프롬프트 원클릭 복사
              </>
            )}
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            {EXTERNAL_LLMS.map((llm) => (
              <a
                key={llm.label}
                href={llm.url}
                target="_blank"
                rel="noreferrer"
                className="py-1.5 px-2 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-amber-400/45 text-[11px] font-medium text-[var(--hp-text-2)] hover:text-[var(--hp-text)] flex items-center justify-center gap-1 transition"
              >
                <span>{llm.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        </section>

        {/* Step 2: LLM JSON 붙여넣기 & 시각적 변경 미리보기 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold">2단계 · LLM 응답 붙여넣기 & 반영</h2>
            <button
              type="button"
              onClick={handleFillSampleDemo}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10.5px] font-semibold flex items-center gap-1 hover:bg-emerald-500/25 transition"
            >
              <Play className="w-3 h-3 fill-current" />
              1초 샘플 체험
            </button>
          </div>

          <textarea
            rows={6}
            value={rawJsonInput}
            onChange={(e) => setRawJsonInput(e.target.value)}
            placeholder={
              '개인 LLM이 출력한 ```json { "protocolVersion": "1.0", "action": "...", "payload": { ... } } ``` 블록을 그대로 붙여넣으세요.'
            }
            className="w-full px-3 py-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-mono"
          />

          {parsedResult && !parsedResult.ok && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">JSON 규격 검증에 실패했습니다</p>
                  <p className="text-[11px] mt-0.5">{parsedResult.errorSummary}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyRetryPrompt(parsedResult.retryPrompt)}
                className="w-full py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                {copiedRetry ? "재요청 프롬프트 복사됨!" : "LLM 자동 교정 프롬프트 복사"}
              </button>
            </div>
          )}

          {parsedResult && parsedResult.ok && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>반영 미리보기 ({parsedResult.data.action})</span>
              </div>
              <ul className="space-y-1 text-[11px] text-[var(--hp-text)]">
                {summarizeParsedMessage(parsedResult.data).map((line, idx) => (
                  <li key={idx} className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              {parsedResult.data.payload.gardenerMessage && (
                <p className="text-[11px] italic text-amber-200 bg-black/25 rounded-lg px-2.5 py-2 border border-amber-300/20">
                  &ldquo;{parsedResult.data.payload.gardenerMessage}&rdquo;
                </p>
              )}
              <button
                type="button"
                disabled={isApplying}
                onClick={() => void handleApplyJson()}
                className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-400 transition"
              >
                <Wand2 className="w-4 h-4" />
                {isApplying ? "정원에 반영 중..." : "정원 · 플래너 · 열매 아카이브에 일괄 반영"}
              </button>
            </div>
          )}

          {applyResult && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              {applyResult}
            </div>
          )}
        </section>
      </div>
    </MobileAppShell>
  );
}
