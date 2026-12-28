"use server";

import { createHash } from "crypto";
import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { buildQuickDevTestJoinPayload } from "@/domain/services/runtime-mode-policy";
import { SupabaseGameWorldRepository } from "@/infrastructure/repositories/supabase-game-world.repository";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";
import type { ActionResult } from "./game.actions";

const SetSpeedSchema = z.object({
  speedMultiplier: z.union([z.literal(1), z.literal(5), z.literal(10), z.literal(30)]),
});

const WarpTimeSchema = z.object({
  deltaHours: z.number().min(0.5).max(72),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "테스트 하네스 요청 처리 중 오류가 발생했습니다.";
}

/**
 * 1인 개발·테스트 하네스용 실시간 가변 배속 전환 서버 액션 (1x / 5x / 10x / 30x)
 * - 1순위: DB 원자 RPC (`vertical_game.rpc_set_season_speed`)로 누적 가상 초 적립 + 행군/수성 리스케일링
 * - 폴백: 마이그레이션 미적용 개발 환경에서는 `seasons.speed_multiplier` 안전 갱신
 */
export async function setSeasonSpeedAction(input: {
  readonly speedMultiplier: 1 | 5 | 10 | 30;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = SetSpeedSchema.parse(input);
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) {
      return { ok: false, error: "활성화된 시즌을 찾을 수 없습니다." };
    }
    if (season.isTestSandbox === false) {
      return { ok: false, error: "라이브 프로덕션 시즌에서는 배속을 변경할 수 없습니다." };
    }

    const db = getGameAdminClient();
    const { error: rpcError } = await db
      .schema("vertical_game")
      .rpc("rpc_set_season_speed", {
        p_season_id: season.id,
        p_new_speed: parsed.speedMultiplier,
        p_allow_live: false,
      });

    if (rpcError) {
      // 원격 DB에 아직 Sprint 10 마이그레이션이 적용되지 않은 로컬/스테이징 환경을 위한 안전 폴백
      const { error: fallbackError } = await db
        .schema("vertical_game")
        .from("seasons")
        .update({ speed_multiplier: parsed.speedMultiplier })
        .eq("id", season.id);
      if (fallbackError) {
        return { ok: false, error: `배속 변경 실패: ${fallbackError.message}` };
      }
    }

    const snapshot = await container.getWorldSnapshot.execute(actor?.userId ?? null);
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 테스트 샌드박스 전용 가상 연대기 타임워프 서버 액션 (+N시간 즉시 점프)
 */
export async function warpSeasonTimeAction(input: {
  readonly deltaHours: number;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = WarpTimeSchema.parse(input);
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) {
      return { ok: false, error: "활성화된 시즌을 찾을 수 없습니다." };
    }
    if (season.isTestSandbox === false) {
      return { ok: false, error: "라이브 프로덕션 시즌에서는 타임워프를 사용할 수 없습니다." };
    }

    const db = getGameAdminClient();
    const { error } = await db
      .schema("vertical_game")
      .rpc("rpc_warp_season_time", {
        p_season_id: season.id,
        p_delta_hours: parsed.deltaHours,
      });

    if (error) {
      return { ok: false, error: `타임워프 RPC 호출 실패: ${error.message}` };
    }

    const snapshot = await container.getWorldSnapshot.execute(actor?.userId ?? null);
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

const DevGrantResourcesSchema = z.object({
  resourceAmount: z.number().int().min(1000).max(500000).default(50000),
  reserveTroops: z.number().int().min(0).max(100000).default(5000),
});

/**
 * 실서버 DEV 테스트 샌드박스 전용: 전 자원 + 예비병 DB 직접 지급 (새로고침해도 100% 영속화)
 */
export async function devGrantResourcesServerAction(input?: {
  readonly resourceAmount?: number;
  readonly reserveTroops?: number;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = DevGrantResourcesSchema.parse(input ?? {});
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) return { ok: false, error: "활성화된 시즌을 찾을 수 없습니다." };
    if (season.isTestSandbox === false) {
      return { ok: false, error: "라이브 프로덕션 시즌에서는 DEV 자원 지급을 사용할 수 없습니다." };
    }

    const db = getGameAdminClient();
    const { data: playerRow, error: fetchErr } = await db
      .schema("vertical_game")
      .from("players")
      .select("id, food, wood, iron, stone, reserve_troops, max_reserve_troops, storage_cap")
      .eq("season_id", season.id)
      .eq("user_id", actor.userId)
      .maybeSingle();

    if (fetchErr || !playerRow) {
      return { ok: false, error: "시즌에 참전한 군주 정보를 찾을 수 없습니다." };
    }

    const row = playerRow as {
      id: string;
      food: number;
      wood: number;
      iron: number;
      stone: number;
      reserve_troops: number;
      max_reserve_troops: number;
      storage_cap: number;
    };
    const cap = Math.max(Number(row.storage_cap ?? 70000), Number(row.food ?? 0) + parsed.resourceAmount);
    const maxReserve = Math.max(
      Number(row.max_reserve_troops ?? 6000),
      Number(row.reserve_troops ?? 0) + parsed.reserveTroops
    );
    const { error: updErr } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Math.min(cap, Number(row.food ?? 0) + parsed.resourceAmount),
        wood: Math.min(cap, Number(row.wood ?? 0) + parsed.resourceAmount),
        iron: Math.min(cap, Number(row.iron ?? 0) + parsed.resourceAmount),
        stone: Math.min(cap, Number(row.stone ?? 0) + parsed.resourceAmount),
        reserve_troops: Math.min(maxReserve, Number(row.reserve_troops ?? 0) + parsed.reserveTroops),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    if (updErr) {
      return { ok: false, error: `DEV 자원 지급 실패: ${updErr.message}` };
    }

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * 실서버 DEV 테스트 샌드박스 전용: 보유 전 무장 체력 100/100 DB 직접 회복
 */
export async function devRestoreAllStaminaServerAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) return { ok: false, error: "활성화된 시즌을 찾을 수 없습니다." };
    if (season.isTestSandbox === false) {
      return { ok: false, error: "라이브 프로덕션 시즌에서는 DEV 체력 회복을 사용할 수 없습니다." };
    }

    const db = getGameAdminClient();
    const { data: playerRow, error: fetchErr } = await db
      .schema("vertical_game")
      .from("players")
      .select("id")
      .eq("season_id", season.id)
      .eq("user_id", actor.userId)
      .maybeSingle();

    if (fetchErr || !playerRow) {
      return { ok: false, error: "시즌에 참전한 군주 정보를 찾을 수 없습니다." };
    }

    const playerId = (playerRow as { id: string }).id;
    const { error: updErr } = await db
      .schema("vertical_game")
      .from("player_generals")
      .update({ stamina: 100 })
      .eq("player_id", playerId);

    if (updErr) {
      return { ok: false, error: `DEV 체력 회복 실패: ${updErr.message}` };
    }

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

const DEV_SANDBOX_EMAIL = "slg-dev-sandbox@posmul.local";

function deriveDevSandboxPassword(): string {
  const seed = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "posmul-slg-dev-fallback";
  const digest = createHash("sha256")
    .update(`${seed}:slg-dev-sandbox-v1`)
    .digest("hex")
    .slice(0, 24);
  return `${digest}Aa1!`;
}

/**
 * 실서버 DEV 테스트 샌드박스 전용: 익명 로그인(signInAnonymously) 비활성화·Rate Limit 우회 1클릭 입장
 * - service_role로 전용 DEV 테스트 계정을 보장하고 서버에서 직접 Supabase SSR 세션 쿠키(.posmul.com)를 발급
 * - 정식 라이브 시즌(isTestSandbox === false)에서는 즉시 차단
 */
export async function devQuickEnterAction(): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly email: string;
    readonly nickname: string;
  }>
> {
  try {
    const worldRepo = new SupabaseGameWorldRepository();
    const season = await worldRepo.getActiveSeason();
    if (!season) return { ok: false, error: "활성화된 시즌을 찾을 수 없습니다." };
    if (season.isTestSandbox === false) {
      return {
        ok: false,
        error: "라이브 프로덕션 시즌에서는 DEV 빠른 입장을 사용할 수 없습니다. PosMul 계정으로 로그인해 주세요.",
      };
    }

    const devPassword = deriveDevSandboxPassword();
    const supabase = await createServerSupabaseClient();
    let signInRes = await supabase.auth.signInWithPassword({
      email: DEV_SANDBOX_EMAIL,
      password: devPassword,
    });

    if (signInRes.error || !signInRes.data.user) {
      const admin = getGameAdminClient();
      const createRes = await admin.auth.admin.createUser({
        email: DEV_SANDBOX_EMAIL,
        password: devPassword,
        email_confirm: true,
        user_metadata: { role: "slg_dev_sandbox" },
      });

      if (createRes.error) {
        const listRes = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const existingUser = listRes.data?.users?.find(
          (u) => u.email?.toLowerCase() === DEV_SANDBOX_EMAIL
        );
        if (!existingUser) {
          return { ok: false, error: `DEV 테스트 계정 준비 실패: ${createRes.error.message}` };
        }
        const updRes = await admin.auth.admin.updateUserById(existingUser.id, {
          password: devPassword,
          email_confirm: true,
        });
        if (updRes.error) {
          return { ok: false, error: `DEV 테스트 계정 갱신 실패: ${updRes.error.message}` };
        }
      }

      signInRes = await supabase.auth.signInWithPassword({
        email: DEV_SANDBOX_EMAIL,
        password: devPassword,
      });
      if (signInRes.error || !signInRes.data.user) {
        return {
          ok: false,
          error: `DEV 테스트 세션 로그인 실패: ${signInRes.error?.message ?? "unknown"}`,
        };
      }
    }

    const userId = signInRes.data.user.id;
    const container = createGameContainer();
    const payload = buildQuickDevTestJoinPayload(Date.now());
    const player = await container.joinSeason.execute({
      userId,
      nickname: payload.nickname,
      loungeFaction: payload.loungeFaction,
      loungeRole: payload.loungeRole,
      starterGeneralCode: payload.starterGeneralCode,
    });
    const snapshot = await container.getWorldSnapshot.execute(userId);

    return {
      ok: true,
      data: {
        snapshot,
        email: DEV_SANDBOX_EMAIL,
        nickname: player.nickname,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

const EmailAuthSchema = z.object({
  mode: z.enum(["signin", "signup"]),
  email: z.string().trim().email("올바른 이메일 주소를 입력해 주세요."),
  password: z.string().min(6, "비밀번호는 6자 이상으로 입력해 주세요."),
});

/**
 * 서버 권위 이메일 로그인/회원가입 액션
 * - 브라우저 쿠키 충돌 없이 서버 응답 Set-Cookie(.posmul.com)로 세션을 직접 기록하고 즉시 스냅샷 반환
 */
export async function emailAuthServerAction(input: {
  readonly mode: "signin" | "signup";
  readonly email: string;
  readonly password: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto | null;
    readonly email: string;
    readonly needsEmailConfirm: boolean;
  }>
> {
  try {
    const parsed = EmailAuthSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "입력 형식이 올바르지 않습니다." };
    }

    const supabase = await createServerSupabaseClient();
    if (parsed.data.mode === "signin") {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error || !data.user) {
        return { ok: false, error: error?.message ?? "로그인에 실패했습니다." };
      }
      const container = createGameContainer();
      const snapshot = await container.getWorldSnapshot.execute(data.user.id);
      return {
        ok: true,
        data: {
          snapshot,
          email: data.user.email ?? parsed.data.email,
          needsEmailConfirm: false,
        },
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    if (data.session && data.user) {
      const container = createGameContainer();
      const snapshot = await container.getWorldSnapshot.execute(data.user.id);
      return {
        ok: true,
        data: {
          snapshot,
          email: data.user.email ?? parsed.data.email,
          needsEmailConfirm: false,
        },
      };
    }
    return {
      ok: true,
      data: {
        snapshot: null,
        email: parsed.data.email,
        needsEmailConfirm: true,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
