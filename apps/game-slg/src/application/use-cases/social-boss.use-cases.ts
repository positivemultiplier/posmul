import type {
  IGameWorldRepository,
  IPlayerRepository,
  ISocialAndBossRepository,
} from "@/domain/ports/repositories";
import { evaluateChronicles } from "@/domain/services/chronicle-and-boss";

async function resolveSeasonAndPlayer(
  worldRepo: IGameWorldRepository,
  playerRepo: IPlayerRepository,
  userId: string
) {
  const season = await worldRepo.getActiveSeason();
  if (!season) throw new Error("활성 시즌이 없습니다.");
  const player = await playerRepo.findByUserInSeason(season.id, userId);
  if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");
  return { season, player };
}

/** 세계·연맹 실시간 채팅 작성 유스케이스 */
export class PostChatMessageUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly socialBossRepo: ISocialAndBossRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly channel: "WORLD" | "ALLIANCE";
    readonly message: string;
  }): Promise<void> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    await this.socialBossRepo.postChatMessage({
      playerId: player.id,
      channel: params.channel,
      message: params.message,
    });
  }
}

/** 중원 4대 월드 보스 토벌 유스케이스 */
export class AttackWorldBossUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly socialBossRepo: ISocialAndBossRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly bossId: string;
    readonly squadId: string;
  }): Promise<{
    readonly damage: number;
    readonly defeated: boolean;
    readonly rewardItemCode: string | null;
    readonly summary: string;
  }> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.socialBossRepo.attackWorldBossAtomic({
      playerId: player.id,
      bossId: params.bossId,
      squadId: params.squadId,
    });
  }
}

/** 천하대세(World Chronicles) 챕터 달성 검증 및 보상 수령 유스케이스 */
export class ClaimChronicleUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly socialBossRepo: ISocialAndBossRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly chapterId: string;
  }): Promise<{ readonly summary: string }> {
    const { season, player } = await resolveSeasonAndPlayer(
      this.worldRepo,
      this.playerRepo,
      params.userId
    );

    const [tiles, cities, alliances, bosses] = await Promise.all([
      this.worldRepo.getTilesBySeason(season.id),
      this.worldRepo.getCitiesBySeason(season.id),
      this.worldRepo.getAlliancesBySeason(season.id),
      this.socialBossRepo.getWorldBosses(season.id),
    ]);

    const evaluated = evaluateChronicles({
      tiles,
      cities,
      alliances,
      bosses,
      claimedChronicles: player.claimedChronicles ?? [],
    });

    const target = evaluated.find((e) => e.spec.id === params.chapterId);
    if (!target) throw new Error("존재하지 않는 천하대세 챕터입니다.");
    if (target.claimed) throw new Error("이미 수령한 천하대세 보상입니다.");
    if (!target.completed) {
      throw new Error(`아직 [${target.spec.eraLabel}] 달성 조건을 충족하지 못했습니다. (${target.progressText})`);
    }

    await this.socialBossRepo.claimChronicleAtomic({
      playerId: player.id,
      chapterId: target.spec.id,
      gold: target.spec.rewardGold,
      tacticPoints: target.spec.rewardTacticPoints,
      troops: target.spec.rewardTroops,
    });

    const parts: string[] = [];
    if (target.spec.rewardGold > 0) parts.push(`금화 +${target.spec.rewardGold}`);
    if (target.spec.rewardTacticPoints > 0) parts.push(`전법점 +${target.spec.rewardTacticPoints}`);
    if (target.spec.rewardTroops > 0) parts.push(`예비병 +${target.spec.rewardTroops}`);

    return {
      summary: `[${target.spec.eraLabel}] 천하대세 보상 수령 완료! (${parts.join(" · ")})`,
    };
  }
}

/** 연맹 공성·토벌 집결 선포 유스케이스 */
export class CreateRallyUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly socialBossRepo: ISocialAndBossRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly targetName: string;
    readonly targetBossId?: string | null;
    readonly targetCityId?: string | null;
  }): Promise<{ readonly rallyId: string }> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.socialBossRepo.createRallyAtomic({
      playerId: player.id,
      squadId: params.squadId,
      targetQ: params.targetQ,
      targetR: params.targetR,
      targetName: params.targetName,
      targetBossId: params.targetBossId ?? null,
      targetCityId: params.targetCityId ?? null,
    });
  }
}

/** 연맹 집결 합류 유스케이스 */
export class JoinRallyUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly socialBossRepo: ISocialAndBossRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly rallyId: string;
    readonly squadId: string;
  }): Promise<void> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    await this.socialBossRepo.joinRallyAtomic({
      playerId: player.id,
      rallyId: params.rallyId,
      squadId: params.squadId,
    });
  }
}
