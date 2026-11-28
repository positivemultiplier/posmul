import type { PolicyCode } from "@/domain/entities/game-models";
import type {
  IDeepGameplayRepository,
  IGameWorldRepository,
  IPlayerRepository,
} from "@/domain/ports/repositories";

async function resolveMyPlayerId(
  worldRepo: IGameWorldRepository,
  playerRepo: IPlayerRepository,
  userId: string
): Promise<string> {
  const season = await worldRepo.getActiveSeason();
  if (!season) throw new Error("활성 시즌이 없습니다.");
  const player = await playerRepo.findByUserInSeason(season.id, userId);
  if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");
  return player.id;
}

export class TileActionUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly q: number;
    readonly r: number;
    readonly action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    readonly squadId?: string | null;
  }): Promise<{ readonly summary: string }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.runTileActionAtomic({
      playerId,
      q: params.q,
      r: params.r,
      action: params.action,
      squadId: params.squadId,
    });
  }
}

export class UpgradeGeneralUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly pgId: string;
    readonly tactic1: string | null;
    readonly tactic2: string | null;
    readonly addMight: number;
    readonly addIntellect: number;
    readonly addLeadership: number;
    readonly addSpeed: number;
  }): Promise<{ readonly tacticPointsSpent: number; readonly pointsAdded: number }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.upgradeGeneralAtomic({
      playerId,
      pgId: params.pgId,
      tactic1: params.tactic1,
      tactic2: params.tactic2,
      addMight: params.addMight,
      addIntellect: params.addIntellect,
      addLeadership: params.addLeadership,
      addSpeed: params.addSpeed,
    });
  }
}

export class MarketTradeUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly sellAmount: number;
  }): Promise<{ readonly sold: number; readonly bought: number }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.marketTradeAtomic({
      playerId,
      sellType: params.sellType,
      buyType: params.buyType,
      sellAmount: params.sellAmount,
    });
  }
}

export class RunExpeditionUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
  }): Promise<{ readonly title: string; readonly description: string }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    const seed = Math.floor(Date.now() / 1000) ^ playerId.charCodeAt(0);
    return this.deepRepo.runExpeditionAtomic({ playerId, seed });
  }
}

export class SetPolicyUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: { readonly userId: string; readonly policyCode: PolicyCode }): Promise<void> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    await this.deepRepo.setPlayerPolicyAtomic({ playerId, policyCode: params.policyCode });
  }
}

/** 부상병 야전 치료 유스케이스 (식량 소모 → 예비병 편입) */
export class HealWoundedUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly amount: number;
  }): Promise<{ readonly healed: number; readonly foodSpent: number }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.healWoundedAtomic({ playerId, amount: params.amount });
  }
}

/** 장수 보물(장비) 장착/해제 유스케이스 */
export class EquipItemUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly equipmentId: string;
    readonly pgId: string | null;
  }): Promise<{ readonly action: string }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.equipItemAtomic({
      playerId,
      equipmentId: params.equipmentId,
      pgId: params.pgId,
    });
  }
}

/** 현지 주둔 / 연속 전투 대치 부대 즉시 철수 유스케이스 */
export class RecallSquadUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly squadId: string;
  }): Promise<{ readonly action: string }> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.recallSquadAtomic({
      playerId,
      squadId: params.squadId,
    });
  }
}

/** 편의 자동화(QoL: 자동 징병 · 자동 치료 · 자동 귀환 · 자동 병력 보충) 설정 저장 유스케이스 */
export class UpdateQolSettingsUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly autoRecruit?: boolean;
    readonly autoHeal?: boolean;
    readonly autoAbandonLowest?: boolean;
    readonly squadId?: string | null;
    readonly autoReturn?: boolean;
    readonly autoRefill?: boolean;
  }): Promise<void> {
    const playerId = await resolveMyPlayerId(this.worldRepo, this.playerRepo, params.userId);
    await this.deepRepo.updateQolSettingsAtomic({
      playerId,
      autoRecruit: params.autoRecruit,
      autoHeal: params.autoHeal,
      autoAbandonLowest: params.autoAbandonLowest,
      squadId: params.squadId,
      autoReturn: params.autoReturn,
      autoRefill: params.autoRefill,
    });
  }
}
