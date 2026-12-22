import type { GeneralEntity } from "@/domain/entities/game-models";
import type { IGameWorldRepository, IPlayerRepository } from "@/domain/ports/repositories";
import { rollGachaGenerals, type GachaBannerId, type GachaRollCount } from "@/domain/services/gacha-policy";
import { IMPERIAL_QUESTS, isQuestConditionMet } from "@/domain/services/quest-policy";

export interface GachaPullItemDto {
  readonly general: GeneralEntity;
  readonly isDuplicate: boolean;
}

export interface GachaPullResponseDto {
  readonly items: GachaPullItemDto[];
  readonly triggeredPity: boolean;
  readonly nextPityCount: number;
}

/** 소프트 가챠 명장 등용 유스케이스 (30회 5★ 천장 + 투명 확률표) */
export class GachaRecruitUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly rolls: GachaRollCount;
    readonly bannerId?: GachaBannerId;
  }): Promise<GachaPullResponseDto> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 군주를 생성해 주세요.");

    const allGenerals = await this.worldRepo.getAllGenerals();
    const seed = (Date.now() ^ (player.gachaPityCount * 7919) ^ player.id.charCodeAt(0)) >>> 0;

    const rollOutcome = rollGachaGenerals({
      pool: allGenerals,
      rolls: params.rolls,
      currentPityCount: player.gachaPityCount,
      seed,
      bannerId: params.bannerId,
    });

    const dbResults = await this.playerRepo.gachaRecruitAtomic({
      playerId: player.id,
      goldCost: rollOutcome.goldCost,
      pickedGeneralIds: rollOutcome.pickedGenerals.map((g) => g.id),
      newPityCount: rollOutcome.nextPityCount,
    });

    const genById = new Map(allGenerals.map((g) => [g.id, g]));
    const items: GachaPullItemDto[] = [];
    for (const r of dbResults) {
      const g = genById.get(r.generalId);
      if (g) items.push({ general: g, isDuplicate: r.isDuplicate });
    }

    return {
      items,
      triggeredPity: rollOutcome.triggeredPity,
      nextPityCount: rollOutcome.nextPityCount,
    };
  }
}

/** 본인 일반 영토 포기 유스케이스 */
export class AbandonTileUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: { readonly userId: string; readonly q: number; readonly r: number }): Promise<void> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 군주를 생성해 주세요.");

    await this.playerRepo.abandonTileAtomic({
      playerId: player.id,
      q: params.q,
      r: params.r,
    });
  }
}

/** 연맹 창설·가입·탈퇴 유스케이스 (연맹원 영토 연지 공유) */
export class ManageAllianceUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly action: "CREATE" | "JOIN" | "LEAVE";
    readonly name?: string;
    readonly tag?: string;
    readonly bannerColor?: string;
    readonly allianceId?: string;
  }): Promise<void> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 군주를 생성해 주세요.");

    await this.playerRepo.manageAllianceAtomic({
      playerId: player.id,
      action: params.action,
      name: params.name,
      tag: params.tag,
      bannerColor: params.bannerColor,
      allianceId: params.allianceId,
    });
  }
}

/** 패업 임무 보상 수령 유스케이스 (서버 측 달성 조건 재검증 후 원자 지급) */
export class ClaimQuestRewardUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: { readonly userId: string; readonly questId: string }): Promise<string> {
    const quest = IMPERIAL_QUESTS.find((q) => q.id === params.questId);
    if (!quest) throw new Error("존재하지 않는 패업 임무입니다.");

    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 군주를 생성해 주세요.");

    const [tiles, myGenerals] = await Promise.all([
      this.worldRepo.getTilesBySeason(season.id),
      this.playerRepo.getPlayerGenerals(player.id),
    ]);
    const ownedTileCount = tiles.filter((t) => t.ownerPlayerId === player.id).length;

    const met = isQuestConditionMet({
      questId: quest.id,
      player,
      ownedTileCount,
      myGenerals,
    });
    if (!met) {
      throw new Error("아직 패업 임무 달성 조건을 충족하지 않았습니다.");
    }

    await this.playerRepo.claimQuestRewardAtomic({
      playerId: player.id,
      questId: quest.id,
      reward: quest.reward,
    });

    return quest.rewardSummary;
  }
}

/** 무료 일일 명장 등용 유스케이스 */
export class FreeDailyGachaUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly bannerId?: GachaBannerId;
  }): Promise<GachaPullResponseDto> {
    const season = await this.worldRepo.getActiveSeason();
    if (!season) throw new Error("활성 시즌이 없습니다.");

    const player = await this.playerRepo.findByUserInSeason(season.id, params.userId);
    if (!player) throw new Error("먼저 군주를 생성해 주세요.");

    const allGenerals = await this.worldRepo.getAllGenerals();
    const seed = (Date.now() ^ 0x51a7b3 ^ player.gachaPityCount) >>> 0;
    const rollOutcome = rollGachaGenerals({
      pool: allGenerals,
      rolls: 1,
      currentPityCount: player.gachaPityCount,
      seed,
      bannerId: params.bannerId,
    });

    const picked = rollOutcome.pickedGenerals[0];
    if (!picked) throw new Error("등용 가능한 장수가 없습니다.");

    const res = await this.playerRepo.freeDailyGachaAtomic({
      playerId: player.id,
      pickedGeneralId: picked.id,
      newPityCount: rollOutcome.nextPityCount,
    });

    return {
      items: [{ general: picked, isDuplicate: res.isDuplicate }],
      triggeredPity: rollOutcome.triggeredPity,
      nextPityCount: rollOutcome.nextPityCount,
    };
  }
}
