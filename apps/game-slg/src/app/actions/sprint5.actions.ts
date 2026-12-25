"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  AllianceTechKey,
  MapBookmark,
  OfficerRole,
  ScoutReportEntry,
} from "@/domain/entities/game-models";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 알 수 없는 오류가 발생했습니다.";
}

export async function scoutTileAction(input: {
  q: number;
  r: number;
}): Promise<ActionResult<{ readonly scoutEntry: ScoutReportEntry; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z.object({ q: z.number().int().min(0).max(119), r: z.number().int().min(0).max(119) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "정찰 좌표가 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.scoutTile.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: { scoutEntry: res.scoutEntry, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function collectTaxAction(): Promise<
  ActionResult<{ readonly goldGained: number; readonly dailyTaxCount: number; readonly snapshot: WorldSnapshotDto }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.collectTax.execute({ userId: actor.userId });
    return { ok: true, data: { ...res, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function assignOfficerAction(input: {
  role: OfficerRole;
  pgId: string | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        role: z.enum(["FOOD", "WOOD", "IRON", "STONE", "RECRUIT", "TAX"]),
        pgId: z.string().uuid().nullable(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "내정관 위임 정보가 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.assignOfficer.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function awakenOrUpgradeTacticAction(input: {
  pgId: string;
  mode: "AWAKEN" | "UPGRADE_TACTIC";
}): Promise<ActionResult<{ readonly summary: string; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z
      .object({
        pgId: z.string().uuid(),
        mode: z.enum(["AWAKEN", "UPGRADE_TACTIC"]),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "장수 강화 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.awakenOrUpgradeTactic.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: { summary: res.summary, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function donateAllianceTechAction(input: {
  techKey: AllianceTechKey;
  resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
  amount: number;
}): Promise<ActionResult<{ readonly summary: string; readonly leveledUp: boolean; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const parsed = z
      .object({
        techKey: z.enum(["production", "march_speed", "siege", "territory"]),
        resourceType: z.enum(["FOOD", "WOOD", "IRON", "STONE"]),
        amount: z.number().int().min(500).max(5000),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "연맹 기술 기부 입력값이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await container.donateAllianceTech.execute({ userId: actor.userId, ...parsed.data });
    return { ok: true, data: { ...res, snapshot: await container.getWorldSnapshot.execute(actor.userId) } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateAllianceNoticeAction(input: {
  notice: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z.object({ notice: z.string().max(200) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "연맹 법령은 200자 이내로 입력하세요." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.updateAllianceNotice.execute({ userId: actor.userId, notice: parsed.data.notice });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function saveBookmarksAction(input: {
  bookmarks: ReadonlyArray<MapBookmark>;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        bookmarks: z
          .array(
            z.object({
              id: z.string().min(1).max(64),
              q: z.number().int().min(0).max(119),
              r: z.number().int().min(0).max(119),
              label: z.string().trim().min(1).max(24),
              kind: z.enum(["ALLY", "ENEMY", "RESOURCE", "RALLY"]),
            })
          )
          .max(12),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "좌표 북마크 형식이 올바르지 않습니다." };
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    await container.saveBookmarks.execute({ userId: actor.userId, bookmarks: parsed.data.bookmarks });
    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
