import type { AcademyTechKey, DiplomacyStance, EquipmentSlot } from "@/domain/entities/game-models";
import type { IGameWorldRepository, IPlayerRepository, ISprint6MegaRepository } from "@/domain/ports/repositories";
import { evaluateMainCastleEligibility } from "@/domain/services/map-footprint-policy";
import {
  DAILY_CHECKIN_REWARDS,
  MERIT_SHOP_ITEMS,
  pickEquipmentByRarity,
  rollForgedEquipment,
} from "@/domain/services/slg-mega-systems";

async function resolvePlayer(worldRepo: IGameWorldRepository, playerRepo: IPlayerRepository, userId: string) {
  const season = await worldRepo.getActiveSeason();
  if (!season) throw new Error("활성 시즌이 없습니다.");
  const player = await playerRepo.findByUserInSeason(season.id, userId);
  if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");
  return { season, player };
}

/** Sprint 6 10대 기능 통합 유스케이스 파사드 */
export class Sprint6MegaUseCases {
  constructor(
    private readonly worldRepo: IGameWorldRepository,
    private readonly playerRepo: IPlayerRepository,
    private readonly megaRepo: ISprint6MegaRepository
  ) {}

  async relocateCapital(params: { readonly userId: string; readonly targetQ: number; readonly targetR: number }) {
    const { season, player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    const [tiles, cities, players] = await Promise.all([
      this.worldRepo.getTilesBySeason(season.id),
      this.worldRepo.getCitiesBySeason(season.id),
      this.worldRepo.getAllPlayersInSeason(season.id),
    ]);
    const tilesByKey = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));
    const check = evaluateMainCastleEligibility({
      centerQ: params.targetQ,
      centerR: params.targetR,
      playerId: player.id,
      tilesByKey,
      cities,
      otherPlayers: players,
    });
    if (!check.canEstablish) {
      throw new Error(check.reason);
    }
    return this.megaRepo.relocateCapitalAtomic({ playerId: player.id, targetQ: params.targetQ, targetR: params.targetR });
  }

  async activatePeaceShield(params: { readonly userId: string }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.megaRepo.activatePeaceShieldAtomic({ playerId: player.id, hours: 6, goldCost: 400 });
  }

  async claimMail(params: { readonly userId: string; readonly mailId: string }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.megaRepo.claimMailAtomic({ playerId: player.id, mailId: params.mailId });
  }

  async dailyCheckin(params: { readonly userId: string }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    const todayStr = new Date().toISOString().slice(0, 10);
    const nextDay = ((player.checkinStreak ?? 0) % 7) + 1;
    const spec = DAILY_CHECKIN_REWARDS[nextDay - 1] ?? DAILY_CHECKIN_REWARDS[0]!;
    const rewardEq = spec.rewardItemRarity ? pickEquipmentByRarity(spec.rewardItemRarity) : null;
    const res = await this.megaRepo.dailyCheckinAtomic({
      playerId: player.id,
      todayStr,
      gold: spec.gold,
      food: spec.food,
      wood: spec.wood,
      iron: spec.iron,
      stone: spec.stone,
      tp: spec.tacticPoints,
      troops: spec.troops,
      rewardItemCode: rewardEq?.code ?? null,
      rewardItemSlot: rewardEq?.slot ?? null,
      rewardItemRarity: rewardEq?.rarity ?? 4,
    });
    return {
      summary: rewardEq ? `${res.summary} · [${rewardEq.rarity}★ ${rewardEq.name}] 획득!` : res.summary,
    };
  }

  async forgeOrEnhanceEquipment(params: {
    readonly userId: string;
    readonly mode: "FORGE" | "ENHANCE" | "DISMANTLE";
    readonly equipmentId?: string | null;
    readonly slot?: EquipmentSlot | null;
  }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    if (params.mode === "FORGE") {
      const slot: EquipmentSlot = params.slot ?? "WEAPON";
      const rolled = rollForgedEquipment(slot);
      const res = await this.megaRepo.forgeOrEnhanceEquipmentAtomic({
        playerId: player.id,
        mode: "FORGE",
        itemCode: rolled.code,
        slot: rolled.slot,
        rarity: rolled.rarity,
      });
      return { summary: `대장간 단조 성공! [${rolled.rarity}★ ${rolled.name}] 주조 완료!`, raw: res.summary };
    }
    return this.megaRepo.forgeOrEnhanceEquipmentAtomic({
      playerId: player.id,
      mode: params.mode,
      equipmentId: params.equipmentId ?? null,
    });
  }

  async setAllianceDiplomacy(params: {
    readonly userId: string;
    readonly targetAllianceId: string;
    readonly stance: DiplomacyStance;
  }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.megaRepo.setAllianceDiplomacyAtomic({
      playerId: player.id,
      targetAllianceId: params.targetAllianceId,
      stance: params.stance,
    });
  }

  async trainGeneralExp(params: { readonly userId: string; readonly pgId: string }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.megaRepo.trainGeneralExpAtomic({ playerId: player.id, pgId: params.pgId });
  }

  async researchAcademyTech(params: { readonly userId: string; readonly techKey: AcademyTechKey }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    return this.megaRepo.researchAcademyTechAtomic({ playerId: player.id, techKey: params.techKey });
  }

  async emergencyDraftOrFieldSupply(params: {
    readonly userId: string;
    readonly mode: "EMERGENCY_DRAFT" | "FIELD_SUPPLY";
    readonly squadId?: string | null;
  }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    const todayStr = new Date().toISOString().slice(0, 10);
    return this.megaRepo.emergencyDraftOrFieldSupplyAtomic({
      playerId: player.id,
      mode: params.mode,
      todayStr,
      squadId: params.squadId ?? null,
    });
  }

  async buyMeritShop(params: { readonly userId: string; readonly itemId: string }) {
    const { player } = await resolvePlayer(this.worldRepo, this.playerRepo, params.userId);
    const spec = MERIT_SHOP_ITEMS.find((i) => i.id === params.itemId);
    if (!spec) throw new Error("존재하지 않는 전공 상점 상품입니다.");
    const rewardEq = spec.id === "MERIT_LEGEND_RELIC" ? pickEquipmentByRarity(5) : null;
    const res = await this.megaRepo.buyMeritShopAtomic({
      playerId: player.id,
      itemId: spec.id,
      meritCost: spec.cost,
      rewardItemCode: rewardEq?.code ?? null,
      rewardItemSlot: rewardEq?.slot ?? null,
    });
    return {
      summary: rewardEq ? `전공 상점 교환 완료! [5★ ${rewardEq.name}] 획득!` : res.summary,
    };
  }
}
