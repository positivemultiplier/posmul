import type { BuildingKey, ResourceValues } from "../value-objects/resource-bundle";
import type { TroopType } from "../value-objects/troop-type";
import type { FormationType } from "../services/synergy-and-formation";
import type { CombatV3Result } from "../services/combat-v3-simulator";

export type TerrainType =
  | "PLAIN"
  | "FARM"
  | "FOREST"
  | "IRON"
  | "QUARRY"
  | "MOUNTAIN"
  | "RIVER"
  | "CITY"
  | "PASS";

export type ResourceKind = "FOOD" | "WOOD" | "IRON" | "STONE" | "GOLD";
export type CityStatus = "LOCKED" | "OPEN" | "HOLDING" | "DONATED";
export type MarchActionType = "OCCUPY" | "SIEGE" | "REINFORCE" | "RETURN" | "REMATCH";
export type BattleOutcome = "VICTORY" | "DEFEAT" | "DRAW";
export type TileBuildingType = "NONE" | "FORT" | "TUNTIAN" | "WATCHTOWER" | "BARRICADE";
export type PolicyCode = "FARM_ARMY" | "STRONG_ARMY" | "FORTIFY" | "EXPEDITION";
export type EquipmentSlot = "WEAPON" | "MOUNT" | "BOOK";
export type StatusEffectCode =
  | "BURN"
  | "BLEED"
  | "SHIELD"
  | "DISARM"
  | "SILENCE"
  | "STUN"
  | "CONFUSE"
  | "INTIMIDATE"
  | "WEAKEN"
  | "DOUBLE_STRIKE"
  | "PIERCE"
  | "CLEANSE"
  | "REGEN";
export type AiTier = "L1_EMPIRE" | "L2_WARLORD" | "L3_GIMMICK";
export type ChatChannel = "WORLD" | "ALLIANCE" | "SYSTEM";
export type OfficerRole = "FOOD" | "WOOD" | "IRON" | "STONE" | "RECRUIT" | "TAX";
export type AllianceTechKey = "production" | "march_speed" | "siege" | "territory";
export type BookmarkKind = "ALLY" | "ENEMY" | "RESOURCE" | "RALLY";
export type AcademyTechKey = "farming" | "warehouse" | "command" | "offense" | "defense" | "medicine";
export type DiplomacyStance = "ALLY" | "NAP" | "WAR" | "NEUTRAL";

export interface MailItemEntity {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly gold?: number;
  readonly food?: number;
  readonly wood?: number;
  readonly iron?: number;
  readonly stone?: number;
  readonly tacticPoints?: number;
  readonly troops?: number;
  readonly claimed: boolean;
  readonly createdAt: string;
}

export interface ScoutReportEntry {
  readonly troopType: TroopType;
  readonly defenderName: string;
  readonly garrisonPower: number;
  readonly counterTroop: TroopType;
  readonly scoutedAt: string;
}

export interface MapBookmark {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly label: string;
  readonly kind: BookmarkKind;
}

export interface PlayerEquipmentEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly playerId: string;
  readonly itemCode: string;
  readonly slot: EquipmentSlot;
  readonly rarity: number;
  readonly enhanceLevel?: number;
  readonly equippedPgId: string | null;
  readonly obtainedFrom: string;
}

export interface SeasonConfig {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly status: "PREPARING" | "ACTIVE" | "ENDED";
  readonly mapSize: number;
  readonly speedMultiplier: number;
  readonly holdDurationSeconds: number;
  readonly nightShieldStartHour: number;
  readonly nightShieldEndHour: number;
  readonly newbieShieldHours: number;
  readonly seasonNumber?: number;
  readonly accumulatedGameSeconds?: number;
  readonly speedChangedAt?: string;
  readonly isTestSandbox?: boolean;
  readonly activeUserOverride?: number | null;
}

export interface PlayerEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly userId: string | null;
  readonly nickname: string;
  readonly factionType: "USER" | "AI";
  readonly aiTier?: AiTier | null;
  readonly allianceId: string | null;
  readonly colorHex: string;
  readonly homeQ: number;
  readonly homeR: number;
  readonly resources: ResourceValues;
  readonly hourlyRates: ResourceValues;
  readonly storageCap: number;
  readonly reserveTroops: number;
  readonly maxReserveTroops: number;
  readonly woundedTroops: number;
  readonly fameMaxTiles: number;
  readonly buildings: Record<BuildingKey, number>;
  readonly gachaPityCount: number;
  readonly claimedQuests: string[];
  readonly claimedChronicles?: string[];
  readonly lastFreeSummonAt: string | null;
  readonly policyCode: PolicyCode;
  readonly lastExpeditionAt: string | null;
  readonly tacticPoints: number;
  readonly autoRecruit?: boolean;
  readonly autoHeal?: boolean;
  readonly autoAbandonLowest?: boolean;
  readonly maxRoads?: number;
  readonly officers?: Partial<Record<OfficerRole, string>>;
  readonly dailyTaxCount?: number;
  readonly lastTaxDate?: string | null;
  readonly scoutedTiles?: Record<string, ScoutReportEntry>;
  readonly bookmarks?: ReadonlyArray<MapBookmark>;
  readonly peaceShieldUntil?: string | null;
  readonly checkinStreak?: number;
  readonly lastCheckinDate?: string | null;
  readonly academyTech?: Record<AcademyTechKey, number>;
  readonly meritPoints?: number;
  readonly emergencyDraftCount?: number;
  readonly lastDraftDate?: string | null;
  readonly mailbox?: ReadonlyArray<MailItemEntity>;
  readonly lastSyncedAt: string;
  readonly lastSyncedGameSeconds?: number;
  readonly newbieShieldUntil: string;
  /** 멀티플레이 #4 · #19: DB 저장 라운지 세력·역할·스타터·다음시즌 사전등록 */
  readonly loungeFaction?: "WEI" | "SHU" | "WU" | null;
  readonly loungeRole?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
  readonly starterGeneralCode?: string | null;
  readonly nextSeasonPreregistered?: boolean;
  /** #4 비공개 테스트 시즌방 코드 · #5 마지막 접속 시각 ISO */
  readonly roomCode?: string | null;
  readonly lastSeenAt?: string | null;
  /** 천하결전식 내성 토지 DB 영속 상태 (buildings_json.inner_land) */
  readonly innerLand?: {
    readonly levels: Record<string, number>;
    readonly types?: Record<string, string>;
    readonly tuntianUsed: number;
    readonly tuntianDayKey: string;
  } | null;
  /** 천하결전식 무장 병법 3슬롯 DB 영속 상태 (buildings_json.bingfa_by_pg) */
  readonly bingfaByPg?: Readonly<Record<string, PlayerGeneralBingfaRecord>> | null;
  /** MOD-09: 예약 공성 & 부대/징병 위탁 DB 영속 상태 (buildings_json.siege_delegation) */
  readonly siegeDelegation?: PlayerSiegeDelegationState | null;
  /** MOD-09: 동맹 성지 6칸 천도 · 봉읍 · 녹와 기부 DB 영속 상태 (buildings_json.fief_relocation) */
  readonly fiefRelocation?: PlayerFiefRelocationState | null;
  /** MOD-10: 도적 토벌 6회 누적 DB 영속 상태 (buildings_json.bandit_subjugation) */
  readonly banditSubjugation?: PlayerBanditSubjugationState | null;
  /** MOD-10: 6대 직업 전장 스킬 쿨타임 DB 영속 상태 (buildings_json.profession_state) */
  readonly professionServerState?: PlayerProfessionServerState | null;
  /** MOD-11: 동맹 일일 봉록 · 성지 점령 보상 수령 DB 영속 상태 (buildings_json.alliance_benefits) */
  readonly allianceBenefits?: PlayerAllianceBenefitsState | null;
  /** MOD-12: 주성 이전(부지 건설·천도) & 재기(36h 정돈) DB 영속 상태 (buildings_json.relocation_state) */
  readonly relocationState?: PlayerRelocationServerState | null;
  /** MOD-12: 6대 직업 선택 DB 영속 상태 (buildings_json.profession_id) */
  readonly professionId?: string | null;
  /** MOD-12: 개인 계책 5종 일일 횟수 DB 영속 상태 (buildings_json.personal_stratagems) */
  readonly personalStratagems?: PlayerPersonalStratagemsState | null;
  /** MOD-13: 동맹 계책 4종 쿨타임 · 활성 효과 DB 영속 상태 (buildings_json.alliance_stratagems) */
  readonly allianceStratagems?: {
    readonly lastUsedAtMs: number | null;
    readonly activeEffects: ReadonlyArray<{
      readonly id: string;
      readonly stratagemId: "AMBUSH" | "FIRE_ATTACK" | "CUT_SUPPLY" | "RAPID_MARCH";
      readonly targetKey: string;
      readonly targetLabel: string;
      readonly appliedAtMs: number;
      readonly expiresAtMs: number;
    }>;
  } | null;
  /** MOD-13: 동맹 점령 성지별 건설 완료 건물 맵 (buildings_json.alliance_city_buildings) */
  readonly allianceCityBuildings?: Readonly<Record<string, ReadonlyArray<string>>> | null;
  /** MOD-14: 동맹 4대 순환 루프(보급·숙청·원정·5인결의·건국) DB 영속 상태 (buildings_json.alliance_loops) */
  readonly allianceLoops?: {
    readonly lastSupplyAtMs?: number | null;
    readonly supplyCount?: number;
    readonly lastRebelPurgeDayKey?: string | null;
    readonly rebelPurgeCount?: number;
    readonly totalAuctionGoldEarned?: number;
    readonly lastExpeditionAtMs?: number | null;
    readonly expeditionCount?: number;
    readonly swornLevel?: 1 | 2 | 3;
    readonly swornName?: string | null;
    readonly swornFriendship?: number;
    readonly swornDelegatedSquadIds?: ReadonlyArray<string>;
    readonly nationFounded?: boolean;
    readonly nationTitle?: string | null;
  } | null;
  /** MOD-15: 대장간(제련·연마) & 말 시장(상마·번식) DB 영속 상태 (buildings_json.forge_and_stable) */
  readonly forgeAndStable?: {
    readonly gearList: ReadonlyArray<unknown>;
    readonly stable: ReadonlyArray<unknown>;
    readonly ironSand: number;
    readonly polishStone: number;
    readonly horseTokens: number;
    readonly masterLevel: number;
    readonly rollCount: number;
  } | null;
  /** MOD-17: 내성 6대 건물 실시간 건설 큐 (buildings_json.live_castle_upgrade) */
  readonly liveCastleUpgrade?: {
    readonly buildingKey: string;
    readonly fromLevel: number;
    readonly targetLevel: number;
    readonly startedAtMs: number;
    readonly endsAtMs: number;
  } | null;
  /** MOD-17: 월드맵 NPC 성채 공성 대영 · 선전포고 영속 상태 (buildings_json.siege_camps) */
  readonly siegeCamps?: Readonly<Record<string, unknown>> | null;
  /** MOD-18: 연무대회(Bo3·예측주화) & 공적 상점 주간 구매 영속 상태 (buildings_json.yanwu_and_merit_shop) */
  readonly yanwuAndMeritShop?: {
    readonly rankPoints: number;
    readonly predictionCoins: number;
    readonly dailyMatchesUsed: number;
    readonly dayKey: string;
    readonly weekKey: string;
    readonly weeklyBought: Readonly<Record<string, number>>;
    readonly totalWins: number;
    readonly totalMatches: number;
  } | null;
  /** MOD-19: 사창점병(1~10장)·군략대(6종 쿨타임)·연의(4종 보상) DB 영속 상태 (buildings_json.drill_strategy_romance) */
  readonly drillStrategyRomance?: {
    readonly clearedChapters: ReadonlyArray<number>;
    readonly activeStrategyCardId: string | null;
    readonly strategyCooldownUntilById: Readonly<Record<string, number>>;
    readonly claimedRomanceIds: ReadonlyArray<string>;
  } | null;
  /** MOD-20: S2 8대 고급 병종 진급 & 병종 정통 부대별 DB 영속 상태 (buildings_json.advanced_troops_by_squad) */
  readonly advancedTroopsBySquad?: Readonly<
    Record<
      string,
      {
        readonly advancedTroopId: string;
        readonly masteryName: string | null;
        readonly promotedAtMs: number;
      }
    >
  > | null;
  /** MOD-21: S1 패업 한정 카드팩 6종 · 20회 5★ 천장 · 일일 무료/반값 DB 영속 상태 (buildings_json.hegemony_packs) */
  readonly hegemonyPacks?: {
    readonly pityCounter: number;
    readonly rollSeq: number;
    readonly dayKey: string;
    readonly dailyFreeUsed: boolean;
    readonly dailyHalfUsed: boolean;
    readonly totalRolls: number;
    readonly totalFiveStars: number;
    readonly recentFiveStars: ReadonlyArray<string>;
  } | null;
  /** MOD-22: 기부 성채 수성 승자 예측 투표 & 적중 보상 DB 영속 상태 (buildings_json.city_predictions) */
  readonly cityPredictions?: {
    readonly picksByCityId: Readonly<Record<string, "USER" | "AI_WEI" | "AI_WU" | "NEUTRAL">>;
    readonly claimedCityIds: ReadonlyArray<string>;
  } | null;
  /** MOD-23: 무장 자유 스탯 분배(무력·지력·통솔·선공) DB 영속 상태 (buildings_json.general_stat_alloc_by_pg) */
  readonly generalStatAllocByPg?: Readonly<
    Record<
      string,
      {
        readonly FORCE: number;
        readonly INTELLIGENCE: number;
        readonly COMMAND: number;
        readonly INITIATIVE: number;
      }
    >
  > | null;
  /** MOD-24: 타일별 예약 공성 타이머 DB 영속 상태 (buildings_json.scheduled_tile_sieges) */
  readonly scheduledTileSieges?: Readonly<
    Record<
      string,
      {
        readonly id: string;
        readonly targetQ: number;
        readonly targetR: number;
        readonly targetLabel: string;
        readonly squadId: string;
        readonly squadName: string;
        readonly launchAtMs: number;
        readonly autoReturn: boolean;
        readonly onRoad: boolean;
        readonly distanceTiles: number;
        readonly routeLabel: string;
        readonly requiredStamina: number;
      }
    >
  > | null;
  /** MOD-24: 모집 주점 자동 분해/중복 승급 설정 DB 영속 상태 (buildings_json.gacha_recruit_settings) */
  readonly gachaRecruitSettings?: {
    readonly autoDismantle3Star: boolean;
    readonly autoDismantle4Star: boolean;
    readonly autoPromoteDuplicates: boolean;
  } | null;
  /** MOD-25: 낙양 4성문 공성 대영·전진 동맹 주둔지·성지 건물 DB 영속 상태 (buildings_json.luoyang_siege_ops) */
  readonly luoyangSiegeOps?: Readonly<Record<string, unknown>> | null;
  /** MOD-26: S1 성지 15종 패업표 첫 점령 보상 수령 완료 ID 목록 (buildings_json.s1_city_first_capture_claimed) */
  readonly s1CityFirstCaptureClaimed?: ReadonlyArray<string> | null;
  /** MOD-28: 외형(치장) 로드아웃 실서버 DB 영속 상태 (buildings_json.cosmetics_loadout) */
  readonly cosmeticsLoadout?: Readonly<Record<string, unknown>> | null;
  /** MOD-29: 3라인 산맥 전장 버프성·5연맹 배치·적 라인 정찰 실서버 DB 영속 상태 (buildings_json.three_lane_ops) */
  readonly threeLaneOps?: Readonly<Record<string, unknown>> | null;
  /** MOD-30: 72시간 3일천하 관료 보급·공병·핵심성 공성·기부 원장 실서버 DB 영속 상태 (buildings_json.season_3day_ops) */
  readonly season3DayOps?: Readonly<Record<string, unknown>> | null;
  /** MOD-31: 1일 연무전 Bo3 전적·예측 적중·일일 보상 실서버 DB 영속 상태 (buildings_json.daily_arena_state) */
  readonly dailyArenaState?: Readonly<Record<string, unknown>> | null;
  /** MOD-32: 천하의 명성 서버 열기치 5단계 보상 수령 완료 티어 목록 (buildings_json.server_heat_claimed_tiers) */
  readonly serverHeatClaimedTiers?: ReadonlyArray<number> | null;
  /** MOD-34: 시나리오 경기 동맹 계책 5종 & 난세의 봉화 개인 능력 4종 DB 영속 상태 (buildings_json.scenario_stratagems) */
  readonly scenarioStratagems?: Readonly<Record<string, unknown>> | null;
  /** MOD-35: 성지 연소·부흥 타임어택 & 중립 요충지/야외 전술 구조물 DB 영속 상태 (buildings_json.city_burn_and_structures) */
  readonly cityBurnAndStructures?: Readonly<Record<string, unknown>> | null;
  /** MOD-37: 《한실의 융성》 연의 전법 6종(최대 4종 장착 · 특성 포인트 분배) DB 영속 상태 (buildings_json.romance_tactics) */
  readonly romanceTactics?: Readonly<Record<string, unknown>> | null;
  /** MOD-41: S1~W3 시즌 결산 · 계승 장비 저장(최대 2점) · 개인 점수 마일스톤 DB 영속 상태 (buildings_json.season_settlement) */
  readonly seasonSettlement?: Readonly<Record<string, unknown>> | null;
  /** MOD-42: PvP 휴군 상태 · 청낭 기사회생 30분 버프 · 진군 선위 DB 영속 상태 (buildings_json.pvp_rest_fatigue) */
  readonly pvpRestFatigue?: Readonly<Record<string, unknown>> | null;
  /** MOD-42: 군량 일일 상점 교환 & 자원 선택상자 인벤토리 DB 영속 상태 (buildings_json.daily_food_shop) */
  readonly dailyFoodShop?: Readonly<Record<string, unknown>> | null;
  /** MOD-43: 동맹 국도 천도(48h)·S1 건국 축제·성주 임명/군단 컨트롤·천호 봉읍·동맹원 직업 지원 DB 영속 상태 (buildings_json.alliance_governance) */
  readonly allianceGovernance?: Readonly<Record<string, unknown>> | null;
  /** MOD-45: S1 핵심 6종(동맹 연합·직업 변경·탈퇴 복구·성지 연결·빠른 징병·동탁 부대 주간 무훈 40k) DB 영속 상태 (buildings_json.s1_core_systems) */
  readonly s1CoreSystems?: Readonly<Record<string, unknown>> | null;
  /** MOD-46: S1 95% 마무리(토지개발 5분 타이머·청낭 오미자 등급 조제·성 밖 군량지 약탈·S1→S2 경기 구역 매칭) DB 영속 상태 (buildings_json.s1_finishing) */
  readonly s1Finishing?: Readonly<Record<string, unknown>> | null;
  /** MOD-47: 기초 가이드 100% 완결(3분 자연회복·마이너스 체력·공성예약 60분·군사훈련 4/9관문·역도6/둔전20/군둔·동맹경매 배당) DB 영속 상태 (buildings_json.basic_guide_100) */
  readonly basicGuide100?: Readonly<Record<string, unknown>> | null;
}

export interface PlayerRelocationServerState {
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly startRegionId: "BLUE_MID_HOME" | "BLUE_TOP_HOME" | "BLUE_BOT_HOME";
  readonly activePlot: {
    readonly q: number;
    readonly r: number;
    readonly startedAtMs: number;
    readonly completesAtMs: number;
  } | null;
  readonly lastPlotBuiltAtMs: number | null;
  readonly lastRelocationAtMs: number | null;
  readonly lastResurgenceAtMs: number | null;
  readonly reorgUntilMs: number | null;
}

export interface PlayerPersonalStratagemsState {
  readonly dayKey: string;
  readonly charges: Readonly<Record<string, number>>;
  readonly chargeBoostActive?: boolean;
}

export interface PlayerAllianceBenefitsState {
  readonly lastStipendDayKey?: string | null;
  readonly claimedCityRewardIds?: ReadonlyArray<string>;
}

export interface PlayerBanditSubjugationState {
  readonly storedCharges: number;
  readonly lastRechargeDayKey: string;
  readonly totalClears: number;
}

export interface PlayerProfessionServerState {
  readonly cooldowns: Readonly<Record<string, number>>;
}

export interface PlayerGeneralBingfaRecord {
  readonly slots: readonly [string | null, string | null, string | null];
  readonly pendingChoices?: ReadonlyArray<string>;
  readonly pendingSlotIndex?: 0 | 1 | 2 | null;
  readonly rerollCount: number;
}

export interface PlayerSiegeDelegationState {
  readonly cityId: string;
  readonly cityName: string;
  readonly cityQ: number;
  readonly cityR: number;
  readonly rallyAtIso: string;
  readonly autoMarchAtIso: string;
  readonly squadIds: ReadonlyArray<string>;
  readonly garrisonDelegated: boolean;
  readonly recruitDelegated: boolean;
  readonly updatedAtIso: string;
}

export interface PlayerFiefRelocationState {
  readonly fiefUnlocked: boolean;
  readonly cityId: string | null;
  readonly cityName: string | null;
  readonly targetQ: number;
  readonly targetR: number;
  readonly completesAtIso: string | null;
  readonly greenTileDaily?: {
    readonly dayKey: string;
    readonly used: number;
  } | null;
}

export interface AllianceEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly name: string;
  readonly tag: string;
  readonly bannerColor: string;
  readonly leaderPlayerId: string | null;
  readonly totalDonatedKrw: number;
  readonly memberCount: number;
  readonly notice?: string;
  readonly techLevels?: Record<AllianceTechKey, number>;
  readonly techExp?: Record<AllianceTechKey, number>;
  readonly diplomacy?: Record<string, Exclude<DiplomacyStance, "NEUTRAL">>;
}

export interface HexTileEntity {
  readonly seasonId: string;
  readonly q: number;
  readonly r: number;
  readonly terrain: TerrainType;
  readonly resourceType: ResourceKind | null;
  readonly resourceLevel: number;
  readonly ownerPlayerId: string | null;
  readonly ownerAllianceId: string | null;
  readonly cityId: string | null;
  readonly garrisonPower: number;
  readonly buildingType?: TileBuildingType;
  readonly isRoad?: boolean;
  /** 《삼국지: 천하결전》 토지 점령 직후 면전(보호) 만료 시각 ISO (기본 10분) */
  readonly protectedUntil?: string | null;
  /** 주성 함락 직후 불탄 폐허 + 승리 깃발 표시 만료 시각 ISO (기본 15분) */
  readonly castleRuinUntil?: string | null;
  /** 폐허 위 승리 깃발에 표기할 점령 군주명 */
  readonly castleRuinBannerLabel?: string | null;
}

export interface CityDonationBountyEntity {
  readonly id: string;
  readonly cityId: string;
  readonly bountyTitle: string;
  readonly bountyDescription: string;
  readonly sponsorName: string;
  readonly estimatedValueKrw: number;
  readonly status: CityStatus;
  readonly winnerLabel: string | null;
  readonly predictionGameId: string | null;
  readonly confirmedAt: string | null;
}

export interface CityEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly code: string;
  readonly name: string;
  readonly regionName: string;
  readonly tier: number;
  readonly centerQ: number;
  readonly centerR: number;
  readonly maxDurability: number;
  readonly currentDurability: number;
  readonly garrisonPower: number;
  readonly maxGarrisonPower: number;
  readonly siegeOpensAt: string;
  readonly ownerPlayerId: string | null;
  readonly ownerAllianceId: string | null;
  readonly occupiedAt: string | null;
  readonly holdConfirmedAt: string | null;
  readonly status: CityStatus;
  readonly bounty?: CityDonationBountyEntity | null;
  /** 멀티플레이 #15: 공유 공성 충차 운송·호위·1틱 공방 준비 상태 */
  readonly convoyProgress?: number;
  readonly convoyTarget?: number;
  readonly oneTickReady?: boolean;
}

export interface GeneralEntity {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly faction: "WEI" | "SHU" | "WU" | "QUN";
  readonly rarity: number;
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
  readonly aptitudes: Record<TroopType, string>;
  readonly skillName: string;
  readonly skillType: "ACTIVE" | "PASSIVE" | "COMMAND";
  readonly skillDesc: string;
  readonly skillRate: number;
  readonly skillPower: number;
  readonly portraitUrl: string | null;
}

export interface PlayerGeneralEntity {
  readonly id: string;
  readonly playerId: string;
  readonly generalId: string;
  readonly level: number;
  readonly exp: number;
  readonly stamina: number;
  readonly stars: number;
  readonly equippedTactic1?: string | null;
  readonly equippedTactic2?: string | null;
  readonly bonusMight?: number;
  readonly bonusIntellect?: number;
  readonly bonusLeadership?: number;
  readonly bonusSpeed?: number;
  readonly weaponCode?: string | null;
  readonly mountCode?: string | null;
  readonly bookCode?: string | null;
  readonly isAwakened?: boolean;
  readonly tacticLevel?: number;
  /** Lv.20 해금 병법(전술 특성) 코드 */
  readonly doctrineCode?: string | null;
  readonly general: GeneralEntity;
}

export interface SquadEntity {
  readonly id: string;
  readonly playerId: string;
  readonly slotIndex: number;
  readonly name: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly commanderPgId: string | null;
  readonly vice1PgId: string | null;
  readonly vice2PgId: string | null;
  readonly troopsCount: number;
  readonly commanderTroops?: number;
  readonly vice1Troops?: number;
  readonly vice2Troops?: number;
  readonly maxTroops: number;
  readonly status: "IDLE" | "MARCHING" | "GARRISONED";
  readonly currentQ: number;
  readonly currentR: number;
  readonly autoReturn?: boolean;
  readonly autoRefill?: boolean;
}

export interface MarchEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly playerId: string;
  readonly squadId: string;
  readonly actionType: MarchActionType;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly departedAt: string;
  readonly battleEndsAt?: string | null;
  readonly arrivesAt: string;
  readonly status: "MARCHING" | "RESOLVED" | "CANCELLED";
  readonly battleOutcome?: BattleOutcome | null;
  readonly commanderName?: string | null;
  readonly commanderPortraitUrl?: string | null;
  readonly commanderRarity?: number | null;
  readonly rematchCount?: number;
  /** 잔여 #1 · 멀티플레이 #8 · #10 · #11: 실제 지불 체력 · 환급 여부 · 명령 타입 · 요격 대상 · 출진 전 예측 */
  readonly staminaSpent?: number;
  readonly staminaRefunded?: boolean;
  readonly commandType?: string;
  readonly interceptTargetMarchId?: string | null;
  readonly predictedJson?: Record<string, unknown> | null;
  /** 전장 교전 모션용 실시간 병력·전법 프리뷰 (arrivesAt <= now < battleEndsAt 구간 렌더링) */
  readonly battlePreview?: {
    readonly defenderName: string;
    readonly attackerStartTroops: number;
    readonly attackerEndTroops: number;
    readonly defenderStartTroops: number;
    readonly defenderEndTroops: number;
    readonly skillCallout: string;
    readonly outcome: BattleOutcome;
    readonly seed: number;
  } | null;
}

/** 토지 점령 진행 중(1x 기준 3분 카운트다운 + 적 AI 난입 방해) 상태 */
export interface TileCaptureProgressEntity {
  readonly tileKey: string;
  readonly q: number;
  readonly r: number;
  readonly squadId: string;
  readonly squadName: string;
  readonly commanderName: string;
  readonly commanderPortraitUrl: string | null;
  readonly troopType: TroopType;
  readonly startedAtMs: number;
  readonly completesAtMs: number;
  readonly totalDurationMs: number;
  readonly autoReturnAfterCapture: boolean;
  readonly pendingRewards: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
    readonly hourlyFood: number;
    readonly hourlyWood: number;
    readonly hourlyIron: number;
    readonly hourlyStone: number;
  };
  readonly interceptor?: {
    readonly id: string;
    readonly attackerName: string;
    readonly factionColor: string;
    readonly originQ: number;
    readonly originR: number;
    readonly power: number;
    readonly departedAtMs: number;
    readonly arrivesAtMs: number;
    readonly battleEndsAtMs?: number | null;
    readonly resolved?: boolean;
    readonly battlePreview?: {
      readonly attackerStartTroops: number;
      readonly attackerEndTroops: number;
      readonly defenderStartTroops: number;
      readonly defenderEndTroops: number;
      readonly skillCallout: string;
      readonly playerWins: boolean;
    } | null;
  } | null;
}

/** 지도 위 플로팅 피드백 텍스트 (자원 획득 · 점령 완료 · 난입 격퇴 등) */
export interface WorldFloatingTextEvent {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly text: string;
  readonly color: string;
  readonly startMs: number;
  readonly endMs: number;
}

/** 멀티플레이 #14: 공유 도로 건설 프로젝트 */
export interface SharedRoadProjectEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly q: number;
  readonly r: number;
  readonly requiredPoints: number;
  readonly currentPoints: number;
  readonly status: "BUILDING" | "COMPLETED";
  readonly contributors: Record<string, number>;
  readonly completedAt: string | null;
}

/** 멀티플레이 #19: 공유 시즌 종료 정산 레코드 */
export interface SeasonSettlementEntity {
  readonly seasonId: string;
  readonly settledAt: string;
  readonly rankings: ReadonlyArray<{
    readonly playerId: string;
    readonly nickname: string;
    readonly role: string;
    readonly score: number;
  }>;
  readonly allianceContributions: ReadonlyArray<{
    readonly allianceId: string;
    readonly name: string;
    readonly tag: string;
    readonly totalScore: number;
    readonly totalDonatedKrw: number;
  }>;
  readonly confirmedDonations: ReadonlyArray<{
    readonly cityId: string;
    readonly cityName: string;
    readonly winnerLabel: string;
    readonly bountyTitle: string;
    readonly estimatedValueKrw: number;
  }>;
  readonly summary: string;
}

/** #4 비공개 테스트 시즌방 엔티티 (코드 값은 런타임 생성·화면 표시 전용) */
export interface PrivateRoomEntity {
  readonly code: string;
  readonly seasonId: string;
  readonly name: string;
  readonly hostPlayerId: string | null;
  readonly createdAt: string;
}

/** #14 타 플레이어 화면 공유용 월드 연참·천하무쌍 배너 엔티티 */
export interface WorldKillStreakEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly playerId: string;
  readonly playerNickname: string;
  readonly streakCount: number;
  readonly isMusou: boolean;
  readonly q: number;
  readonly r: number;
  readonly expiresAt: string;
  readonly createdAt: string;
}

export type BattleLogPhase = "PREP" | "START" | "ACTIVE" | "NORMAL" | "PURSUIT" | "DOT";

export type BattleLogTacticCategory =
  | "시너지"
  | "패시브"
  | "지휘"
  | "고유"
  | "액티브"
  | "평타"
  | "추격"
  | "지속";

export interface BattleRoundLog {
  /** 0 = 제0회합(준비 회합), 1~8 = 제1~8회합 */
  readonly round: number;
  readonly actor: "ATTACKER" | "DEFENDER";
  readonly generalName: string;
  readonly targetName?: string | null;
  readonly phase?: BattleLogPhase;
  readonly tacticCategory?: BattleLogTacticCategory;
  readonly skillTriggered: string | null;
  readonly damage: number;
  readonly healed: number;
  readonly attackerTroopsAfter: number;
  readonly defenderTroopsAfter: number;
  readonly statusApplied?: StatusEffectCode | null;
  readonly statusLabel?: string | null;
  /** [Setup × Payoff] 상태이상 폭발 또는 [고유+키전법] 시너지 콤보 명칭 */
  readonly comboLabel?: string | null;
  /** 무장 전용 키전법 동시해금 시너지 발동 여부 */
  readonly isKeyTacticCombo?: boolean;
  readonly note: string;
}

export interface BattleTacticTelemetry {
  readonly slot: "INNATE" | "SUB1" | "SUB2";
  readonly name: string;
  readonly category: BattleLogTacticCategory;
  readonly level: number;
  readonly casts: number;
  readonly damage: number;
  readonly healed: number;
}

export interface BattleUnitTelemetry {
  readonly unitKey: string;
  readonly side: "ATTACKER" | "DEFENDER";
  readonly slotIndex: number;
  readonly code: string;
  readonly name: string;
  readonly faction: GeneralEntity["faction"];
  readonly rarity: number;
  readonly level: number;
  readonly troopType: TroopType;
  readonly portraitUrl: string | null;
  readonly equipmentCodes: ReadonlyArray<string>;
  readonly initialTroops: number;
  readonly remainingTroops: number;
  readonly deadTroops: number;
  readonly woundedTroops: number;
  readonly isEliminated: boolean;
  readonly totalDamage: number;
  readonly tacticDamage: number;
  readonly normalDamage: number;
  readonly damageTaken: number;
  readonly totalHealed: number;
  readonly healedReceived: number;
  readonly defenseCount: number;
  readonly tactics: ReadonlyArray<BattleTacticTelemetry>;
  readonly statusInflicted: Readonly<Record<string, number>>;
  readonly statusReceived: Readonly<Record<string, number>>;
}

export interface BattleTurnUnitPoint {
  readonly remainingTroops: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  readonly healed: number;
  readonly skillsCast: ReadonlyArray<string>;
}

export interface BattleTurnSnapshot {
  readonly round: number;
  readonly units: Readonly<Record<string, BattleTurnUnitPoint>>;
}

export interface BattleSideSummaryTelemetry {
  readonly name: string;
  readonly allianceTag?: string | null;
  readonly formationCode: string;
  readonly formationName: string;
  readonly morale: number;
  readonly initialTroops: number;
  readonly remainingTroops: number;
  readonly losses: number;
  readonly synergyNames: ReadonlyArray<string>;
}

export interface BattleV3ReplayPayload {
  readonly attackerTroopType: TroopType;
  readonly defenderTroopType: TroopType;
  readonly result: CombatV3Result;
}

export interface BattleTelemetry {
  readonly totalRounds: number;
  readonly meritEarned: number;
  readonly attacker: BattleSideSummaryTelemetry;
  readonly defender: BattleSideSummaryTelemetry;
  readonly units: ReadonlyArray<BattleUnitTelemetry>;
  readonly turns: ReadonlyArray<BattleTurnSnapshot>;
  readonly v3Replay?: BattleV3ReplayPayload | null;
}

export interface BattleReportEntity {
  readonly id: string;
  readonly attackerPlayerId: string;
  readonly defenderPlayerId: string | null;
  readonly targetQ: number;
  readonly targetR: number;
  readonly cityId: string | null;
  readonly outcome: BattleOutcome;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly siegeDamage: number;
  readonly rounds: BattleRoundLog[];
  readonly summary: string;
  readonly telemetry?: BattleTelemetry | null;
  readonly createdAt: string;
}

export interface ChatMessageEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly channel: ChatChannel;
  readonly allianceId: string | null;
  readonly senderPlayerId: string | null;
  readonly senderNickname: string;
  readonly senderTag: string | null;
  readonly message: string;
  readonly createdAt: string;
}

export interface WorldBossEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly code: string;
  readonly name: string;
  readonly title: string;
  readonly level: number;
  readonly q: number;
  readonly r: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly rewardItemCode: string;
  readonly status: "ALIVE" | "DEFEATED";
  readonly respawnAt: string | null;
  readonly lastKillerName: string | null;
}

export interface AllianceRallyEntity {
  readonly id: string;
  readonly seasonId: string;
  readonly allianceId: string;
  readonly allianceTag: string;
  readonly leaderPlayerId: string;
  readonly leaderNickname: string;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetName: string;
  readonly targetBossId: string | null;
  readonly targetCityId: string | null;
  readonly launchesAt: string;
  readonly status: "GATHERING" | "LAUNCHED" | "RESOLVED" | "CANCELLED";
  readonly totalTroops: number;
  readonly memberCount: number;
  readonly memberPlayerIds: string[];
}
