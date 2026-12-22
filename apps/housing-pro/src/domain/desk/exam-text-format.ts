/**
 * 기출 문항 질문지 · 법령 지문 박스 · 괄호 빈칸 표기 정규화 순수 모듈
 * - `()` / `( )` / `(    )` 빈 괄호를 줄바꿈에 찢어지지 않고 한 칸 이상 또렷이 띄워진 `(\u00A0\u00A0\u00A0)`로 통일
 * - `( ㄱ )` 기호 빈칸 여백 통일 및 강조 토큰화
 * - PDF 파싱 과정에서 질문지 끝으로 흘러나온 지문 조각 또는 box_content 누락 합본을 안전하게 분리·복원
 * - 지문 박스 내 한 줄로 붙은 ○ / ①②③④⑤ / 1. 2. 가. 나. 조항에 자동 줄바꿈 부여
 */

export type ExamTextTokenKind = "space" | "word" | "blank_empty" | "blank_label";

export interface ExamTextToken {
  text: string;
  clickable: boolean;
  kind: ExamTextTokenKind;
}

const NBSP_EMPTY_PARENS = "(\u00A0\u00A0\u00A0)";

/**
 * 빈 괄호 `()` / `( )` / `(    )` 사이를 비분리 공백 3칸으로 시원하게 띄우고,
 * `( ㄱ )` 등 기호 빈칸의 안쪽 여백을 통일합니다.
 */
export function normalizeParenthesesSpacing(text: string): string {
  if (!text) return "";
  return text
    .replace(/\(\s*\)/g, NBSP_EMPTY_PARENS)
    .replace(/\(\s*(ㄱ|ㄴ|ㄷ|ㄹ|ㅁ)\s*\)/g, "(\u00A0$1\u00A0)");
}

/**
 * 질문지(questionText)와 지문 박스(boxContent) 사이의 파싱 절단/합본 오류를 복원합니다.
 */
export function normalizeExamQuestionParts(
  questionText: string,
  boxContent: string | null
): { questionText: string; boxContent: string | null } {
  const q = (questionText ?? "").trim();
  const b = boxContent ? boxContent.trim() : null;

  // 케이스 A: boxContent가 존재하는데 질문지 끝("쓰시오." 등) 뒤에 지문 첫머리 조각이 흘러나온 경우
  if (b) {
    const leakMatch = q.match(/(쓰시오\.|고르시오\.|구하시오\.)\s+([\s\S]+)$/);
    if (leakMatch && typeof leakMatch.index === "number") {
      const leaked = leakMatch[2].trim();
      const isCaveat = /^\(단[,.\s]/.test(leaked) || /^단,\s/.test(leaked);
      if (!isCaveat && leaked.length > 0) {
        const cleanQ = q.slice(0, leakMatch.index + leakMatch[1].length).trim();
        const shouldGlue =
          leaked.endsWith(")") &&
          /^(란|이라|라\s|세대|층|할\s|로\s|형|퇴직|의\s|을\s|를\s|에\s|에서|으로|는\s|은\s|이\s|가\s|=|)/.test(
            b
          );
        const restoredBox = shouldGlue ? `${leaked}${b}` : `${leaked} ${b}`;
        return { questionText: cleanQ, boxContent: restoredBox };
      }
    }
    return { questionText: q, boxContent: b };
  }

  // 케이스 B: boxContent가 비어 있는데 질문지 뒤에 법령/표 지문이 통째로 합쳐진 경우
  const mergedMatch = q.match(
    /^([\s\S]*?(?:쓰시오\.|옳은 것은\?|옳지 않은 것은\?|틀린 것은\?|나열한 것은\?|해당하는 것은\?)(?:\s*\(단,[^)]+\))?)\s+([\s\S]{18,})$/
  );
  if (mergedMatch) {
    const head = mergedMatch[1].trim();
    const tail = mergedMatch[2].trim();
    const looksLikeBox =
      /^(?:○|제\d+조|시행령|\[별표|1\.|가\.|다음 각 호|위반행위|특정소방|주택을 마련|위생설비|가스계량기|｢|「|“)/.test(
        tail
      ) || /\(\s*(?:ㄱ|ㄴ|ㄷ)?\s*\)/.test(tail);
    if (looksLikeBox) {
      return { questionText: head, boxContent: tail };
    }
  }

  return { questionText: q, boxContent: null };
}

/**
 * 법령·보기 지문 박스 내 한 줄로 뭉친 ○ / ①②③④⑤ / 호·목 번호에 자동 줄바꿈을 부여합니다.
 */
export function formatExamBoxContent(boxText: string): string {
  if (!boxText) return "";
  const formatted = boxText
    .replace(/([^\n])\s+(○\s)/g, "$1\n$2")
    .replace(/([^\n])\s+([①②③④⑤]\s)/g, "$1\n$2")
    .replace(/([.)다것음>])\s+((?:[1-9]\.|[가-바]\.|\([1-9]\))\s)/g, "$1\n$2");
  return normalizeParenthesesSpacing(formatted);
}

/**
 * 어절 원탭 형광펜 + 빈 괄호/기호 빈칸 강조용 토크나이저
 * - `(\u00A0\u00A0\u00A0)` 와 `(\u00A0ㄱ\u00A0)` 을 하나의 분리 불가 토큰으로 유지해 줄 끝 찢어짐을 방지합니다.
 */
export function tokenizeExamTextForHighlight(text: string): ExamTextToken[] {
  if (!text) return [];
  const normalized = normalizeParenthesesSpacing(text);
  const parts = normalized.split(/(\(\u00A0{2,}\)|\(\u00A0[ㄱㄴㄷㄹㅁ]\u00A0\)|[ \t\r\n]+)/);

  const tokens: ExamTextToken[] = [];
  for (const p of parts) {
    if (!p) continue;
    if (/^\(\u00A0{2,}\)$/.test(p)) {
      tokens.push({ text: p, clickable: false, kind: "blank_empty" });
    } else if (/^\(\u00A0[ㄱㄴㄷㄹㅁ]\u00A0\)$/.test(p)) {
      tokens.push({ text: p, clickable: false, kind: "blank_label" });
    } else if (/^[ \t\r\n]+$/.test(p)) {
      tokens.push({ text: p, clickable: false, kind: "space" });
    } else {
      tokens.push({ text: p, clickable: true, kind: "word" });
    }
  }
  return tokens;
}
