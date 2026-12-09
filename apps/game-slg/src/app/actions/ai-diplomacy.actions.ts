"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import {
  evaluateAiDiplomacyCard,
  type AiDiplomacyCardType,
  type AiTierLayer,
} from "@/domain/services/ai-ecosystem-policy";
import { SupabaseGameWorldRepository } from "@/infrastructure/repositories/supabase-game-world.repository";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

export interface AiFactionDiplomacyView {
  readonly id: string;
  readonly playerId: string;
  readonly displayTitle: string;
  readonly tier: AiTierLayer;
  readonly diplomacyOpen: boolean;
  readonly isRetired: boolean;
  readonly trustScore: number;
  readonly activePactCode: string | null;
  readonly betrayalCount: number;
  readonly latestProclamation: string | null;
}

export interface SendAiDiplomacyResult {
  readonly accepted: boolean;
  readonly nextTrust: number;
  readonly nextStance: string;
  readonly letter: string;
  readonly factions: ReadonlyArray<AiFactionDiplomacyView>;
}

const DiplomacyCardSchema = z.object({
  aiFactionId: z.string().uuid(),
  card: z.enum(["GIFT_GRAIN", "PROPOSE_NAP", "REQUEST_JOINT_RALLY", "SOW_DISCORD"]),
  grainOffered: z.number().int().min(500).max(5000).optional(),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "외교 처리 중 알 수 없는 오류가 발생했습니다.";
}

async function loadAiFactionsState(seasonId: string, myPlayerId: string | null, myAllianceId: string | null): Promise<AiFactionDiplomacyView[]> {
  const db = getGameAdminClient();

  const [factionsRes, directivesRes, relationsRes] = await Promise.all([
    db
      .schema("vertical_game")
      .from("ai_factions")
      .select("id, player_id, tier, display_title, diplomacy_open, is_retired")
      .eq("season_id", seasonId)
      .order("tier", { ascending: true }),
    db
      .schema("vertical_game")
      .from("ai_strategic_directives")
      .select("ai_faction_id, proclamation_ko, issued_at")
      .eq("season_id", seasonId)
      .order("issued_at", { ascending: false })
      .limit(30),
    myPlayerId || myAllianceId
      ? db
          .schema("vertical_game")
          .from("ai_diplomacy_relations")
          .select("ai_faction_id, target_alliance_id, target_player_id, trust_score, active_pact_code, betrayal_count")
          .eq("season_id", seasonId)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const latestByFaction = new Map<string, string>();
  for (const d of directivesRes.data ?? []) {
    if (!latestByFaction.has(d.ai_faction_id)) {
      latestByFaction.set(d.ai_faction_id, d.proclamation_ko);
    }
  }

  const relByFaction = new Map<
    string,
    { readonly trustScore: number; readonly activePactCode: string | null; readonly betrayalCount: number }
  >();
  for (const r of relationsRes.data ?? []) {
    const matched =
      (myAllianceId && r.target_alliance_id === myAllianceId) ||
      (myPlayerId && r.target_player_id === myPlayerId);
    if (matched) {
      relByFaction.set(r.ai_faction_id, {
        trustScore: Number(r.trust_score ?? 0),
        activePactCode: r.active_pact_code ?? null,
        betrayalCount: Number(r.betrayal_count ?? 0),
      });
    }
  }

  return (factionsRes.data ?? []).map((f) => {
    const rel = relByFaction.get(f.id);
    return {
      id: f.id,
      playerId: f.player_id,
      displayTitle: f.display_title,
      tier: f.tier as AiTierLayer,
      diplomacyOpen: Boolean(f.diplomacy_open),
      isRetired: Boolean(f.is_retired),
      trustScore: rel?.trustScore ?? 0,
      activePactCode: rel?.activePactCode ?? null,
      betrayalCount: rel?.betrayalCount ?? 0,
      latestProclamation: latestByFaction.get(f.id) ?? null,
    };
  });
}

/** 현재 시즌 AI 세력 및 중립 군벌 외교 상태 조회 */
export async function getAiWarlordDiplomacyStateAction(): Promise<
  ActionResult<ReadonlyArray<AiFactionDiplomacyView>>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) return { ok: false, error: "활성 시즌이 없습니다." };

    let myPlayerId: string | null = null;
    let myAllianceId: string | null = null;
    if (actor) {
      const db = getGameAdminClient();
      const { data: me } = await db
        .schema("vertical_game")
        .from("players")
        .select("id, alliance_id")
        .eq("season_id", season.id)
        .eq("user_id", actor.userId)
        .maybeSingle();
      myPlayerId = me?.id ?? null;
      myAllianceId = me?.alliance_id ?? null;
    }

    const factions = await loadAiFactionsState(season.id, myPlayerId, myAllianceId);
    return { ok: true, data: factions };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** Zero-Free-Text 구조화 외교 카드 발송 (결정론 룰 엔진 100% 판정 + 역사 서신 회신) */
export async function sendAiDiplomacyCardAction(input: {
  readonly aiFactionId: string;
  readonly card: AiDiplomacyCardType;
  readonly grainOffered?: number;
}): Promise<ActionResult<SendAiDiplomacyResult>> {
  try {
    const parsed = DiplomacyCardSchema.parse(input);
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인한 군주만 외교 사절을 보낼 수 있습니다." };

    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) return { ok: false, error: "활성 시즌이 없습니다." };

    const db = getGameAdminClient();
    const { data: me } = await db
      .schema("vertical_game")
      .from("players")
      .select("id, alliance_id, food")
      .eq("season_id", season.id)
      .eq("user_id", actor.userId)
      .maybeSingle();

    if (!me) return { ok: false, error: "시즌에 참전한 군주 정보를 찾을 수 없습니다." };

    const { data: faction } = await db
      .schema("vertical_game")
      .from("ai_factions")
      .select("id, tier, display_title, is_retired")
      .eq("id", parsed.aiFactionId)
      .eq("season_id", season.id)
      .maybeSingle();

    if (!faction) return { ok: false, error: "대상 AI 세력을 찾을 수 없습니다." };
    if (faction.is_retired) return { ok: false, error: "이미 중원에서 양위 퇴장한 군벌입니다." };

    const grainCost = parsed.card === "GIFT_GRAIN" ? parsed.grainOffered ?? 1000 : 0;
    if (grainCost > 0 && Number(me.food) < grainCost) {
      return { ok: false, error: `군량(${grainCost.toLocaleString()})이 부족합니다.` };
    }

    // 기존 외교 관계 조회
    const relQuery = db
      .schema("vertical_game")
      .from("ai_diplomacy_relations")
      .select("id, trust_score, betrayal_count")
      .eq("season_id", season.id)
      .eq("ai_faction_id", faction.id);

    const { data: existingRel } = me.alliance_id
      ? await relQuery.eq("target_alliance_id", me.alliance_id).maybeSingle()
      : await relQuery.eq("target_player_id", me.id).maybeSingle();

    const currentTrust = Number(existingRel?.trust_score ?? 0);
    const betrayalCount = Number(existingRel?.betrayal_count ?? 0);

    const verdict = evaluateAiDiplomacyCard({
      card: parsed.card,
      layer: faction.tier as AiTierLayer,
      currentTrust,
      isOathbreaker: betrayalCount >= 2,
      grainOffered: grainCost || undefined,
    });

    // 군량 헌납 수락 시 식량 차감
    if (grainCost > 0 && verdict.accepted) {
      await db
        .schema("vertical_game")
        .from("players")
        .update({ food: Math.max(0, Number(me.food) - grainCost) })
        .eq("id", me.id);
    }

    const pactCode =
      verdict.accepted && parsed.card === "PROPOSE_NAP"
        ? "NAP_24H"
        : verdict.accepted && parsed.card === "REQUEST_JOINT_RALLY"
          ? "JOINT_SIEGE"
          : null;

    if (existingRel) {
      await db
        .schema("vertical_game")
        .from("ai_diplomacy_relations")
        .update({
          trust_score: verdict.nextTrust,
          ...(pactCode ? { active_pact_code: pactCode, pact_expires_at: new Date(Date.now() + 86400_000).toISOString() } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingRel.id);
    } else {
      await db.schema("vertical_game").from("ai_diplomacy_relations").insert({
        season_id: season.id,
        ai_faction_id: faction.id,
        target_alliance_id: me.alliance_id ?? null,
        target_player_id: me.alliance_id ? null : me.id,
        trust_score: verdict.nextTrust,
        active_pact_code: pactCode,
        pact_expires_at: pactCode ? new Date(Date.now() + 86400_000).toISOString() : null,
      });
    }

    const factions = await loadAiFactionsState(season.id, me.id, me.alliance_id ?? null);
    return {
      ok: true,
      data: {
        accepted: verdict.accepted,
        nextTrust: verdict.nextTrust,
        nextStance: verdict.nextStance,
        letter: verdict.fallbackLetter,
        factions,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
