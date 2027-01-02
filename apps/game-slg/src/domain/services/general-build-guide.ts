import type { GeneralEntity } from "../entities/game-models";
import {
  getTacticByName,
  type TacticCategory,
  type TacticScaling,
} from "./tactics-catalog";

/** 무장 상세 프로필 · 추천 정답 전법 조합 가이드 */
export interface GeneralBuildProfile {
  readonly roleTitle: string;
  readonly loreDesc: string;
  readonly primaryScaling: TacticScaling;
  readonly preferredCategories: readonly [TacticCategory, TacticCategory];
  readonly bestTactics: readonly [string, string];
  readonly buildTip: string;
}

const GENERAL_PROFILES_BY_CODE: Readonly<Record<string, GeneralBuildProfile>> = {
  LU_BU: {
    roleTitle: "천하무쌍 · 연격 추격 폭딜러",
    loreDesc: "방천화극과 적토마로 전장을 가르는 삼국 최강의 무장. 일반 공격 직후 발동하는 추격 전법 2종을 겹쳐 단숨에 적 주장을 섬멸합니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["추격", "패시브"],
    bestTactics: ["천군돌파", "일기당천"],
    buildTip: "천군돌파 + 일기당천 쌍추격 조합이 무력 100 여포의 정석 S+ 빌드입니다.",
  },
  ZHANG_LIAO: {
    roleTitle: "합비의 악몽 · 주장 저격 추격기병",
    loreDesc: "소수 정예 기병으로 적 본진을 단숨에 돌파하는 위나라 최고의 돌격 명장. 추격 전법으로 적 주장을 집중 저격합니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["추격", "액티브"],
    bestTactics: ["합비 돌격진", "천군돌파"],
    buildTip: "합비 돌격진 + 천군돌파 조합으로 적 주장을 3턴 안에 무력화하는 저격 정석 빌드입니다.",
  },
  GUAN_YU: {
    roleTitle: "무성 · 무력 액티브 제압 주력",
    loreDesc: "청룡언월도로 적진을 위압하며 무장해제와 강타를 동시에 넣는 촉한의 대장군. 고계수 무력 액티브 전법과 궁합이 최상입니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["액티브", "패시브"],
    bestTactics: ["결사 돌진", "병기 파괴"],
    buildTip: "결사 돌진 + 병기 파괴로 적 공격을 봉쇄하며 밀어붙이는 무력 제압 정석 빌드입니다.",
  },
  ZHANG_FEI: {
    roleTitle: "만인적 · 선봉 무력 파쇄기",
    loreDesc: "장판파의 포효로 적의 방어를 붕괴시키는 맹장. 안정적인 무력 액티브와 반격 패시브를 조합하면 전열을 압도합니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["액티브", "패시브"],
    bestTactics: ["결사 돌진", "병기 파괴"],
    buildTip: "결사 돌진 + 병기 파괴 조합으로 적 방어선을 깨고 선공권을 장악합니다.",
  },
  ZHAO_YUN: {
    roleTitle: "상산 조자룡 · 불굴의 공수밸런스",
    loreDesc: "단기로 적진 칠진칠출한 무결점 명장. 높은 무력과 통솔을 바탕으로 반격·보호 패시브와 선공 액티브가 완벽히 맞물립니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["패시브", "액티브"],
    bestTactics: ["군자의 복수", "적시의 행동"],
    buildTip: "군자의 복수 + 적시의 행동으로 버티면서 선공 반격을 쏟아내는 완전체 빌드입니다.",
  },
  ZHUGE_LIANG: {
    roleTitle: "와룡 선생 · 지력 지휘·혼란 군사",
    loreDesc: "천하삼분지계를 설계한 최고의 책사. 전투 전체를 지배하는 지휘·패시브 지력 전법으로 적 전법을 무력화하고 아군 화력을 극대화합니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["황천 뇌법", "심연의 잠룡"],
    buildTip: "황천 뇌법 + 심연의 잠룡 조합은 제갈량의 발동률과 책략 화력을 극대화하는 정석 S+ 빌드입니다.",
  },
  ZHOU_YU: {
    roleTitle: "적벽의 대도독 · 화공 지력 광역딜러",
    loreDesc: "적벽대전에서 화공으로 조조 대군을 불태운 강동의 지장. 연소(화상) 액티브와 지력 발동 패시브가 최강의 시너지를 냅니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["액티브", "패시브"],
    bestTactics: ["맹렬한 화염", "황천 뇌법"],
    buildTip: "맹렬한 화염 + 황천 뇌법으로 매 턴 광역 화공을 퍼붓는 적벽 화공 정석 빌드입니다.",
  },
  SIMA_YI: {
    roleTitle: "낭고지상 · 후반 캐리 지력 지휘관",
    loreDesc: "끝까지 인내하다 결정적 순간에 전장을 뒤집는 위나라의 대도독. 지휘형 후반 폭발 전법과 완벽한 시너지를 냅니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["응시 후발계", "끝없는 대응"],
    buildTip: "응시 후발계 + 끝없는 대응 조합은 후반 4턴 이후 적을 녹이는 사마의 정석 S+ 빌드입니다.",
  },
  CAO_CAO: {
    roleTitle: "난세의 간웅 · 최상위 지휘 서포터",
    loreDesc: "아군 전체의 공격과 방어를 동시에 끌어올리는 위나라 군주. 통솔·보조 지휘 전법 2종으로 3장수 부대를 철벽으로 만듭니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["제왕 어영진", "용맹한 삼군"],
    buildTip: "제왕 어영진 + 용맹한 삼군으로 아군 공방을 동시에 끌어올리는 군주 지휘 정석 빌드입니다.",
  },
  LIU_BEI: {
    roleTitle: "인덕의 군주 · 유지력 회복 지휘관",
    loreDesc: "매 라운드 아군 병력을 회복시키며 장기전과 연속 전투에서 빛나는 촉한 군주. 지휘형 회복·감소 전법이 정석입니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["제왕 어영진", "음양 조화"],
    buildTip: "제왕 어영진 + 음양 조화 조합은 손실을 최소화하는 장기전·개척 최강 정석 빌드입니다.",
  },
  SUN_QUAN: {
    roleTitle: "강동의 호랑이 · 만능 지휘 군주",
    loreDesc: "기병·궁병·수군을 아우르며 아군에게 버프를 부여하는 오나라 군주. 지휘·보조 전법으로 팀 전체의 기동과 화력을 끌어올립니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "추격"],
    bestTactics: ["용맹한 삼군", "제왕 어영진"],
    buildTip: "용맹한 삼군 + 제왕 어영진으로 3장수 시너지를 극대화하는 오나라 군주 정석 빌드입니다.",
  },
  SUN_SHANGXIANG: {
    roleTitle: "궁요희 · 고속 연격 추격 궁수",
    loreDesc: "빠른 속도와 치명적인 연사로 적을 꿰뚫는 강동의 여걸. 선공과 추격 전법을 조합하면 1턴 폭딜이 압도적입니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["추격", "액티브"],
    bestTactics: ["일기당천", "적시의 행동"],
    buildTip: "일기당천 + 적시의 행동으로 빠른 속도 기반 선제 추격을 넣는 정석 빌드입니다.",
  },
  DIAO_CHAN: {
    roleTitle: "연환계 · 혼란 제어 책사",
    loreDesc: "적진의 내분을 유도해 적 스스로 무너지게 만드는 절세의 책략가. 혼란 액티브와 역공 지휘 전법과 찰떡입니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["액티브", "지휘"],
    bestTactics: ["연환 기책", "끝없는 대응"],
    buildTip: "연환 기책 + 끝없는 대응으로 적을 끊임없이 혼란에 빠뜨리는 제어 정석 빌드입니다.",
  },
  XIAHOU_DUN: {
    roleTitle: "맹안의 수호자 · 철벽 반격 탱커",
    loreDesc: "적의 공격을 몸으로 받아내며 강력한 반격을 되돌려주는 위나라의 철벽 장수. 수호+반격 쌍패시브가 정석입니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["패시브", "지휘"],
    bestTactics: ["선봉의 사수", "군자의 복수"],
    buildTip: "선봉의 사수 + 군자의 복수 조합으로 맞을수록 강해지는 반격 탱커 정석 빌드입니다.",
  },
  HUA_TUO: {
    roleTitle: "신의 · 전장 회복 및 상태이상 수호",
    loreDesc: "죽어가는 병사도 살려내는 당대 최고의 명의. 유지력 지휘 전법을 더해 개척 손실을 극단적으로 줄입니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["음양 조화", "제왕 어영진"],
    buildTip: "음양 조화 + 제왕 어영진으로 부대 생존력을 극대화하는 힐러 정석 빌드입니다.",
  },
  MA_CHAO: {
    roleTitle: "금마초 · 서량 철기 돌격수",
    loreDesc: "서량 철기의 선봉에서 적진을 유린하는 기병 명장. 추격 전법 2종으로 연쇄 돌파를 노립니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["추격", "액티브"],
    bestTactics: ["천군돌파", "결사 돌진"],
    buildTip: "천군돌파 + 결사 돌진으로 기병 돌격 화력을 극대화하는 정석 빌드입니다.",
  },
  GUO_JIA: {
    roleTitle: "귀재 · 선공 통찰 책사",
    loreDesc: "전장의 흐름을 꿰뚫어 아군 주장을 보호하고 기책을 퍼붓는 위나라 천재 모사.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["지휘", "액티브"],
    bestTactics: ["심연의 잠룡", "연환 기책"],
    buildTip: "심연의 잠룡 + 연환 기책으로 주장을 보좌하며 혼란 책략을 넣는 정석 빌드입니다.",
  },
  TAISHI_CI: {
    roleTitle: "신궁 · 연격 추격 스페셜리스트",
    loreDesc: "신출귀몰한 연사로 일반 공격을 두 번 퍼붓는 강동 명장. 추격 전법 2개와 최고의 시너지를 발휘합니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["추격", "패시브"],
    bestTactics: ["합비 돌격진", "일기당천"],
    buildTip: "합비 돌격진 + 일기당천 쌍추격이 태사자 연격의 정석 S+ 빌드입니다.",
  },
  ZHANG_JIAO: {
    roleTitle: "천공장군 · 황천 뇌화 화공 책사",
    loreDesc: "황건의 난을 일으킨 태평도의 교주. 연소와 뇌격을 결합해 적 전체를 제어하며 태우는 S1 핵심 지력 주연입니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["패시브", "액티브"],
    bestTactics: ["황천 뇌법", "맹렬한 화염"],
    buildTip: "황천 뇌법 + 맹렬한 화염으로 연소 2스택 폭발과 기절을 노리는 S1 화공 정석 빌드입니다.",
  },
  SUN_JIAN: {
    roleTitle: "강동 맹호 · 속공 파어 선봉장",
    loreDesc: "화웅을 격파하고 낙양에 가장 먼저 입성한 강동의 호랑이. 적 방어를 찢고 위협으로 선공을 장악합니다.",
    primaryScaling: "MIGHT",
    preferredCategories: ["액티브", "추격"],
    bestTactics: ["강동 맹호돌", "결사 돌진"],
    buildTip: "강동 맹호돌 + 결사 돌진으로 초반 3턴 내 적 전열을 돌파하는 속공 정석 빌드입니다.",
  },
  YUAN_SHAO: {
    roleTitle: "반동탁 연합맹주 · 사세삼공 화공 지휘관",
    loreDesc: "18로 제후를 이끈 명문가 맹주. 아군 전체 화력을 높이고 화살비로 연소 시동을 거는 지휘형 무장입니다.",
    primaryScaling: "INTELLECT",
    preferredCategories: ["지휘", "액티브"],
    bestTactics: ["사세 화공진", "적벽 동남풍"],
    buildTip: "사세 화공진 + 적벽 동남풍으로 2턴 연소 점화 후 광역 폭발을 터뜨리는 연합 화공 정석 빌드입니다.",
  },
  DONG_ZHUO: {
    roleTitle: "서량의 폭군 · 출혈 회복카운터 탱커",
    loreDesc: "낙양을 장악한 철혈의 지배자. 출혈로 적의 치유량을 35% 깎아 유지력 덱을 무력화합니다.",
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["폭정 철혈령", "난공불락"],
    buildTip: "폭정 철혈령 + 난공불락으로 유비·화타 유지력 덱을 카운터치는 철벽 탱커 빌드입니다.",
  },
};

/** 한글 받침 여부에 따라 자연스러운 주격 조사('은'/'는') 부착 */
function withTopicParticle(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "무장은";
  const lastCode = trimmed.charCodeAt(trimmed.length - 1);
  if (lastCode >= 0xac00 && lastCode <= 0xd7a3) {
    const hasBatchim = (lastCode - 0xac00) % 28 !== 0;
    return `${trimmed}${hasBatchim ? "은" : "는"}`;
  }
  return `${trimmed}은`;
}

/** 무장 코드(또는 능력치 폴백)에 따른 상세 프로필 + 정답 추천 조합 반환 */
export function getGeneralBuildProfile(general: GeneralEntity): GeneralBuildProfile {
  const known = GENERAL_PROFILES_BY_CODE[general.code];
  if (known) return known;

  const subject = withTopicParticle(general.name);
  if (general.intellect >= general.might && general.intellect >= 80) {
    return {
      roleTitle: "지력 책사 · 책략/혼란 주력",
      loreDesc: `${subject} 높은 지력을 바탕으로 책략 피해와 상태이상을 주도하는 모사형 무장입니다.`,
      primaryScaling: "INTELLECT",
      preferredCategories: ["지휘", "액티브"],
      bestTactics: ["황천 뇌법", "맹렬한 화염"],
      buildTip: "지력계 전법(황천 뇌법 · 맹렬한 화염 · 응시 후발계)을 2개 조합하면 최고의 효율이 나옵니다.",
    };
  }
  if (general.might >= 85) {
    return {
      roleTitle: "무력 맹장 · 돌파/추격 딜러",
      loreDesc: `${subject} 압도적인 무력으로 적 전열을 돌파하는 물리 공격 특화 무장입니다.`,
      primaryScaling: "MIGHT",
      preferredCategories: ["추격", "액티브"],
      bestTactics: ["천군돌파", "결사 돌진"],
      buildTip: "무력계 추격·액티브 전법(천군돌파 · 일기당천 · 결사 돌진)을 장착하세요.",
    };
  }
  return {
    roleTitle: "통솔 지휘관 · 수호/지원 주력",
    loreDesc: `${subject} 뛰어난 통솔력으로 아군 부대의 생존과 균형을 책임지는 지휘형 무장입니다.`,
    primaryScaling: "SUPPORT",
    preferredCategories: ["지휘", "패시브"],
    bestTactics: ["제왕 어영진", "선봉의 사수"],
    buildTip: "지휘·패시브 보조 전법(제왕 어영진 · 음양 조화 · 선봉의 사수)이 가장 잘 어울립니다.",
  };
}

export type BuildGrade = "S+" | "A" | "B" | "WARN";

export interface GeneralBuildEvaluation {
  readonly grade: BuildGrade;
  readonly label: string;
  readonly reason: string;
  readonly offenseMultiplier: number;
  readonly skillRateBonus: number;
  readonly mismatchedTactics: ReadonlyArray<string>;
}

/**
 * 무장의 주 계열(무력/지력/보조)과 장착된 보조 전법 2종의 궁합을 실시간 판정
 * - 정답 조합 2종 일치 → S+ (위력 +10%, 발동률 +5%)
 * - 정답 1종 포함 + 계열 일치 → A (위력 +5%, 발동률 +2%)
 * - 무력 무장에게 지력계 / 지력 무장에게 무력계 장착 → WARN 경고 (효율 -12%)
 */
export function evaluateGeneralTacticBuild(
  general: GeneralEntity,
  tactic1Name: string | null | undefined,
  tactic2Name: string | null | undefined
): GeneralBuildEvaluation {
  const profile = getGeneralBuildProfile(general);
  const equipped = [getTacticByName(tactic1Name), getTacticByName(tactic2Name)].filter(
    (t): t is NonNullable<typeof t> => Boolean(t)
  );

  if (equipped.length === 0) {
    return {
      grade: "B",
      label: "보조 전법 미장착",
      reason: `추천 정답 조합 [${profile.bestTactics[0]} + ${profile.bestTactics[1]}] 장착 시 S+ 시너지가 발동합니다.`,
      offenseMultiplier: 1.0,
      skillRateBonus: 0,
      mismatchedTactics: [],
    };
  }

  const mismatched: string[] = [];
  for (const t of equipped) {
    if (profile.primaryScaling === "MIGHT" && t.scaling === "INTELLECT") {
      mismatched.push(t.name);
    } else if (profile.primaryScaling === "INTELLECT" && t.scaling === "MIGHT") {
      mismatched.push(t.name);
    }
  }

  if (mismatched.length > 0) {
    return {
      grade: "WARN",
      label: "계열 불일치 경고 (-12%)",
      reason: `${profile.primaryScaling === "MIGHT" ? "무력형" : "지력형"} 무장에게 어울리지 않는 전법(${mismatched.join(", ")})이 장착되었습니다.`,
      offenseMultiplier: 0.88,
      skillRateBonus: -0.02,
      mismatchedTactics: mismatched,
    };
  }

  const bestSet = new Set(profile.bestTactics);
  const matchedBestCount = equipped.filter((t) => bestSet.has(t.name)).length;

  if (matchedBestCount >= 2 && equipped.length === 2 && equipped[0]?.name !== equipped[1]?.name) {
    return {
      grade: "S+",
      label: "S+ 정석 정답 조합 (+10% · 발동+5%)",
      reason: profile.buildTip,
      offenseMultiplier: 1.1,
      skillRateBonus: 0.05,
      mismatchedTactics: [],
    };
  }

  if (matchedBestCount >= 1) {
    return {
      grade: "A",
      label: "A 우수 궁합 (+5% · 발동+2%)",
      reason: `핵심 추천 전법이 장착되었습니다. [${profile.bestTactics.join(" + ")}] 완성 시 S+ 시너지!`,
      offenseMultiplier: 1.05,
      skillRateBonus: 0.02,
      mismatchedTactics: [],
    };
  }

  return {
    grade: "B",
    label: "B 계열 일치 (정상 효율)",
    reason: `계열이 일치합니다. 정석 조합 [${profile.bestTactics.join(" + ")}]을 맞추면 추가 보너스를 받습니다.`,
    offenseMultiplier: 1.0,
    skillRateBonus: 0,
    mismatchedTactics: [],
  };
}
