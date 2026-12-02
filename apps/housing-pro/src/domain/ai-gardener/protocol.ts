/**
 * BYO-LLM Stage 1 연동 프로토콜 (protocolVersion: "1.0")
 * - Zod 스키마 엄격 검증
 * - Markdown 코드블록 내 JSON 자동 추출
 * - 파싱 실패 시 개인 LLM 재요청 프롬프트 자동 생성
 * - 하루 3회 개입(아침 밭 갈기 / 타이머 직후 거름 주기 / 주말 결산) + 목차 변환 표준 프롬프트 빌더
 */

import { z } from "zod";
import type { DailyField, FruitMemory, SeedProject, StudyUnit } from "@/domain/garden/types";

export const BYO_LLM_PROTOCOL_VERSION = "1.0" as const;

const ProjectCategorySchema = z.enum(["EXAM_REVIEW", "READING", "SKILL_WORK", "ROUTINE"]);
const CropSpeciesSchema = z.enum([
  "APPLE",
  "GRAPE_OLIVE",
  "SUNFLOWER_WHEAT",
  "HERB_LAVENDER",
]);
const MasteryMarkSchema = z.enum(["NONE", "O", "STAR", "X"]);

const ImportTocPayloadSchema = z.object({
  projectTitle: z.string().min(1).max(120),
  category: ProjectCategorySchema.default("EXAM_REVIEW"),
  cropSpecies: CropSpeciesSchema.optional(),
  targetRounds: z.number().int().min(1).max(100).default(3),
  units: z
    .array(
      z.object({
        title: z.string().min(1).max(140),
        estimatedMinutes: z.number().int().min(5).max(240).default(30),
        masteryMark: MasteryMarkSchema.default("NONE"),
      })
    )
    .min(1)
    .max(120),
  plantTopUnitsCount: z.number().int().min(0).max(9).default(5),
  gardenerMessage: z.string().max(400).optional(),
});

const SyncDailyProgressPayloadSchema = z.object({
  completedUnitIds: z.array(z.string()).default([]),
  carryoverUnitIds: z.array(z.string()).default([]),
  exceededGoal: z.boolean().default(false),
  masteryUpdates: z
    .array(
      z.object({
        unitId: z.string().min(1),
        mark: MasteryMarkSchema,
      })
    )
    .default([]),
  reflection: z
    .object({
      aiQuestion: z.string().min(1).max(300),
      userAnswer: z.string().min(1).max(1500),
      tags: z.array(z.string().min(1).max(30)).max(8).default([]),
    })
    .optional(),
  gardenerMessage: z.string().max(400).optional(),
});

const SaveFruitReflectionPayloadSchema = z.object({
  unitId: z.string().optional(),
  unitTitle: z.string().min(1).max(140),
  grade: z.enum(["NORMAL", "GOLDEN"]).default("GOLDEN"),
  aiQuestion: z.string().min(1).max(300),
  userAnswer: z.string().min(1).max(2000),
  tags: z.array(z.string().min(1).max(30)).max(8).default([]),
  gardenerMessage: z.string().max(400).optional(),
});

const RebalanceDailyFieldPayloadSchema = z.object({
  recommendedUnitIds: z.array(z.string().min(1)).min(1).max(16),
  selfPredictedCount: z.number().int().min(1).max(16).optional(),
  gardenerMessage: z.string().max(400).optional(),
});

export const ByoLlmMessageSchema = z.discriminatedUnion("action", [
  z.object({
    protocolVersion: z.literal(BYO_LLM_PROTOCOL_VERSION),
    action: z.literal("IMPORT_TOC_SCHEDULE"),
    timestamp: z.string().optional(),
    payload: ImportTocPayloadSchema,
  }),
  z.object({
    protocolVersion: z.literal(BYO_LLM_PROTOCOL_VERSION),
    action: z.literal("SYNC_DAILY_PROGRESS"),
    timestamp: z.string().optional(),
    payload: SyncDailyProgressPayloadSchema,
  }),
  z.object({
    protocolVersion: z.literal(BYO_LLM_PROTOCOL_VERSION),
    action: z.literal("SAVE_FRUIT_REFLECTION"),
    timestamp: z.string().optional(),
    payload: SaveFruitReflectionPayloadSchema,
  }),
  z.object({
    protocolVersion: z.literal(BYO_LLM_PROTOCOL_VERSION),
    action: z.literal("REBALANCE_DAILY_FIELD"),
    timestamp: z.string().optional(),
    payload: RebalanceDailyFieldPayloadSchema,
  }),
]);

export type ByoLlmMessage = z.infer<typeof ByoLlmMessageSchema>;

export interface ByoLlmParseResult {
  ok: true;
  data: ByoLlmMessage;
}

export interface ByoLlmParseError {
  ok: false;
  errorSummary: string;
  retryPrompt: string;
}

/** Markdown 코드블록 또는 텍스트 내에서 JSON 본문을 안전하게 추출 */
function extractJsonBlock(rawInput: string): string {
  const trimmed = rawInput.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseByoLlmResponse(rawInput: string): ByoLlmParseResult | ByoLlmParseError {
  const candidate = extractJsonBlock(rawInput);
  if (!candidate) {
    return {
      ok: false,
      errorSummary: "붙여넣은 내용이 비어 있습니다.",
      retryPrompt:
        '방금 답변을 반드시 protocolVersion: "1.0" 규격의 순수 JSON 블록(```json ... ```)으로만 다시 출력해 줘.',
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(candidate);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "JSON 구문 오류";
    return {
      ok: false,
      errorSummary: `JSON 문법 해석에 실패했습니다: ${detail}`,
      retryPrompt: `방금 준 JSON에 문법 오류(${detail})가 있어. 주석이나 설명 문장 없이 올바른 JSON 객체 하나만 다시 출력해 줘. 반드시 "protocolVersion": "1.0"과 "action", "payload"를 포함해야 해.`,
    };
  }

  const validated = ByoLlmMessageSchema.safeParse(parsedJson);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join(" / ");
    return {
      ok: false,
      errorSummary: `프로토콜 스키마 검증 실패: ${issues}`,
      retryPrompt: `방금 출력한 JSON이 pro.posmul.com v1.0 스키마와 맞지 않아(${issues}). protocolVersion은 "1.0"이고 action은 IMPORT_TOC_SCHEDULE | SYNC_DAILY_PROGRESS | SAVE_FRUIT_REFLECTION | REBALANCE_DAILY_FIELD 중 하나여야 해. 수정된 순수 JSON만 다시 출력해 줘.`,
    };
  }

  return { ok: true, data: validated.data };
}

export type GardenerPromptPreset =
  | "MORNING_FIELD"
  | "POST_TIMER_FERTILIZER"
  | "WEEKEND_HARVEST"
  | "IMPORT_TOC";

export interface RealStudyContextSnapshot {
  todayFocusMinutes: number;
  totalReviewRounds: number;
  todayTodos: Array<{ title: string; completed: boolean; subjectTitle?: string }>;
  forgettingAlerts: Array<{ title: string; urgencyLabel: string; retentionPct: number }>;
}

export function buildGardenerPrompt(params: {
  preset: GardenerPromptPreset;
  todayISO: string;
  projects: SeedProject[];
  units: StudyUnit[];
  dailyField: DailyField;
  recentMemories: FruitMemory[];
  studyContext?: RealStudyContextSnapshot;
}): string {
  const { preset, todayISO, projects, units, dailyField, recentMemories, studyContext } = params;
  const activeUnitsSummary = units
    .slice(0, 15)
    .map(
      (u) =>
        `- id: "${u.id}" | 제목: "${u.title}" | 회독: ${u.completedRounds}/${u.targetRounds} | 표시: ${u.masteryMark}`
    )
    .join("\n");

  const plantedCellsSummary = dailyField.cells
    .filter((c) => c.status !== "EMPTY")
    .map(
      (c) =>
        `- 칸#${c.index + 1} [${c.status}/${c.cellType}] unitId="${c.studyUnitId ?? ""}" "${c.title}"`
    )
    .join("\n");

  const realStudyBlock = studyContext
    ? `\n[실제 스터디앱 실시간 기록]
- 오늘 누적 순공시간: ${studyContext.todayFocusMinutes}분 | 전체 누적 회독: ${studyContext.totalReviewRounds}회독
- 오늘 플래너 할 일 (${studyContext.todayTodos.length}건):
${
  studyContext.todayTodos
    .slice(0, 8)
    .map((t) => `  • [${t.completed ? "완료" : "진행중"}] ${t.subjectTitle ? `(${t.subjectTitle}) ` : ""}${t.title}`)
    .join("\n") || "  • 등록된 할 일 없음"
}
- 에빙하우스 망각곡선 복습 경보 (${studyContext.forgettingAlerts.length}건):
${
  studyContext.forgettingAlerts
    .slice(0, 5)
    .map((f) => `  • ${f.title} (${f.urgencyLabel}, 기억 잔존율 ${f.retentionPct}%)`)
    .join("\n") || "  • 긴급 망각 단원 없음"
}\n`
    : "";

  if (preset === "IMPORT_TOC") {
    return `[역할] 너는 pro.posmul.com의 따뜻한 '정원사 AI'야.
내가 아래에 붙여넣는 책/교재 목차 또는 목표를 보고, 3x3 정원 밭에 심기 좋은 단원 리스트로 구조화해 줘.
대화가 끝나면 반드시 아래 JSON 규격만 코드블록으로 출력해 줘.

\`\`\`json
{
  "protocolVersion": "1.0",
  "action": "IMPORT_TOC_SCHEDULE",
  "payload": {
    "projectTitle": "프로젝트 이름",
    "category": "EXAM_REVIEW",
    "cropSpecies": "APPLE",
    "targetRounds": 3,
    "plantTopUnitsCount": 5,
    "units": [
      { "title": "1단원 제목", "estimatedMinutes": 35, "masteryMark": "NONE" }
    ],
    "gardenerMessage": "따뜻한 응원 한 줄"
  }
}
\`\`\`
(category: EXAM_REVIEW | READING | SKILL_WORK | ROUTINE)
[내 목차/목표 입력]:
(여기에 책 목차나 공부할 내용을 붙여넣으세요)`;
  }

  if (preset === "MORNING_FIELD") {
    return `[역할] 너는 pro.posmul.com의 '정원사 AI'야. 오늘은 ${todayISO} 아침이야.
전날 이월되거나 취약(STAR/X) 표시된 단원을 우선 챙기되, 오늘 무리하지 않고 수확할 수 있도록 3x3 밭 구성을 제안해 줘.

[현재 보유 프로젝트]
${projects.map((p) => `- ${p.title} (${p.category})`).join("\n") || "- 없음"}

[보유 단원 목록]
${activeUnitsSummary || "- 단원 없음"}

[현재 오늘 밭 상태]
${plantedCellsSummary || "- 비어 있음"}${realStudyBlock}

짧게 안부를 물은 뒤, 반드시 아래 JSON 코드블록을 출력해 줘:
\`\`\`json
{
  "protocolVersion": "1.0",
  "action": "REBALANCE_DAILY_FIELD",
  "payload": {
    "recommendedUnitIds": ["unitId1", "unitId2"],
    "selfPredictedCount": 4,
    "gardenerMessage": "아침 인사 및 오늘 밭 구성 이유"
  }
}
\`\`\``;
  }

  if (preset === "POST_TIMER_FERTILIZER") {
    return `[역할] 너는 pro.posmul.com의 '정원사 AI'야. 내가 방금 스터디룸 타이머를 끄고 나왔어.
먼저 나에게 소크라테스식 짧은 회고 질문 1개("오늘 가장 남는 개념/문장 하나만 말해줄래?")를 던져줘.
내가 대답하면, 아래 JSON 규격으로 '고급 거름(열매 아카이브)'을 포장해서 출력해 줘.

[오늘 밭 단원 목록]
${plantedCellsSummary || activeUnitsSummary || "- 자유 학습"}${realStudyBlock}

\`\`\`json
{
  "protocolVersion": "1.0",
  "action": "SYNC_DAILY_PROGRESS",
  "payload": {
    "completedUnitIds": ["완료한 unitId"],
    "carryoverUnitIds": [],
    "exceededGoal": false,
    "masteryUpdates": [{ "unitId": "unitId", "mark": "STAR" }],
    "reflection": {
      "aiQuestion": "너가 던진 회고 질문",
      "userAnswer": "내가 대답한 핵심 문장",
      "tags": ["핵심키워드1", "회독"]
    },
    "gardenerMessage": "따뜻한 격려 한 줄"
  }
}
\`\`\``;
  }

  // WEEKEND_HARVEST
  const memoryLines = recentMemories
    .slice(0, 10)
    .map((m) => `- [${m.unitTitle}] ${m.userReflection.slice(0, 90)}`)
    .join("\n");

  return `[역할] 너는 pro.posmul.com의 '정원사 AI'야. 이번 주 수확을 결산하는 따뜻한 주간 편지를 써주고,
이번 주 핵심 통찰을 하나의 '황금 열매' 회고 JSON으로 저장해 줘.

[최근 수확한 열매 기록]
${memoryLines || "- 아직 기록된 열매가 적습니다. 오늘 느낀 점을 대화로 알려줄게."}

\`\`\`json
{
  "protocolVersion": "1.0",
  "action": "SAVE_FRUIT_REFLECTION",
  "payload": {
    "unitTitle": "주간 수확 결산 (${todayISO})",
    "grade": "GOLDEN",
    "aiQuestion": "이번 주 나의 사과나무를 가장 크게 키운 한 장면은?",
    "userAnswer": "주간 핵심 요약 및 다음 주 다짐",
    "tags": ["주간결산", "성장편지"],
    "gardenerMessage": "따뜻한 주간 편지 요약"
  }
}
\`\`\``;
}
