"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceProfessionSupport,
  evaluateAppointCityGovernor,
  evaluateCityLegionCommand,
  evaluateClaimNationFestivalReward,
  evaluateRelocateNationCapital,
  evaluateUpgradeThousandFief,
  hydrateAllianceGovernanceState,
  type AllianceGovernanceServerState,
  type AllianceProfessionSupportType,
  type CityLegionCommandType,
} from "@/domain/services/cheonha-nation-and-governance-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErr(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function loadPlayerContext() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) return { ok: false as const, error: "로그인이 필요합니다." };
  const snapshot = await container.getWorldSnapshot.execute(actor.userId);
  const player = snapshot.myPlayer;
  if (!player) return { ok: false as const, error: "군주 정보를 찾을 수 없습니다." };
  if (!player.allianceId) return { ok: false as const, error: "동맹에 가입된 상태에서만 이용할 수 있습니다." };

  const db = getGameAdminClient();
  const { data: row } = await db
    .schema("vertical_game")
    .from("players")
    .select("buildings_json, food, gold, tactic_points, merit_points, storage_cap, created_at")
    .eq("id", player.id)
    .maybeSingle();

  const prevBuildings =
    row?.buildings_json && typeof row.buildings_json === "object"
      ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return { ok: true as const, container, actor, snapshot, player, db, row, prevBuildings };
}

/** MOD-43A: 10레벨+(T1/T2) 성지로 국도 천도 (48h 쿨 · 서버 최대 9국 상한) */
export async function relocateNationCapitalAction(input: {
  readonly cityId: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ cityId: z.string().min(1) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 ID가 올바르지 않습니다." };

    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const city = ctx.snapshot.cities.find(
      (c) => c.id === parsed.data.cityId && c.ownerAllianceId === ctx.player.allianceId
    );
    if (!city) return { ok: false, error: "동맹이 점령 중인 성지만 국도로 지정할 수 있습니다." };

    const nowMs = Date.now();
    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, nowMs);
    const loops = (ctx.prevBuildings.alliance_loops ?? {}) as { nationFounded?: boolean };
    const evalRes = evaluateRelocateNationCapital({
      state,
      nationFounded: Boolean(loops.nationFounded),
      activeServerNationsCount: Math.min(9, ctx.snapshot.alliances.length),
      targetCityId: city.id,
      targetCityName: city.name,
      targetCityTier: city.tier,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `국도 천도 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-43B: S1 건국 축제 이벤트 보상 멱등 수령 */
export async function claimNationFestivalRewardAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>
> {
  try {
    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, nowMs);
    const loops = (ctx.prevBuildings.alliance_loops ?? {}) as { nationFounded?: boolean };
    const evalRes = evaluateClaimNationFestivalReward({
      state,
      nationFounded: Boolean(loops.nationFounded),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.floor(Number(ctx.row?.gold ?? ctx.player.resources.gold ?? 0) + evalRes.rewards.gold),
        tactic_points: Math.floor(Number(ctx.row?.tactic_points ?? ctx.player.tacticPoints ?? 0) + evalRes.rewards.tacticPoints),
        merit_points: Math.floor(Number(ctx.row?.merit_points ?? ctx.player.meritPoints ?? 0) + evalRes.rewards.meritPoints),
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `건국 축제 보상 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-43C: 성주 임명 */
export async function appointCityGovernorAction(input: {
  readonly cityId: string;
  readonly governorName: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>> {
  try {
    const parsed = z.object({ cityId: z.string().min(1), governorName: z.string().min(1).max(20) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성주 임명 파라미터가 올바르지 않습니다." };

    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const city = ctx.snapshot.cities.find(
      (c) => c.id === parsed.data.cityId && c.ownerAllianceId === ctx.player.allianceId
    );
    if (!city) return { ok: false, error: "동맹 점령 성지에만 성주를 임명할 수 있습니다." };

    const nowMs = Date.now();
    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, nowMs);
    const evalRes = evaluateAppointCityGovernor({
      state,
      cityId: city.id,
      cityName: city.name,
      governorName: parsed.data.governorName,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `성주 임명 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-43D: 성지 군단 컨트롤 (편입/추방/해산/파견) */
export async function executeCityLegionCommandAction(input: {
  readonly cityId: string;
  readonly command: CityLegionCommandType;
  readonly squadLabel: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        cityId: z.string().min(1),
        command: z.enum(["ENLIST", "DISMISS", "DISBAND", "DISPATCH"]),
        squadLabel: z.string().max(24),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 군단 명령 파라미터가 올바르지 않습니다." };

    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const city = ctx.snapshot.cities.find(
      (c) => c.id === parsed.data.cityId && c.ownerAllianceId === ctx.player.allianceId
    );
    if (!city) return { ok: false, error: "동맹 점령 성지에서만 군단 명령을 실행할 수 있습니다." };

    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, Date.now());
    const evalRes = evaluateCityLegionCommand({
      state,
      cityId: city.id,
      cityName: city.name,
      command: parsed.data.command,
      squadLabel: parsed.data.squadLabel,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `군단 명령 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-43E: 천호 봉읍(千戶 封邑) 승격 */
export async function upgradeThousandFiefAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>
> {
  try {
    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const ownedCitiesCount = ctx.snapshot.cities.filter((c) => c.ownerAllianceId === ctx.player.allianceId).length;
    const curGold = Math.floor(Number(ctx.row?.gold ?? ctx.player.resources.gold ?? 0));
    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, Date.now());
    const evalRes = evaluateUpgradeThousandFief({
      state,
      ownedCitiesCount,
      currentGold: curGold,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, curGold - evalRes.goldCost),
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `천호 봉읍 승격 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

/** MOD-43F: 동맹원 직업 스킬 지원 3종 (청낭 단약 증정[가입 12h 후] / 병참 군둔 채굴 / 신행 은신) */
export async function castAllianceProfessionSupportAction(input: {
  readonly supportType: AllianceProfessionSupportType;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly state: AllianceGovernanceServerState; readonly note: string }>> {
  try {
    const parsed = z
      .object({ supportType: z.enum(["QINGNANG_PILL", "SIKONG_MINE", "SHENXING_STEALTH"]) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "동맹 직업 지원 유형이 올바르지 않습니다." };

    const ctx = await loadPlayerContext();
    if (!ctx.ok) return ctx;

    const nowMs = Date.now();
    const state = hydrateAllianceGovernanceState(ctx.prevBuildings.alliance_governance, nowMs);
    const createdRaw = typeof ctx.row?.created_at === "string" ? ctx.row.created_at : null;
    const createdMs = createdRaw ? Date.parse(createdRaw) : 0;
    const allianceJoinedHours = createdMs > 0 ? Math.max(12, (nowMs - createdMs) / 3_600_000) : 24;

    const evalRes = evaluateAllianceProfessionSupport({
      state,
      supportType: parsed.data.supportType,
      allianceJoinedHours,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const cap = Math.max(50_000, Number(ctx.row?.storage_cap ?? ctx.player.storageCap ?? 50_000));
    const curFood = Math.floor(Number(ctx.row?.food ?? ctx.player.resources.food ?? 0));
    const curMerit = Math.floor(Number(ctx.row?.merit_points ?? ctx.player.meritPoints ?? 0));

    const { error } = await ctx.db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Math.min(cap, curFood + evalRes.bonusFood),
        merit_points: curMerit + evalRes.bonusMerit,
        buildings_json: {
          ...ctx.prevBuildings,
          alliance_governance: evalRes.nextState,
        },
      })
      .eq("id", ctx.player.id);
    if (error) return { ok: false, error: `동맹 직업 지원 저장 실패: ${error.message}` };

    const fresh = await ctx.container.getWorldSnapshot.execute(ctx.actor.userId);
    return { ok: true, data: { snapshot: fresh, state: evalRes.nextState, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}
