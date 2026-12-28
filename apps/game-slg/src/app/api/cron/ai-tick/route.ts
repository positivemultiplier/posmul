import { NextResponse } from "next/server";
import {
  computeAiScaleBudget,
  computeAiSpeedSyncTiming,
  type AiTierLayer,
} from "@/domain/services/ai-ecosystem-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";

interface AiFactionRow {
  readonly id: string;
  readonly player_id: string;
  readonly tier: AiTierLayer;
  readonly persona_code: string;
  readonly display_title: string;
  readonly is_retired: boolean;
}

interface HexNeighborRow {
  readonly q: number;
  readonly r: number;
  readonly terrain: string;
  readonly owner_player_id: string | null;
}

const HEX_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

const RULE_PROCLAMATIONS: Readonly<Record<string, string>> = {
  L1_EMPIRE: "천명을 받들어 중원 요충지로 선봉 군단을 진군시키노라!",
  L2_WARLORD: "우리 군벌은 영토의 안정을 꾀하며 신의를 지키는 연맹과 외교의 문을 열어두겠소.",
  L3_GIMMICK: "전장의 폭풍이 일어난다! 요충지 주변 경계를 강화하라!",
};

async function runAiTick(request: Request): Promise<NextResponse> {
  const startedAt = Date.now();
  const db = getGameAdminClient();

  const { data: season, error: seasonErr } = await db
    .schema("vertical_game")
    .from("seasons")
    .select("id, code, map_size, speed_multiplier, is_test_sandbox, active_user_override")
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (seasonErr || !season) {
    return NextResponse.json(
      { ok: false, error: seasonErr?.message ?? "활성 시즌 없음" },
      { status: 404 }
    );
  }

  // 라이브 시즌에서는 CRON_SECRET 검증 필수 (테스트 샌드박스에서는 개발자 즉시 실행 허용)
  if (!season.is_test_sandbox) {
    const secret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    if (secret && authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  // 1. 비차단 CAS 리스 선점 (동시 틱 중복 실행 원천 방지)
  const leaseOwner = `ai-tick-${startedAt}-${Math.floor(Math.random() * 10000)}`;
  const { data: leaseAcquired, error: leaseErr } = await db
    .schema("vertical_game")
    .rpc("rpc_claim_ai_tick_lease", {
      p_season_id: season.id,
      p_owner: leaseOwner,
      p_lease_seconds: 15,
    });

  if (leaseErr) {
    return NextResponse.json({ ok: false, error: `리스 RPC 오류: ${leaseErr.message}` }, { status: 500 });
  }
  if (!leaseAcquired) {
    return NextResponse.json({ ok: true, skipped: true, reason: "다른 AI 틱 워커가 실행 중입니다." });
  }

  // 2. 활성 유저 수 산출 → 인원 비례 탄력 AI 예산 & 배속 동기화 계산
  const { count: realUserCount } = await db
    .schema("vertical_game")
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("season_id", season.id)
    .eq("faction_type", "USER");

  const activeUsers = Math.max(1, Number(season.active_user_override ?? realUserCount ?? 1));
  const speed = Number(season.speed_multiplier ?? 1);
  const budget = computeAiScaleBudget(activeUsers);
  const timing = computeAiSpeedSyncTiming(speed);

  // 3. AI 세력 목록 조회 (없으면 기존 AI 플레이어로부터 자동 초기화)
  const { data: existingFactions } = await db
    .schema("vertical_game")
    .from("ai_factions")
    .select("id, player_id, tier, persona_code, display_title, is_retired")
    .eq("season_id", season.id);

  let factions = (existingFactions ?? []) as AiFactionRow[];
  if (factions.length === 0) {
    const { data: aiPlayers } = await db
      .schema("vertical_game")
      .from("players")
      .select("id, nickname, ai_tier")
      .eq("season_id", season.id)
      .eq("faction_type", "AI");

    for (const p of aiPlayers ?? []) {
      const tier: AiTierLayer =
        p.ai_tier === "L2_WARLORD" || p.ai_tier === "L3_GIMMICK" ? p.ai_tier : "L1_EMPIRE";
      const { data: inserted } = await db
        .schema("vertical_game")
        .from("ai_factions")
        .upsert(
          {
            season_id: season.id,
            player_id: p.id,
            tier,
            persona_code: p.nickname.slice(0, 12),
            display_title: p.nickname,
            diplomacy_open: tier === "L2_WARLORD",
            retreat_threshold_users: tier === "L2_WARLORD" ? 350 : null,
          },
          { onConflict: "player_id" }
        )
        .select("id, player_id, tier, persona_code, display_title, is_retired")
        .maybeSingle();
      if (inserted) factions.push(inserted as AiFactionRow);
    }
  }

  let actionsExecuted = 0;
  const actionNotes: string[] = [];

  for (const faction of factions) {
    // 350명+ 중립 군벌 자동 양위 퇴장 처리
    if (faction.tier === "L2_WARLORD" && budget.warlordsRetired && !faction.is_retired) {
      await db
        .schema("vertical_game")
        .from("ai_factions")
        .update({ is_retired: true, updated_at: new Date().toISOString() })
        .eq("id", faction.id);
      actionNotes.push(`${faction.display_title} 중립 군벌 양위 퇴장`);
      continue;
    }
    if (faction.is_retired) continue;

    // 0원 결정론 룰 엔진: 현재 보유 영토 경계에서 빈 중립 자원지 1칸 확장
    const { data: ownedTiles } = await db
      .schema("vertical_game")
      .from("hex_tiles")
      .select("q, r")
      .eq("season_id", season.id)
      .eq("owner_player_id", faction.player_id)
      .limit(30);

    const tileCount = ownedTiles?.length ?? 0;
    const maxTilesForFaction = faction.tier === "L2_WARLORD" ? 14 : 24;

    if (ownedTiles && ownedTiles.length > 0 && tileCount < maxTilesForFaction) {
      const mapSize = Math.max(40, Number(season.map_size ?? 120));
      const anchor = ownedTiles[Math.floor(Math.random() * ownedTiles.length)];
      if (anchor) {
        const candidates = HEX_DIRS.map(([dq, dr]) => ({ q: anchor.q + dq, r: anchor.r + dr })).filter(
          (c) => c.q >= 0 && c.q < mapSize && c.r >= 0 && c.r < mapSize
        );
        for (const cand of candidates) {
          const { data: tile } = await db
            .schema("vertical_game")
            .from("hex_tiles")
            .select("q, r, terrain, owner_player_id")
            .eq("season_id", season.id)
            .eq("q", cand.q)
            .eq("r", cand.r)
            .maybeSingle();

          const row = tile as HexNeighborRow | null;
          if (
            row &&
            row.owner_player_id === null &&
            row.terrain !== "MOUNTAIN" &&
            row.terrain !== "RIVER" &&
            row.terrain !== "CITY" &&
            row.terrain !== "PASS"
          ) {
            await db
              .schema("vertical_game")
              .from("hex_tiles")
              .update({
                owner_player_id: faction.player_id,
                captured_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              })
              .eq("season_id", season.id)
              .eq("q", row.q)
              .eq("r", row.r)
              .is("owner_player_id", null);

            await db.schema("vertical_game").from("ai_strategic_directives").insert({
              season_id: season.id,
              ai_faction_id: faction.id,
              valid_until: new Date(Date.now() + timing.ruleTickIntervalSeconds * 1000 * 3).toISOString(),
              directive_type: "EXPAND",
              target_q: row.q,
              target_r: row.r,
              proclamation_ko: `${faction.display_title}: (${row.q}, ${row.r}) 전초지를 접수하였다! ${RULE_PROCLAMATIONS[faction.tier] ?? ""}`,
              source_layer: "RULE_ENGINE",
              token_cost_estimate: 0,
            });

            actionsExecuted += 1;
            actionNotes.push(`${faction.display_title}→(${row.q},${row.r})`);
            break;
          }
        }
      }
    }
  }

  const durationMs = Date.now() - startedAt;
  const summary =
    actionNotes.length > 0
      ? `AI 틱 완료 (${actionsExecuted}건): ${actionNotes.join(", ")}`
      : `AI 틱 정상 순찰 (유저 ${activeUsers}명 · 예산 ${budget.totalSquads}부대)`;

  await db.schema("vertical_game").from("ai_tick_logs").insert({
    season_id: season.id,
    speed_multiplier: speed,
    active_users: activeUsers,
    actions_executed: actionsExecuted,
    llm_calls: 0,
    duration_ms: durationMs,
    summary,
  });

  return NextResponse.json({
    ok: true,
    seasonCode: season.code,
    speedMultiplier: speed,
    activeUsers,
    budget,
    timing,
    actionsExecuted,
    durationMs,
    summary,
  });
}

export async function POST(request: Request) {
  return runAiTick(request);
}

export async function GET(request: Request) {
  return runAiTick(request);
}
