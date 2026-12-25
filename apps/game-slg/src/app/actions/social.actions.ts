"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { ActionResult } from "./game.actions";

const PostChatSchema = z.object({
  channel: z.enum(["WORLD", "ALLIANCE"]),
  message: z.string().trim().min(1, "메시지를 입력하세요.").max(220, "메시지는 220자 이내로 입력하세요."),
});

const AttackWorldBossSchema = z.object({
  bossId: z.string().uuid(),
  squadId: z.string().uuid(),
});

const ClaimChronicleSchema = z.object({
  chapterId: z.string().trim().min(2).max(64),
});

const CreateRallySchema = z.object({
  squadId: z.string().uuid(),
  targetQ: z.number().int().min(0).max(119),
  targetR: z.number().int().min(0).max(119),
  targetName: z.string().trim().min(1, "집결 목표명을 입력하세요.").max(48),
  targetBossId: z.string().uuid().nullable().optional(),
  targetCityId: z.string().uuid().nullable().optional(),
});

const JoinRallySchema = z.object({
  rallyId: z.string().uuid(),
  squadId: z.string().uuid(),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 알 수 없는 오류가 발생했습니다.";
}

export async function postChatMessageAction(input: {
  channel: "WORLD" | "ALLIANCE";
  message: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = PostChatSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "채팅 입력 오류" };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.postChatMessage.execute({
      userId: actor.userId,
      channel: parsed.data.channel,
      message: parsed.data.message,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function attackWorldBossAction(input: {
  bossId: string;
  squadId: string;
}): Promise<
  ActionResult<{
    readonly summary: string;
    readonly defeated: boolean;
    readonly rewardItemCode: string | null;
    readonly snapshot: WorldSnapshotDto;
  }>
> {
  try {
    const parsed = AttackWorldBossSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "보스 토벌 요청 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.attackWorldBoss.execute({
      userId: actor.userId,
      bossId: parsed.data.bossId,
      squadId: parsed.data.squadId,
    });
    return {
      ok: true,
      data: {
        summary: res.summary,
        defeated: res.defeated,
        rewardItemCode: res.rewardItemCode,
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function claimChronicleAction(input: {
  chapterId: string;
}): Promise<ActionResult<{ readonly summary: string; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = ClaimChronicleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "유효하지 않은 천하대세 장 ID입니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.claimChronicle.execute({
      userId: actor.userId,
      chapterId: parsed.data.chapterId,
    });
    return {
      ok: true,
      data: {
        summary: res.summary,
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function createRallyAction(input: {
  squadId: string;
  targetQ: number;
  targetR: number;
  targetName: string;
  targetBossId?: string | null;
  targetCityId?: string | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = CreateRallySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "집결 선포 입력 오류" };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.createRally.execute({
      userId: actor.userId,
      squadId: parsed.data.squadId,
      targetQ: parsed.data.targetQ,
      targetR: parsed.data.targetR,
      targetName: parsed.data.targetName,
      targetBossId: parsed.data.targetBossId ?? null,
      targetCityId: parsed.data.targetCityId ?? null,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function joinRallyAction(input: {
  rallyId: string;
  squadId: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = JoinRallySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "집결 합류 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.joinRally.execute({
      userId: actor.userId,
      rallyId: parsed.data.rallyId,
      squadId: parsed.data.squadId,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

const RecallSquadSchema = z.object({
  squadId: z.string().uuid(),
});

const UpdateQolSettingsSchema = z.object({
  autoRecruit: z.boolean().optional(),
  autoHeal: z.boolean().optional(),
  autoAbandonLowest: z.boolean().optional(),
  squadId: z.string().uuid().optional(),
  autoReturn: z.boolean().optional(),
  autoRefill: z.boolean().optional(),
});

export async function recallSquadAction(input: {
  squadId: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = RecallSquadSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "철수할 부대 정보가 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.recallSquad.execute({
      userId: actor.userId,
      squadId: parsed.data.squadId,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateQolSettingsAction(input: {
  autoRecruit?: boolean;
  autoHeal?: boolean;
  autoAbandonLowest?: boolean;
  squadId?: string;
  autoReturn?: boolean;
  autoRefill?: boolean;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = UpdateQolSettingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "자동화 설정 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.updateQolSettings.execute({
      userId: actor.userId,
      autoRecruit: parsed.data.autoRecruit,
      autoHeal: parsed.data.autoHeal,
      autoAbandonLowest: parsed.data.autoAbandonLowest,
      squadId: parsed.data.squadId,
      autoReturn: parsed.data.autoReturn,
      autoRefill: parsed.data.autoRefill,
    });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
