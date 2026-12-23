import type { GeneralEntity } from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";
import type {
  ReactionTriggerEvent,
  SkillTimingV3,
} from "./combat-v3-status-registry";
import type { CommonTacticIdV3 } from "./common-tactics-v3";
import type { StrategicLanePosition } from "./faction-lane-buff.service";
import type { ProtagonistKeystoneCode } from "./synergy-items-v3";

/**
 * 무장 30인 완전체 로스터 & 90종 각성 도략(A/B/C) 단일 스키마
 * - 정본 근거: 06_시너지_아이템과_무장_30인_3라인_매트릭스.md (3절 · 4절 · 6절)
 * - 구성: Part A 에이스 12인 + Part B 시너지 12인 + Part C 36속성 보충 6인 = 총 30인 (90종 도략)
 * - 상용 IP 금지선 준수: 감녕 고유스킬은 PosMul 독자명 '금범야습' 사용
 */

export type RosterTierV3 = "ACE" | "SYNERGY" | "FLEX";
export type AwakeningBranch = "A" | "B" | "C";

/** 태그 공명 6종 판정에 쓰이는 메커니즘 역할 태그 */
export type MechanismTagV3 =
  | "MARK_DELIVERY" // 표식 배달
  | "ELEMENTAL_DETONATOR" // 원소 폭파
  | "STREAK_CARRY" // 주력 연참 캐리
  | "BUFF_PROTECT" // 버프·보호
  | "SHIELD_TANK" // 방패·탱커
  | "SUPPORT_SUSTAIN" // 지원·유지
  | "DOT_CURSE" // DOT·저주
  | "STEALTH_EVADE" // 은신·회피
  | "STRIP_REFLECT" // 강탈·반사
  | "EXECUTOR"; // 처형

export interface GeneralStatsV3 {
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
}

export interface AwakeningDoctrineSpec {
  readonly branch: AwakeningBranch;
  readonly styleLabel: "정통·연참" | "촉매·카운터" | "규칙 파괴";
  readonly name: string;
  readonly summary: string;
}

export interface UniqueSkillV3Spec {
  readonly name: string;
  readonly timing: SkillTimingV3;
  readonly reactionEvent?: ReactionTriggerEvent;
  readonly summary: string;
}

export interface GeneralV3Spec {
  readonly code: string;
  readonly name: string;
  readonly tier: RosterTierV3;
  readonly cost: 4 | 5 | 6 | 7;
  readonly troopType: TroopType;
  readonly faction: GeneralEntity["faction"];
  readonly stats: GeneralStatsV3;
  readonly tags: readonly MechanismTagV3[];
  /** 06번 문서 6절 Phase 1 핵심 12인(4개 완성 덱) 여부 */
  readonly isPhase1Core: boolean;
  readonly uniqueSkill: UniqueSkillV3Spec;
  readonly awakenings: Readonly<Record<AwakeningBranch, AwakeningDoctrineSpec>>;
}

type RosterTuple = [
  code: string,
  name: string,
  tier: RosterTierV3,
  cost: 4 | 5 | 6 | 7,
  troopType: TroopType,
  faction: GeneralEntity["faction"],
  stats: readonly [number, number, number, number],
  tags: readonly MechanismTagV3[],
  isPhase1Core: boolean,
  skill: readonly [string, SkillTimingV3, string, ReactionTriggerEvent?],
  awA: readonly [string, string],
  awB: readonly [string, string],
  awC: readonly [string, string],
];

const RAW_ROSTER_30: readonly RosterTuple[] = [
  // ── Part A. 메인 에이스 12인 (6~7코스트) ──
  [
    "LU_BU", "여포", "ACE", 7, "CAVALRY", "QUN", [99, 32, 84, 96],
    ["STREAK_CARRY", "EXECUTOR"], true,
    ["무쌍난무", "PURSUIT", "평타 45% 연타, 치명 사출 시 추가 타격"],
    ["일기당천", "사출 시 추가 타격 턴당 2회 확장 + 부상병 20% 회수"],
    ["방천화극의 섬광", "연타 대신 모든 평타 필중+파쇄(회피·철벽 저격)"],
    ["광기의 혈전", "외부 치유 0%. 병력 10%↓마다 치명 피해 +18% & 광전 흡혈"],
  ],
  [
    "MA_CHAO", "마초", "ACE", 6, "CAVALRY", "SHU", [96, 48, 82, 94],
    ["STREAK_CARRY", "MARK_DELIVERY"], false,
    ["서량철기", "ACTIVE", "전열 파쇄, 선공 차이 비례 추가 딜"],
    ["선봉 돌파", "선공 증폭 상한 2배 + 적 처치 시 다음 턴 확정 선공"],
    ["모래바람 기습", "피해 -20% 대신 질풍+균열 동시 부여"],
    ["금마초의 각성", "선공의 50%를 통솔로 복사해 초반 3턴 보강 탱딜 전환"],
  ],
  [
    "ZHAO_YUN", "조운", "ACE", 6, "SPEAR", "SHU", [95, 76, 91, 92],
    ["STEALTH_EVADE", "STREAK_CARRY"], false,
    ["칠진칠출", "REACTION", "상시 불굴+회피 25%, 회피 시 반격+균열", "ON_ALLY_EVADE"],
    ["단기필마", "회피 반격 치명타 시 연타 1회 추가 + 연전 즉시 점화"],
    ["청강검의 일섬", "반격 시 적 버프 1개 삭제 + 전격 부여(감전연쇄 촉매)"],
    ["장판파의 수호", "회피 0% 포기 대신 아군 전체 피해분담 + 매 턴 철벽 1스택"],
  ],
  [
    "GUAN_YU", "관우", "ACE", 7, "SPEAR", "SHU", [97, 78, 94, 84],
    ["EXECUTOR", "STREAK_CARRY", "MARK_DELIVERY"], true,
    ["위진화하", "ACTIVE", "적 2인 수침+강타, 병력 30%↓ 즉시 처형"],
    ["청룡 연참", "처형 성공 시 부상병 35% 회수 + 다음 전투 첫 턴 확정 치명"],
    ["수공 칠군", "처형 제거, 대신 적 전체 수침+침묵(법사 봉쇄·감전 세팅)"],
    ["거인 도살자", "상대가 천하무쌍이거나 병력이 더 많으면 피해 2배 + 치유봉쇄"],
  ],
  [
    "DIAN_WEI", "전위", "ACE", 6, "SHIELD", "WEI", [94, 35, 92, 62],
    ["SHIELD_TANK", "BUFF_PROTECT"], true,
    ["악래의 호위", "REACTION", "주장 대신 피격(도발+분담), 반격+보강", "ON_TAKE_DAMAGE"],
    ["불사의 호위", "피격 반격 시 출혈 2스택, 5스택 적은 즉시 균열 폭발"],
    ["쌍철극 투척", "호위 대신 적 무력 최고 1인에게 도발+무장해제 저격"],
    ["자폭의 철갑", "보강 포기 대신 자신이 잃은 병력의 45%를 고정피해로 전체 반사"],
  ],
  [
    "SIMA_YI", "사마의", "ACE", 7, "SHIELD", "WEI", [60, 98, 93, 70],
    ["SHIELD_TANK", "STREAK_CARRY"], true,
    ["낭고지상", "COMMAND", "1~3턴 철벽+보강, 4턴부터 병력 비례 압도"],
    ["사마의의 인내", "4턴 이후 압도 피해 매 턴 15%씩 복리 증가"],
    ["은인자중의 덫", "1~3턴 방어 중 아군 피격 시 적에게 노화+취약 각인"],
    ["속전속결의 낭고", "방어 포기, 1턴부터 최대 병력 비례 압도 시전(매 턴 자해 반동)"],
  ],
  [
    "LIU_BEI", "유비", "ACE", 6, "SHIELD", "SHU", [74, 80, 88, 72],
    ["SUPPORT_SUSTAIN", "BUFF_PROTECT"], false,
    ["인덕의 군주", "COMMAND", "매 턴 회복+정화, 성공 시 광전 흡혈"],
    ["도원결의", "정화 성공 시 아군 전체에 광전 흡혈+1턴 불굴 확산"],
    ["백성의 눈물", "회복 -30% 대신 정화한 디버프를 적 무작위 1인에게 역전송"],
    ["난세의 효웅", "회복 불가. 매 턴 아군 피해 +25% + 적 사출 시 전원 부상병 30% 회수"],
  ],
  [
    "FA_ZHENG", "법정", "ACE", 5, "ARCHER", "SHU", [45, 94, 72, 80],
    ["STRIP_REFLECT", "DOT_CURSE"], true,
    ["이아치아", "REACTION", "적 버프 3개↑ 시 강탈, 첫 저주 적 주장 반사", "ON_ENEMY_BUFF_3"],
    ["복수의 화신", "강탈 버프 지속 초기화 + 아군 주장에게 2배 효율 이식"],
    ["독사의 눈", "강탈 발동 시 적 전체 치유봉쇄+허약 부여"],
    ["거울의 전장", "버프 강탈 제거, 적이 건 비제어 표식까지 전부 복사해 역반사"],
  ],
  [
    "ZHOU_YU", "주유", "ACE", 7, "ARCHER", "WU", [72, 97, 90, 88],
    ["ELEMENTAL_DETONATOR", "MARK_DELIVERY"], true,
    ["신화계", "ACTIVE", "적 전체 화기+화상 2스택, 질풍 시 화염폭풍"],
    ["적벽의 업화", "화염폭풍 시 공성 NPC·방패 피해 +50% & 연참 스택 2배"],
    ["용광로의 책략", "화기+균열 동시 부여해 즉시 갑옷용해(저항 음수) 발동"],
    ["미주랑의 지휘", "직접 딜 -40%, 대신 아군 물리 피해 50%를 화공(책략)으로 전환"],
  ],
  [
    "LU_XUN", "육손", "ACE", 6, "ARCHER", "WU", [68, 96, 86, 85],
    ["MARK_DELIVERY", "ELEMENTAL_DETONATOR"], true,
    ["화소연영", "REACTION", "화상 피격 시 인접 화기 전이, 3스택↑ 침묵", "ON_ENEMY_BURN_HIT"],
    ["이릉의 대화재", "화상 전이 시 스택이 줄지 않고 +1 증가(광역 소각 연참)"],
    ["연기의 장막", "화기 적에게 수침을 얹어 증발안개 유발(회피↑)"],
    ["서생의 필살", "화상 DOT를 아군 평타가 닿을 때마다 즉시 1틱씩 강제 격발"],
  ],
  [
    "ZHUGE_LIANG", "제갈량", "ACE", 7, "ARCHER", "SHU", [42, 99, 92, 86],
    ["MARK_DELIVERY", "ELEMENTAL_DETONATOR"], false,
    ["신기묘산", "REACTION", "적 액티브 40% 방해(노화) + 질풍/전격", "ON_ENEMY_BUFF_3"],
    ["팔진도의 압박", "방해 성공 시 지력 비례 고정피해 + 자신의 쿨타임 초기화"],
    ["동남풍과 뇌전", "방해 제거, 매 턴 확정 질풍+전격 교차 부여(뇌전소용돌이)"],
    ["천기의 역설", "지력 40%를 치명타 확률로 전환, 치명 시 방어 무시 번개 연쇄(CoC)"],
  ],
  [
    "JIA_XU", "가후", "ACE", 6, "ARCHER", "WEI", [46, 96, 78, 82],
    ["DOT_CURSE", "ELEMENTAL_DETONATOR"], false,
    ["완성의 독계", "ACTIVE", "적 2인 혼란+맹독, 디버프 적에 치유봉쇄"],
    ["난세의 독사", "혼란 적이 아군 타격 시 피해 2배 + 중독 2스택 자동 전염"],
    ["부패의 촉매", "혼란 제거, 적 2인 맹독+균열 부여해 즉시 부패폭발 트리거"],
    ["자독의 대가", "아군에게도 약한 중독 자해 대신 중독 아군 전원 불굴+피해 +35%"],
  ],

  // ── Part B. 시너지 전용 무장 12인 (4~5코스트) ──
  [
    "HUANG_GAI", "황개", "SYNERGY", 5, "SHIELD", "WU", [82, 68, 86, 74],
    ["MARK_DELIVERY", "SHIELD_TANK"], true,
    ["고육지계", "REACTION", "피격·자해 시 적 전체 화기+화상 1스택", "ON_TAKE_DAMAGE"],
    ["화선 돌격", "피격 시 화상 2스택 + 공성 성벽 피해 +35%"],
    ["적벽의 바람", "자해 시 화기+질풍 동시 배달(즉시 화염폭풍)"],
    ["노장의 헌신", "자해 피해량의 120%만큼 아군 주장 부상병 즉시 회복"],
  ],
  [
    "ZHANG_JIAO", "장각", "SYNERGY", 5, "ARCHER", "QUN", [40, 92, 70, 78],
    ["MARK_DELIVERY", "DOT_CURSE"], false,
    ["태평요술", "COMMAND", "매 턴 적 2인 전격+요술(치명-15%)"],
    ["창천이사", "전격+수침 동시 부여(감전연쇄 자동 시동)"],
    ["황천당립", "요술 수치 2배(-30%)로 적 CoC·치명 덱 완전 봉쇄"],
    ["태평도의 은총", "아군이 번개·전격 피해를 입힐 때마다 피해의 30% 흡혈"],
  ],
  [
    "XU_SHU", "서서", "SYNERGY", 5, "CAVALRY", "SHU", [65, 91, 78, 93],
    ["MARK_DELIVERY", "BUFF_PROTECT"], false,
    ["지모의 선봉", "ACTIVE", "초고속 질풍+균열, 주장 액티브 +15%"],
    ["신속 진격", "1턴 확정 선공 + 아군 주장 첫 스킬 피해 +25%"],
    ["파진 책략", "균열에 화기 추가 배달(즉시 갑옷용해)"],
    ["어머니의 부름", "자신 피해 0 대신 2턴에 아군 주장 즉시 추가 행동 1회"],
  ],
  [
    "DIAO_CHAN", "초선", "SYNERGY", 4, "ARCHER", "QUN", [28, 84, 52, 90],
    ["BUFF_PROTECT", "DOT_CURSE"], true,
    ["연환계", "ACTIVE", "적 주장 취약+혼란, 아군 주장 치명 +20%"],
    ["경국지색", "혼란 발동 시 아군 주장이 대상에게 즉시 추격 1회"],
    ["미인계", "적 주장의 통솔 30%를 아군 주장 무력으로 이전"],
    ["무쌍의 연인", "여포·동탁·주인공 동반 시 연참 스택 2배 누적"],
  ],
  [
    "GUO_JIA", "곽가", "SYNERGY", 5, "CAVALRY", "WEI", [32, 96, 68, 88],
    ["BUFF_PROTECT", "SUPPORT_SUSTAIN"], true,
    ["십승십패", "COMMAND", "1~2턴 아군 주장 불굴+필중+피감 30%"],
    ["귀재의 유산", "보호 효과 3턴 연장 + 연타 확률 +20% 추가"],
    ["역전의 계책", "아군 주장이 제어를 막을 때마다 적에게 고정피해 반격"],
    ["단명의 불꽃", "3턴 종료 시 자신 강제 퇴각 대신 주장 공격력 +50% 영구 부여"],
  ],
  [
    "CHEN_GONG", "진궁", "SYNERGY", 4, "ARCHER", "QUN", [45, 89, 72, 84],
    ["MARK_DELIVERY", "BUFF_PROTECT"], false,
    ["지모의 협공", "REACTION", "주장 평타·추격 시 55% 파쇄 화살 협공", "ON_ENEMY_MULTI_STRIKE"],
    ["연쇄 사격", "협공 시 출혈 2스택 추가 + 협공 확률 75%"],
    ["철벽 분쇄", "협공으로 철벽 파괴 시 갑옷용해 자동 유발"],
    ["기습 합공", "협공 화살이 주장의 치명타로 판정(CoC·연참 트리거 연동)"],
  ],
  [
    "HUA_TUO", "화타", "SYNERGY", 5, "SHIELD", "QUN", [30, 90, 82, 76],
    ["SUPPORT_SUSTAIN", "BUFF_PROTECT"], false,
    ["청낭서", "COMMAND", "매 턴 전체 정화+회복+첫 피격 보강"],
    ["마비산", "정화 성공 시 해당 아군 1턴 불굴 + 부상병 추가 회수"],
    ["신의의 축복", "초과 회복량을 보강 보호막으로 전환(압도 시너지)"],
    ["금단의 의술", "적 치유봉쇄를 무시하고 회복량의 50% 강제 적용"],
  ],
  [
    "ZHOU_TAI", "주태", "SYNERGY", 5, "SHIELD", "WU", [88, 45, 93, 64],
    ["SHIELD_TANK", "BUFF_PROTECT"], false,
    ["불굴의 호위", "COMMAND", "주장 피해 60% 흡수, 피격 시 주장 딜↑"],
    ["십이창의 생존", "전투당 1회 사망 방지(병력 1 생존) + 즉시 철벽 2스택"],
    ["가시 호위", "자신이 대신 흡수한 피해의 35%를 적에게 반사"],
    ["혈맹의 수호", "주장에게 상시 광전 흡혈 부여 + 자신의 통솔 20% 공유"],
  ],
  [
    "LU_SU", "노숙", "SYNERGY", 5, "SHIELD", "WU", [55, 91, 85, 72],
    ["SUPPORT_SUSTAIN", "BUFF_PROTECT"], true,
    ["동맹의 보급", "COMMAND", "2턴마다 지력/통솔 25% 주장 이전+보급"],
    ["대도독의 지원", "스탯 이전 40% 증폭 + 보급량 +30%"],
    ["강동의 방패", "스탯 이전 대상에게 매 2턴 철벽 2스택 부여"],
    ["군량 총동원", "스탯 이전 제거, 매 턴 아군 전체 액티브 쿨타임 1턴 단축"],
  ],
  [
    "ZUO_CI", "좌자", "SYNERGY", 5, "ARCHER", "QUN", [35, 93, 74, 80],
    ["STEALTH_EVADE", "MARK_DELIVERY"], false,
    ["둔갑천서", "COMMAND", "1~2턴 전체 회피+25%, 적 전열 수침"],
    ["신선의 술법", "아군 회피 성공 시 시전자 부상병 10% 즉시 회수"],
    ["기문둔갑", "수침 적에게 화기 얹어 증발안개 자동 유발"],
    ["환영 반사", "아군이 공격을 회피할 때마다 공격자에게 혼란 1턴 반사"],
  ],
  [
    "CHENG_YU", "정욱", "SYNERGY", 5, "ARCHER", "WEI", [50, 92, 78, 79],
    ["DOT_CURSE", "EXECUTOR"], false,
    ["십면매복", "ACTIVE", "디버프 적 전원 치유봉쇄+고정피해"],
    ["독수의 계", "대상에게 중독 2스택 추가(부패폭발 연계)"],
    ["매복 파쇄", "대상의 보강/철벽 전부 삭제 후 고정피해"],
    ["역치유의 덫", "적이 회복할 때마다 회복량의 70%만큼 고정피해 반격(반응)"],
  ],
  [
    "ZHANG_CHUNHUA", "장춘화", "SYNERGY", 4, "ARCHER", "WEI", [42, 88, 68, 89],
    ["STRIP_REFLECT", "DOT_CURSE"], true,
    ["냉혈한 결단", "ACTIVE", "적 2인 무/지 20% 강탈해 주장 이전+허약"],
    ["선제 제압", "강탈 수치 30% + 대상 침묵 1턴 추가"],
    ["거인 절단", "상대가 천하무쌍이면 스탯 2배 강탈 + 치유봉쇄"],
    ["냉혈 폭발", "강탈한 스탯 합계만큼 적 주장에게 즉시 고정피해 타격"],
  ],

  // ── Part C. 36속성 빈칸 보충 무장 6인 ──
  [
    "GAN_NING", "감녕", "FLEX", 6, "CAVALRY", "WU", [95, 44, 79, 95],
    ["STEALTH_EVADE", "EXECUTOR"], false,
    ["금범야습", "PASSIVE", "1~2턴 은신+치명 +30%, 후열 지력 최고 저격"],
    ["금범적의 급습", "후열 저격으로 처치 시 은신 1턴 재발동 + 부상병 25% 회수"],
    ["야습의 공포", "후열 저격 시 침묵+균열 동시 부여(법사 덱 1턴 컷)"],
    ["배수의 금범", "은신 포기 대신 자신의 치명타 확률 초과분을 전부 고정피해로 전환"],
  ],
  [
    "ZHANG_FEI", "장비", "FLEX", 6, "SPEAR", "SHU", [98, 38, 89, 86],
    ["MARK_DELIVERY", "STREAK_CARRY"], false,
    ["연인포효", "ACTIVE", "적 전열 파쇄+기절+균열(중복 시 갑옷용해)"],
    ["장판교의 호통", "기절 적에게 추가 강타 + 적 처치 시 전체 허약"],
    ["파갑의 창", "균열 대신 화기+균열 동시 부여(1턴 갑옷용해 확정)"],
    ["취권의 맹장", "매 턴 자신에게 혼란 면역 대신 방어 -20%, 최종 피해 +45%"],
  ],
  [
    "WEI_YAN", "위연", "FLEX", 5, "CAVALRY", "SHU", [93, 46, 82, 88],
    ["DOT_CURSE", "STREAK_CARRY"], false,
    ["광골의 혈참", "PURSUIT", "평타·추격 출혈 2스택, 출혈 적에 광전 흡혈"],
    ["반골의 연참", "출혈 5스택 적 처치 시 인접 적에게 출혈 3스택 전염"],
    ["혈흔 추적", "출혈 보유 적에게 치유봉쇄+필중 상시 적용"],
    ["자혈 광폭", "자신도 매 턴 출혈 1스택 자해 대신 최종 피해 +35% & 불굴"],
  ],
  [
    "CAO_CAO", "조조", "FLEX", 7, "SHIELD", "WEI", [76, 95, 96, 82],
    ["SHIELD_TANK", "BUFF_PROTECT"], false,
    ["난세의 간웅", "COMMAND", "1~3턴 적 전체 무장해제(45%)+아군 딜+18%+분담"],
    ["위무제의 패도", "아군 전체 피해 +25% & 매 턴 아군 중 1인 철벽 부여"],
    ["속공 봉쇄령", "무장해제 확률 65% + 노화 동시 부여(연타·준비 동시 컷)"],
    ["천하의 패권", "아군 전체 피해 증폭을 자신에게 몰아주고 통솔 비례 압도 딜러 전환"],
  ],
  [
    "LI_RU", "이유", "FLEX", 5, "ARCHER", "QUN", [38, 94, 72, 84],
    ["DOT_CURSE", "MARK_DELIVERY"], false,
    ["짐독의 계략", "ACTIVE", "적 2인 맹독+중독 2스택+화상 1스택"],
    ["낙양 소각", "중독+화상 동시 보유 적에게 턴 종료 시 2배 추가 정산"],
    ["역병 확산", "맹독+균열 보유 시 즉시 부패폭발 + 치유봉쇄"],
    ["독화 전환", "적에게 쌓인 모든 화상 스택을 중독으로 합산 변환해 정화 난이도 폭증"],
  ],
  [
    "PANG_TONG", "방통", "FLEX", 6, "ARCHER", "SHU", [40, 97, 78, 81],
    ["ELEMENTAL_DETONATOR", "MARK_DELIVERY"], false,
    ["연환뇌격", "ACTIVE", "적 전체 피해전달(30%)+수침/전격 시 감전연쇄"],
    ["봉추의 연환", "피해전달 비율 45% + 감전연쇄로 적 사출 시 쿨타임 초기화"],
    ["뇌전의 사슬", "매 턴 적 2인에게 전격+질풍 부여(뇌전소용돌이)"],
    ["자폭 연환", "아군 1인에게도 사슬을 연결해 아군이 입은 피해의 50%를 적 전체에 전이"],
  ],
];

export const ROSTER_30_GENERALS_V3: ReadonlyArray<GeneralV3Spec> = RAW_ROSTER_30.map(
  ([
    code, name, tier, cost, troopType, faction,
    [might, intellect, leadership, speed],
    tags, isPhase1Core,
    [skillName, timing, skillSummary, reactionEvent],
    [aName, aSum], [bName, bSum], [cName, cSum],
  ]) => ({
    code,
    name,
    tier,
    cost,
    troopType,
    faction,
    stats: { might, intellect, leadership, speed },
    tags,
    isPhase1Core,
    uniqueSkill: {
      name: skillName,
      timing,
      ...(reactionEvent ? { reactionEvent } : {}),
      summary: skillSummary,
    },
    awakenings: {
      A: { branch: "A", styleLabel: "정통·연참", name: aName, summary: aSum },
      B: { branch: "B", styleLabel: "촉매·카운터", name: bName, summary: bSum },
      C: { branch: "C", styleLabel: "규칙 파괴", name: cName, summary: cSum },
    },
  })
);

const GENERAL_V3_BY_CODE: ReadonlyMap<string, GeneralV3Spec> = new Map(
  ROSTER_30_GENERALS_V3.map((g) => [g.code, g])
);

export function getGeneralV3ByCode(code: string | null | undefined): GeneralV3Spec | null {
  if (!code) return null;
  return GENERAL_V3_BY_CODE.get(code) ?? null;
}

export function getAwakeningSpecV3(
  generalCode: string,
  branch: AwakeningBranch
): AwakeningDoctrineSpec | null {
  return getGeneralV3ByCode(generalCode)?.awakenings[branch] ?? null;
}

export function countAllAwakeningDoctrines(): number {
  return ROSTER_30_GENERALS_V3.reduce(
    (acc, g) => acc + Object.keys(g.awakenings).length,
    0
  );
}

/** 만능 조커 주인공 1인(5코스트 고정) 동적 스펙 생성기 */
export function createProtagonistV3Spec(
  keystone: ProtagonistKeystoneCode,
  troopType: TroopType = "CAVALRY"
): GeneralV3Spec {
  const tagsByKeystone: Record<ProtagonistKeystoneCode, readonly MechanismTagV3[]> = {
    BLOOD_PACT: ["STREAK_CARRY", "EXECUTOR"],
    GLASS_CANNON_COC: ["STREAK_CARRY", "ELEMENTAL_DETONATOR"],
    MASTER_OF_REVERSAL: ["SHIELD_TANK", "BUFF_PROTECT"],
    ELEMENTAL_DETONATOR: ["ELEMENTAL_DETONATOR", "MARK_DELIVERY"],
  };
  return {
    code: "PROTAGONIST",
    name: "주인공",
    tier: "SYNERGY",
    cost: 5,
    troopType,
    faction: "QUN",
    stats: { might: 88, intellect: 88, leadership: 88, speed: 88 },
    tags: tagsByKeystone[keystone],
    isPhase1Core: true,
    uniqueSkill: {
      name: "천명 조립",
      timing: "PASSIVE",
      summary: "5코스트 만능 조커: 6슬롯 PoE 장비와 4대 키스톤으로 부대 빈칸을 자유 조립",
    },
    awakenings: {
      A: { branch: "A", styleLabel: "정통·연참", name: "천명 연참", summary: "적 처치 시 부상병 20% 회수" },
      B: { branch: "B", styleLabel: "촉매·카운터", name: "천명 촉매", summary: "매 턴 적 전열에 랜덤 비제어 표식 1종 부여" },
      C: { branch: "C", styleLabel: "규칙 파괴", name: "천명 반전", summary: "장착 키스톤 효과 증폭" },
    },
  };
}

export interface Phase1DeckPresetMember {
  readonly generalCode: string;
  readonly awakening: AwakeningBranch;
  readonly itemCodes: readonly string[];
  /** 07번 정본 3절: 무장당 공용 일반전법 2슬롯 (3인×3전법 = 총 9전법) */
  readonly commonTacticIds: readonly [CommonTacticIdV3, CommonTacticIdV3];
}

export interface Phase1DeckPreset {
  readonly id: "TOP_IRON_WALL" | "MID_FIRE_STORM" | "FLEX1_LUBU_BLITZ" | "FLEX2_GIANT_SLAYER";
  readonly name: string;
  readonly lanePosition: StrategicLanePosition;
  readonly troopType: TroopType;
  readonly members: readonly Phase1DeckPresetMember[];
}

/** 06번·07번 정본 Phase 1 핵심 4대 완성 덱(12인 · 핵심 아이템 8종 · 9전법 기본 프리셋) */
export const PHASE1_FOUR_DECK_PRESETS: Readonly<
  Record<Phase1DeckPreset["id"], Phase1DeckPreset>
> = {
  TOP_IRON_WALL: {
    id: "TOP_IRON_WALL",
    name: "탑 · 철벽 압도 덱",
    lanePosition: "TOP",
    troopType: "SHIELD",
    members: [
      { generalCode: "SIMA_YI", awakening: "A", itemCodes: ["CLEAR_HAIRPIN"], commonTacticIds: ["MOUNTAIN_CRUSH", "BLOOD_SYPHON_CMD"] },
      { generalCode: "DIAN_WEI", awakening: "A", itemCodes: ["THORN_IRON_ARMOR"], commonTacticIds: ["GUARDIAN_VOW", "IRON_MAIDEN_AURA"] },
      { generalCode: "LU_SU", awakening: "B", itemCodes: ["CLEAR_HAIRPIN"], commonTacticIds: ["IRON_FORTRESS", "DISARM_DECREE"] },
    ],
  },
  MID_FIRE_STORM: {
    id: "MID_FIRE_STORM",
    name: "미드 · 적벽 화염폭풍 덱",
    lanePosition: "MID",
    troopType: "ARCHER",
    members: [
      { generalCode: "ZHOU_YU", awakening: "A", itemCodes: ["CHIBI_FIRE_TALISMAN"], commonTacticIds: ["FIRE_WIND_CHAIN", "TRUE_DAMAGE_PIERCE"] },
      { generalCode: "LU_XUN", awakening: "A", itemCodes: ["GALE_FEATHER"], commonTacticIds: ["SILENCE_SEAL", "ANTI_HEAL_TRAP"] },
      { generalCode: "HUANG_GAI", awakening: "B", itemCodes: ["CHIBI_FIRE_TALISMAN"], commonTacticIds: ["IRON_FORTRESS", "GUARDIAN_VOW"] },
    ],
  },
  FLEX1_LUBU_BLITZ: {
    id: "FLEX1_LUBU_BLITZ",
    name: "전략1 · 여포 초고속 연참 덱",
    lanePosition: "FLEX_ROAM",
    troopType: "CAVALRY",
    members: [
      { generalCode: "LU_BU", awakening: "A", itemCodes: ["FRENZY_TWIN_BLADES", "STREAK_BANNER"], commonTacticIds: ["CHAIN_ASSAULT", "BLOOD_STREAK_ENGINE"] },
      { generalCode: "GUO_JIA", awakening: "A", itemCodes: ["STREAK_BANNER"], commonTacticIds: ["STRATEGIST_BOOST", "ARMOR_BREAKER_FOLLOW"] },
      { generalCode: "DIAO_CHAN", awakening: "C", itemCodes: ["GALE_FEATHER"], commonTacticIds: ["CUT_SUPPLY_LINE", "PURE_CLEANSE"] },
    ],
  },
  FLEX2_GIANT_SLAYER: {
    id: "FLEX2_GIANT_SLAYER",
    name: "전략2 · 천하무쌍 절단 덱",
    lanePosition: "FLEX_ANTI_META",
    troopType: "SPEAR",
    members: [
      { generalCode: "GUAN_YU", awakening: "C", itemCodes: ["ARMOR_BREAKER_AWL", "GIANT_HUNTER_MARK"], commonTacticIds: ["TRUE_STRIKE_SLASH", "GIANT_SLAYER_OATH"] },
      { generalCode: "FA_ZHENG", awakening: "A", itemCodes: ["GIANT_HUNTER_MARK"], commonTacticIds: ["BUFF_SIPHON_REACT", "ANTI_HEAL_TRAP"] },
      { generalCode: "ZHANG_CHUNHUA", awakening: "B", itemCodes: ["CLEAR_HAIRPIN"], commonTacticIds: ["DISARM_DECREE", "CUT_SUPPLY_LINE"] },
    ],
  },
};
