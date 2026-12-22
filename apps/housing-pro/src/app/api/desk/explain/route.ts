import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { resolveAuthenticatedUser } from "@/lib/auth-provision";
import {
  isGenericPlaceholderSummary,
  parseStoredDetailedExplanation,
  type DeskBoxItemExplainEntry,
  type DeskDetailedExplanation,
  type DeskOptionExplainEntry,
} from "@/domain/desk/explanation-policy";
import {
  extractBoxSubItems,
  inferBoxItemCorrectness,
  isBoxCombinationOptions,
} from "@/lib/box-items";

export const maxDuration = 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_PER_MIN = 20;
const userHits = new Map<string, number[]>();

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
] as const;

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const prev = (userHits.get(userId) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (prev.length >= RATE_LIMIT_MAX_PER_MIN) return false;
  prev.push(now);
  userHits.set(userId, prev);
  return true;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

interface QuestionDbRow {
  id: string;
  exam_year: number;
  exam_round: number;
  exam_stage: string;
  subject: string;
  detail_code: string | null;
  chapter_title: string | null;
  question_number: number;
  question_type: "OBJECTIVE" | "SUBJECTIVE";
  question_text: string;
  box_content: string | null;
  correct_options: number[] | null;
  subjective_answer: string | null;
  amended_note: string | null;
  metadata: Record<string, unknown> | null;
}

interface OptionDbRow {
  id: string;
  option_number: number;
  option_text: string;
  is_correct: boolean;
  trap_summary: string | null;
  legal_citation: string | null;
  theory_section_code: string | null;
}

interface TheorySectionRow {
  section_code: string;
  section_title: string;
  body_md: string;
}

function buildTheoryFallbackExplanation(params: {
  q: QuestionDbRow;
  options: OptionDbRow[];
  theories: TheorySectionRow[];
  reasonNote: string;
}): DeskDetailedExplanation {
  const { q, options, theories, reasonNote } = params;
  const excerpt = theories
    .map((t) => `[${t.section_title}]\n${t.body_md.slice(0, 700)}`)
    .join("\n\n")
    .slice(0, 1400);

  const optionExplains: Record<string, DeskOptionExplainEntry> = {};
  for (const o of options) {
    if (!isGenericPlaceholderSummary(o.trap_summary)) {
      optionExplains[String(o.option_number)] = {
        summary: o.trap_summary!.trim(),
        citation: o.legal_citation,
      };
    }
  }

  return {
    coreTakeaway: reasonNote,
    optionExplains,
    subjectiveExplain:
      q.question_type === "SUBJECTIVE" && q.subjective_answer
        ? `공식 모범답안은 '${q.subjective_answer}'입니다. 아래 단원 핵심 법령 요약을 함께 확인하세요.`
        : null,
    theoryExcerpt: excerpt || null,
    generatedBy: "theory_fallback",
    updatedAt: new Date().toISOString(),
  };
}

function buildExplainPrompt(params: {
  q: QuestionDbRow;
  options: OptionDbRow[];
  isBoxCombo: boolean;
  boxItems: Array<{ label: string; text: string }>;
  boxCorrectness: Record<string, boolean> | null;
  theoryContext: string;
}): string {
  const { q, options, isBoxCombo, boxItems, boxCorrectness, theoryContext } = params;
  const answerLine =
    q.question_type === "SUBJECTIVE"
      ? `공식 주관식 정답: ${q.subjective_answer ?? "미상"}`
      : `공식 객관식 정답 번호: ${(q.correct_options ?? []).join(", ")}번`;

  const optionsBlock = options
    .map(
      (o) =>
        `${o.option_number}번 (${o.is_correct ? "옳은 지문/정답" : "틀린 지문/오답"}): ${o.option_text}`
    )
    .join("\n");

  const boxBlock = isBoxCombo
    ? `\n[<보기> 조합 항목별 실제 정오]\n` +
      boxItems
        .map(
          (b) =>
            `${b.label}. (${boxCorrectness?.[b.label] ? "옳음 O" : "틀림 X"}): ${b.text}`
        )
        .join("\n")
    : q.box_content
      ? `\n[<보기>]\n${q.box_content}`
      : "";

  const schemaInstruction = isBoxCombo
    ? `{
  "coreTakeaway": "이 문항의 핵심 출제 포인트 1~2문장",
  "boxItemExplains": {
    "ㄱ": { "isTrue": true, "summary": "구체적 수치·주체·예외를 들어 왜 O/X인지 1~2문장", "citation": "근거 법령 조항 (예: 공동주택관리법 제29조)" }
  },
  "optionExplains": {}
}`
    : q.question_type === "SUBJECTIVE"
      ? `{
  "coreTakeaway": "이 주관식 문항의 핵심 암기 포인트 1~2문장",
  "subjectiveExplain": "정답이 도출되는 법령 근거 + 자주 혼동하는 유사 수치/용어 대조 2~3문장",
  "optionExplains": {}
}`
      : `{
  "coreTakeaway": "이 문항의 핵심 출제 포인트 1~2문장",
  "optionExplains": {
    "1": { "summary": "왜 맞는지 또는 어느 수치·주체·기한을 무엇으로 바꿨는지 구체 교정 1~2문장", "citation": "근거 법령 조항" },
    "2": { "summary": "...", "citation": "..." }
  }
}`;

  return `당신은 대한민국 주택관리사 ${q.exam_stage} (${q.subject}) 1타 강사입니다.
아래 기출문제와 공식 단원 법령 요약 원문을 근거로 수험생이 한 번 읽고 함정을 완벽히 이해할 수 있는 정밀 해설을 JSON으로 작성하세요.

[절대 금지]
- "핵심 요건 불일치 오답 선지입니다", "법령 기준에 부합하는 옳은 선지입니다", "함정 여부를 확인하세요" 같은 추상적·기계적 표현을 절대 쓰지 마세요.
- 반드시 실제 법령 기준(정확한 숫자·기한·주체·의결 정족수·예외 단서)을 구체적으로 명시하세요.
- 공식 정답과 모순되는 해설을 쓰지 마세요.

[문항 정보]
- 출처: ${q.exam_year}년 제${q.exam_round}회 ${q.subject} ${q.question_number}번 (${q.chapter_title ?? q.detail_code ?? ""})
- 문제: ${q.question_text}${boxBlock}
- ${answerLine}${q.amended_note ? `\n- 개정법령 노트: ${q.amended_note}` : ""}

[선지 목록]
${optionsBlock || "(주관식 문항)"}

[공식 단원 법령 요약 원문 (최우선 참고)]
${theoryContext || "(요약 원문 없음 — 대한민국 현행 공동주택관리법령 기준으로 정확히 해설)"}

반드시 아래 순수 JSON 형식으로만 응답하세요:
${schemaInstruction}`;
}

async function generateExplanationWithGemini(prompt: string): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  if (!apiKey) return null;

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (!res.ok) continue;
      const payload = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;
      const parsed = JSON.parse(stripJsonCodeFence(rawText)) as Record<string, unknown>;
      if (parsed && typeof parsed.coreTakeaway === "string") {
        return parsed;
      }
    } catch {
      // 다음 폴백 모델 시도
    }
  }
  return null;
}

async function generateExplanationWithExaone(prompt: string): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.EXAONE_API_KEY?.trim();
  const baseUrl = (process.env.EXAONE_BASE_URL?.trim() || "https://api.exaone.ai/v1").replace(/\/+$/, "");
  const model = process.env.EXAONE_MODEL?.trim() || "k-exaone_v2.5";
  if (!apiKey) return null;

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
      }),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) return null;
    const parsed = JSON.parse(stripJsonCodeFence(rawText)) as Record<string, unknown>;
    if (parsed && typeof parsed.coreTakeaway === "string") {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      questionId?: string;
      force?: boolean;
    };
    const questionId = (body.questionId ?? "").trim();
    const force = Boolean(body.force);

    if (!UUID_RE.test(questionId)) {
      return NextResponse.json({ success: false, error: "유효하지 않은 문항 ID입니다." }, { status: 400 });
    }

    const [{ data: qRow, error: qErr }, { data: optRows, error: oErr }, user] = await Promise.all([
      supabaseAdmin
        .schema("vertical_housing")
        .from("exam_questions")
        .select(
          "id, exam_year, exam_round, exam_stage, subject, detail_code, chapter_title, question_number, question_type, question_text, box_content, correct_options, subjective_answer, amended_note, metadata"
        )
        .eq("id", questionId)
        .maybeSingle(),
      supabaseAdmin
        .schema("vertical_housing")
        .from("exam_options")
        .select("id, option_number, option_text, is_correct, trap_summary, legal_citation, theory_section_code")
        .eq("question_id", questionId)
        .order("option_number", { ascending: true }),
      resolveAuthenticatedUser(),
    ]);

    if (qErr || !qRow) {
      return NextResponse.json({ success: false, error: "문항을 찾을 수 없습니다." }, { status: 404 });
    }
    if (oErr) {
      return NextResponse.json({ success: false, error: oErr.message }, { status: 500 });
    }

    const q = qRow as QuestionDbRow;
    const options = (optRows ?? []) as OptionDbRow[];

    // 1. 이미 DB에 영구 캐시된 AI 정밀 해설이 있으면 즉시 반환 (0원 · 0ms)
    const cached = parseStoredDetailedExplanation(q.metadata);
    if (!force && cached && cached.generatedBy === "ai") {
      return NextResponse.json({ success: true, cached: true, explanation: cached });
    }

    // 2. RAG용 해당 단원 공식 법령 요약 원문 조회
    const sectionCodes = Array.from(
      new Set(options.map((o) => o.theory_section_code).filter((c): c is string => Boolean(c)))
    );
    let theoryQuery = supabaseAdmin
      .schema("vertical_housing")
      .from("theory_sections")
      .select("section_code, section_title, body_md")
      .limit(3);

    if (sectionCodes.length > 0) {
      theoryQuery = theoryQuery.in("section_code", sectionCodes.slice(0, 3));
    } else if (q.detail_code) {
      theoryQuery = theoryQuery.eq("detail_code", q.detail_code);
    }
    const { data: theoryRows } = await theoryQuery;
    const theories = (theoryRows ?? []) as TheorySectionRow[];

    // 3. 비로그인 체험 유저는 유료 AI 호출 없이 단원 이론 원문 폴백만 안전 반환
    if (!user) {
      const fallback = buildTheoryFallbackExplanation({
        q,
        options,
        theories,
        reasonNote: "로그인하시면 이 문항의 1타 강사급 선지별 정밀 해설이 자동 생성·영구 저장됩니다.",
      });
      return NextResponse.json({ success: true, cached: false, explanation: fallback });
    }

    if (!checkRateLimit(user.id)) {
      return NextResponse.json(
        { success: false, error: "해설 생성 요청이 많습니다. 1분 후 다시 시도해 주세요." },
        { status: 429 }
      );
    }

    const boxItems = q.question_type === "OBJECTIVE" ? extractBoxSubItems(q.box_content) : [];
    const isBoxCombo =
      q.question_type === "OBJECTIVE" &&
      boxItems.length >= 2 &&
      isBoxCombinationOptions(options.map((o) => ({ optionText: o.option_text })));
    const boxCorrectness = isBoxCombo
      ? inferBoxItemCorrectness(
          q.question_text,
          boxItems,
          options.map((o) => ({ optionNumber: o.option_number, optionText: o.option_text })),
          q.correct_options ?? [],
          Boolean(q.metadata?.isNegativeQuestion)
        )
      : null;

    const theoryContext = theories
      .map((t) => `### ${t.section_title}\n${t.body_md}`)
      .join("\n\n")
      .slice(0, 4500);

    const prompt = buildExplainPrompt({
      q,
      options,
      isBoxCombo,
      boxItems,
      boxCorrectness,
      theoryContext,
    });

    const aiRaw =
      (await generateExplanationWithGemini(prompt)) ??
      (await generateExplanationWithExaone(prompt));
    if (!aiRaw) {
      const fallback = buildTheoryFallbackExplanation({
        q,
        options,
        theories,
        reasonNote: "일시적으로 AI 해설 생성이 지연되어 해당 단원 공식 법령 요약 원문을 먼저 표시합니다.",
      });
      return NextResponse.json({ success: true, cached: false, explanation: fallback });
    }

    // 4. 구조 정규화 & 영구 DB 캐시 저장
    const optionExplains: Record<string, DeskOptionExplainEntry> = {};
    if (aiRaw.optionExplains && typeof aiRaw.optionExplains === "object") {
      for (const [k, v] of Object.entries(aiRaw.optionExplains as Record<string, unknown>)) {
        if (!v || typeof v !== "object") continue;
        const entry = v as Record<string, unknown>;
        if (typeof entry.summary === "string" && entry.summary.trim().length > 0) {
          optionExplains[k] = {
            summary: entry.summary.trim(),
            citation: typeof entry.citation === "string" ? entry.citation.trim() : null,
          };
        }
      }
    }

    let boxItemExplains: Record<string, DeskBoxItemExplainEntry> | undefined;
    if (isBoxCombo && aiRaw.boxItemExplains && typeof aiRaw.boxItemExplains === "object") {
      boxItemExplains = {};
      for (const item of boxItems) {
        const rawItem = (aiRaw.boxItemExplains as Record<string, unknown>)[item.label];
        if (!rawItem || typeof rawItem !== "object") continue;
        const entry = rawItem as Record<string, unknown>;
        if (typeof entry.summary === "string" && entry.summary.trim().length > 0) {
          boxItemExplains[item.label] = {
            isTrue:
              typeof boxCorrectness?.[item.label] === "boolean"
                ? boxCorrectness[item.label]
                : Boolean(entry.isTrue),
            summary: entry.summary.trim(),
            citation: typeof entry.citation === "string" ? entry.citation.trim() : null,
          };
        }
      }
    }

    const explanation: DeskDetailedExplanation = {
      coreTakeaway: String(aiRaw.coreTakeaway).trim(),
      optionExplains,
      boxItemExplains,
      subjectiveExplain:
        typeof aiRaw.subjectiveExplain === "string" ? aiRaw.subjectiveExplain.trim() : null,
      theoryExcerpt: null,
      generatedBy: "ai",
      updatedAt: new Date().toISOString(),
    };

    // exam_questions.metadata 영구 캐싱 + 일반 객관식 exam_options 껍데기 해설 동시 업그레이드
    const nextMeta = { ...(q.metadata ?? {}), detailed_explanation: explanation };
    await supabaseAdmin
      .schema("vertical_housing")
      .from("exam_questions")
      .update({ metadata: nextMeta, updated_at: new Date().toISOString() })
      .eq("id", q.id);

    if (!isBoxCombo && Object.keys(optionExplains).length > 0) {
      await Promise.all(
        options.map(async (opt) => {
          const gen = optionExplains[String(opt.option_number)];
          if (!gen || (!force && !isGenericPlaceholderSummary(opt.trap_summary))) return;
          await supabaseAdmin
            .schema("vertical_housing")
            .from("exam_options")
            .update({
              trap_summary: gen.summary,
              ...(gen.citation ? { legal_citation: gen.citation } : {}),
            })
            .eq("id", opt.id);
        })
      );
    }

    return NextResponse.json({ success: true, cached: false, explanation });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "해설 생성 오류" },
      { status: 500 }
    );
  }
}
