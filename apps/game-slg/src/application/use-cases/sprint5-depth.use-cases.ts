import type {
  AllianceTechKey,
  MapBookmark,
  OfficerRole,
  ScoutReportEntry,
} from "@/domain/entities/game-models";
import type {
  IDeepGameplayRepository,
  IGameWorldRepository,
  IPlayerRepository,
} from "@/domain/ports/repositories";
import {
  calculateDailyTaxGold,
  calculateOfficerBonusPct,
  generateDeterministicGarrisonInfo,
} from "@/domain/services/slg-depth-systems";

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

/** 토지 정찰 유스케이스 (수비군 병종·추천 카운터 병종 24시간 기록) */
export class ScoutTileUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly q: number;
    readonly r: number;
  }): Promise<{ readonly scoutEntry: ScoutReportEntry }> {
    const { season, player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    const existingTile = await this.worldRepo.getTile(season.id, params.q, params.r);
    if (existingTile?.ownerPlayerId === player.id) {
      throw new Error("본인 영토는 정찰할 필요가 없습니다.");
    }
    const tile = existingTile ?? {
      seasonId: season.id,
      q: params.q,
      r: params.r,
      terrain: "PLAIN" as const,
      resourceType: null,
      resourceLevel: Math.max(1, ((Math.abs(params.q * 13 + params.r * 7)) % 5) + 1),
      ownerPlayerId: null,
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 300,
    };

    const scoutEntry = generateDeterministicGarrisonInfo({ seasonId: season.id, tile });
    await this.deepRepo.scoutTileAtomic({
      playerId: player.id,
      q: params.q,
      r: params.r,
      scoutEntry,
    });
    return { scoutEntry };
  }
}

/** 일일 세금 징수 유스케이스 (하루 최대 3회 · 세무관 위임 보너스 실전 반영) */
export class CollectTaxUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
  }): Promise<{ readonly goldGained: number; readonly dailyTaxCount: number }> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    const todayStr = new Date().toISOString().slice(0, 10);
    const curCount = player.lastTaxDate === todayStr ? (player.dailyTaxCount ?? 0) : 0;

    let taxOfficerBonusPct = 0;
    const taxOfficerPgId = player.officers?.TAX;
    if (taxOfficerPgId) {
      const myGenerals = await this.playerRepo.getPlayerGenerals(player.id);
      const pg = myGenerals.find((g) => g.id === taxOfficerPgId);
      taxOfficerBonusPct = calculateOfficerBonusPct(pg);
    }

    const goldReward = calculateDailyTaxGold({
      hallLevel: player.buildings.hall ?? 1,
      taxOfficerBonusPct,
      nextAttemptIndex: curCount + 1,
    });

    return this.deepRepo.collectTaxAtomic({
      playerId: player.id,
      goldReward,
      todayStr,
    });
  }
}

/** 6대 내정관 위임/해임 유스케이스 */
export class AssignOfficerUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly role: OfficerRole;
    readonly pgId: string | null;
  }): Promise<void> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    await this.deepRepo.assignOfficerAtomic({
      playerId: player.id,
      role: params.role,
      pgId: params.pgId,
    });
  }
}

/** 장수 각성 & 전법 연성 강화(Lv.1~10) 유스케이스 */
export class AwakenOrUpgradeTacticUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly pgId: string;
    readonly mode: "AWAKEN" | "UPGRADE_TACTIC";
  }): Promise<{ readonly summary: string }> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.awakenOrUpgradeTacticAtomic({
      playerId: player.id,
      pgId: params.pgId,
      mode: params.mode,
    });
  }
}

/** 연맹 기술 자원 기부 유스케이스 */
export class DonateAllianceTechUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly techKey: AllianceTechKey;
    readonly resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly amount: number;
  }): Promise<{ readonly summary: string; readonly leveledUp: boolean }> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.deepRepo.donateAllianceTechAtomic({
      playerId: player.id,
      techKey: params.techKey,
      resourceType: params.resourceType,
      amount: params.amount,
    });
  }
}

/** 연맹 법령(공지) 수정 유스케이스 */
export class UpdateAllianceNoticeUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: { readonly userId: string; readonly notice: string }): Promise<void> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    await this.deepRepo.updateAllianceNoticeAtomic({
      playerId: player.id,
      notice: params.notice,
    });
  }
}

/** 전략 좌표 북마크 저장 유스케이스 */
export class SaveBookmarksUseCase {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly deepRepo: IDeepGameplayRepository
  ) {}

  async execute(params: {
    readonly userId: string;
    readonly bookmarks: ReadonlyArray<MapBookmark>;
  }): Promise<void> {
    const { player } = await resolveSeasonAndPlayer(this.worldRepo, this.playerRepo, params.userId);
    await this.deepRepo.saveBookmarksAtomic({
      playerId: player.id,
      bookmarks: params.bookmarks.slice(0, 12),
    });
  }
}
