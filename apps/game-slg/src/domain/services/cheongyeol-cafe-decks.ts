import type { PlayerGeneralEntity } from "../entities/game-models";
import type { FormationType } from "./synergy-and-formation";
import type { TroopType } from "../value-objects/troop-type";

/**
 * 공식 카페 #1352 / #3433 / #4556 / #4578 / #5012 / #5276 기반
 * 보유 장수 매칭 덱 추천(3단계 신뢰도 배지 + 대체 후보 자동 매칭) & 초보자 48h 감부 규칙 순수 도메인 서비스
 */

export type CafeDeckCategory = "PIONEER" | "SEASON";
export type DeckConfidenceTier = "CONFIRMED" | "REFERENCE" | "FLEXIBLE";

export interface CafeDeckBlueprint {
  readonly id: string;
  readonly category: CafeDeckCategory;
  readonly categoryLabel: string;
  readonly title: string;
  readonly coreNames: readonly [string, string, string];
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly targetStage: string;
  readonly summary: string;
}

export interface MatchedCafeDeck {
  readonly blueprint: CafeDeckBlueprint;
  readonly confidence: DeckConfidenceTier;
  readonly confidenceLabel: string;
  readonly matchedCount: number;
  readonly matchedNames: ReadonlyArray<string>;
  readonly missingNames: ReadonlyArray<string>;
  readonly substituteNames: ReadonlyArray<string>;
  readonly resolvedPgIds: readonly [string | null, string | null, string | null];
  readonly canApply: boolean;
}

export interface CafeConvenienceRuleItem {
  readonly id: string;
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
}

export const CAFE_RECOMMENDED_DECKS: ReadonlyArray<CafeDeckBlueprint> = [
  {
    id: "pioneer-sondaeseong",
    category: "PIONEER",
    categoryLabel: "개척덱",
    title: "손대성 기형진 (DAY1 국민 개척)",
    coreNames: ["손책", "대교", "서성"],
    troopType: "SPEAR",
    formation: "CRANE_WING",
    targetStage: "Lv.1~6 초반 개척",
    summary: "카페 #1352 추천: 서성 탱킹 + 손책 폭딜 + 대교 회복으로 예비병 손실 최소화",
  },
  {
    id: "pioneer-wonchaedong",
    category: "PIONEER",
    categoryLabel: "개척덱",
    title: "원채동 중급 개척진",
    coreNames: ["원소", "채문희", "동탁"],
    troopType: "SHIELD",
    formation: "FISH_SCALE",
    targetStage: "Lv.5~6 중급 개척",
    summary: "카페 #4556 추천: Lv.10~17 구간 5~6레벨 토지 안정 공략",
  },
  {
    id: "pioneer-jwajeonjang",
    category: "PIONEER",
    categoryLabel: "개척덱",
    title: "좌전장 고급 개척진",
    coreNames: ["좌자", "전풍", "장녕"],
    troopType: "ARCHER",
    formation: "SIEGE_RAM",
    targetStage: "Lv.7~9 고급 개척",
    summary: "카페 #4556/#4578 추천: Lv.21~32 구간 고레벨 자원지 돌파",
  },
  {
    id: "season-dowon",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "도원결의 촉방패 정석",
    coreNames: ["유비", "관우", "장비"],
    troopType: "SHIELD",
    formation: "FISH_SCALE",
    targetStage: "PVP · 공성 주력",
    summary: "유비 회복 + 관우 제어 + 장비 폭딜의 안정적 상성 주력 조합",
  },
  {
    id: "season-wei-cavalry",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "위나라 기병 돌파진",
    coreNames: ["조조", "하후돈", "곽가"],
    troopType: "CAVALRY",
    formation: "SIEGE_RAM",
    targetStage: "기습 · 방패병 카운터",
    summary: "조조 지휘 + 곽가 책략 + 하후돈 반격으로 방패 주력 제압",
  },
  {
    id: "season-wu-archer",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "강동 화공 궁병진",
    coreNames: ["손권", "주유", "감녕"],
    troopType: "ARCHER",
    formation: "CRANE_WING",
    targetStage: "창병 카운터 · 원거리 화력",
    summary: "주유 연소 + 감녕 치명타로 창병 수비군·PVP 라인 격파",
  },
  {
    id: "coexist-1-liubei-zhangfei-huangzhong",
    category: "PIONEER",
    categoryLabel: "개척덱",
    title: "[#1235 1군] 유비·장비·황충 기형진",
    coreNames: ["유비", "장비", "황충"],
    troopType: "SPEAR",
    formation: "CRANE_WING",
    targetStage: "개척·레벨업·공존 1군 만능",
    summary: "유비(전지력) 선공 < 황충(선공+15·무력) 세팅 → 2턴 강철의 의지 연타·회유 + 궁술 이중 버프 폭발",
  },
  {
    id: "coexist-2-zhuge-daqiao-huanggai",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "[#1235 2군] 제갈량·대교·황개 안형진",
    coreNames: ["제갈량", "대교", "황개"],
    troopType: "ARCHER",
    formation: "FISH_SCALE",
    targetStage: "PVP 1~2턴 속공 특화",
    summary: "황개(전선공) 천하평론 + 대교(전지력) 보급 차단 + 제갈량(전지력) 독설가 1~2턴 초단기 책략 폭딜",
  },
  {
    id: "coexist-3-guojia-xunyu-caocao",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "[#1235 3군] 곽가·순욱·조조 안형진",
    coreNames: ["곽가", "순욱", "조조"],
    troopType: "SHIELD",
    formation: "FISH_SCALE",
    targetStage: "위나라 안정 더블코어 PVP",
    summary: "조조(최저 지력) 피해 감소 + 순욱(지력 2위·절반 선공) 청낭 치료 + 곽가(전지력) 문무겸비·출기불의 누킹",
  },
  {
    id: "coexist-4-zhouyu-sunquan-xiaoqiao",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "[#1235 4군] 주유·손권·소교 안형진",
    coreNames: ["주유", "손권", "소교"],
    troopType: "ARCHER",
    formation: "FISH_SCALE",
    targetStage: "제어·이상상태 책략 고점",
    summary: "소교(전선공) 선제 허약 부여 → 주유(전지력) 기지의 승리·충신의 기재 지력/묘책 중첩 + 손권(전선공) 기문둔갑",
  },
  {
    id: "coexist-5-diaochan-dongzhuo-pangde",
    category: "SEASON",
    categoryLabel: "시즌덱",
    title: "[#1235 5군] 초선·동탁·방덕 기형진",
    coreNames: ["초선", "동탁", "방덕"],
    troopType: "CAVALRY",
    formation: "CRANE_WING",
    targetStage: "S1 5부대 공존 가성비",
    summary: "초선(전통솔) 조롱 탱킹 + 동탁(속도 1위·통솔) 통솔 탈취/위협 + 방덕(전무력) 마무리 일격·치료 금지",
  },
];

export const CAFE_CONVENIENCE_RULES: ReadonlyArray<CafeConvenienceRuleItem> = [
  {
    id: "newbie-48h",
    badge: "48h 보호",
    title: "무장 레벨·체력 치환 & 전법 초기화 무료",
    detail: "초보자 48시간 동안 점령 30초(평상시 3분), 중상 회복 1분(평상시 5분), 퇴진 시 예비병 반환",
  },
  {
    id: "night-sleep",
    badge: "수면 보장",
    title: "야간 공성 보호 (01:00~08:00)",
    detail: "새벽 시간대 공성·기습 피로도 차단 + 예약 공성(60분 전 자동 집결)·공성 위탁 지원",
  },
  {
    id: "zero-stress",
    badge: "감부 편의",
    title: "주성 이전 0원 · 빠른 귀환 금화 5원",
    detail: "가속 모래시계 없음 · 둔전 매일 08시 5회 충전(최대 20회) · 체력 상한 200(3분/1pt 회복)",
  },
  {
    id: "stamina-rule",
    badge: "개척 효율",
    title: "전력 차등 체력 소모 & 번영도(Lv×100)",
    detail: "비슷함 20pt/EXP 100% · 조금 높음 10pt/80% · 현저히 낮음 20pt/70% · 현저히 높음 0pt",
  },
];

function scoreGeneralForFallback(pg: PlayerGeneralEntity): number {
  const g = pg.general;
  return (
    g.rarity * 120 +
    pg.level * 12 +
    g.might +
    g.intellect +
    g.leadership +
    g.speed
  );
}

/**
 * 보유 장수 목록을 기준으로 카페 추천 덱을 매칭하고,
 * 부족한 슬롯은 보유 최강 장수로 자동 대체 후보를 채워 반환 (#3433/#5012)
 */
export function matchCafeDecksForRoster(
  ownedGenerals: ReadonlyArray<PlayerGeneralEntity>,
  filter: "ALL" | CafeDeckCategory = "ALL"
): ReadonlyArray<MatchedCafeDeck> {
  const sortedPool = [...ownedGenerals].sort(
    (a, b) => scoreGeneralForFallback(b) - scoreGeneralForFallback(a)
  );
  const byExactName = new Map<string, PlayerGeneralEntity>();
  for (const pg of sortedPool) {
    if (!byExactName.has(pg.general.name)) {
      byExactName.set(pg.general.name, pg);
    }
  }

  const targetDecks =
    filter === "ALL"
      ? CAFE_RECOMMENDED_DECKS
      : CAFE_RECOMMENDED_DECKS.filter((d) => d.category === filter);

  return targetDecks
    .map((blueprint) => {
      const usedIds = new Set<string>();
      const matchedNames: string[] = [];
      const missingNames: string[] = [];
      const substituteNames: string[] = [];
      const resolved: Array<string | null> = [null, null, null];

      // 1차: 핵심 장수 매칭
      blueprint.coreNames.forEach((name, idx) => {
        const hit = byExactName.get(name);
        if (hit && !usedIds.has(hit.id)) {
          resolved[idx] = hit.id;
          usedIds.add(hit.id);
          matchedNames.push(name);
        } else {
          missingNames.push(name);
        }
      });

      // 2차: 부족 슬롯에 보유 최강 대체 후보 자동 배치
      for (let idx = 0; idx < 3; idx += 1) {
        if (resolved[idx]) continue;
        const fallback = sortedPool.find((pg) => !usedIds.has(pg.id));
        if (fallback) {
          resolved[idx] = fallback.id;
          usedIds.add(fallback.id);
          substituteNames.push(fallback.general.name);
        }
      }

      const matchedCount = matchedNames.length;
      const confidence: DeckConfidenceTier =
        matchedCount >= 2 ? "CONFIRMED" : matchedCount === 1 ? "REFERENCE" : "FLEXIBLE";
      const confidenceLabel =
        confidence === "CONFIRMED"
          ? "확정 추천"
          : confidence === "REFERENCE"
            ? "참고용 추천"
            : "대체 조합";

      return {
        blueprint,
        confidence,
        confidenceLabel,
        matchedCount,
        matchedNames,
        missingNames,
        substituteNames,
        resolvedPgIds: [resolved[0] ?? null, resolved[1] ?? null, resolved[2] ?? null] as const,
        canApply: Boolean(resolved[0]),
      };
    })
    .sort((a, b) => b.matchedCount - a.matchedCount);
}
