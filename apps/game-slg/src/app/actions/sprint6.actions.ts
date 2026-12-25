"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { AcademyTechKey, DiplomacyStance, EquipmentSlot } from "@/domain/entities/game-models";
import type { ActionResult } from "./game.actions";

function toErr(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

async function runMega<T extends { readonly summary: string }>(
  fn: (c: ReturnType<typeof createGameContainer>, userId: string) => Promise<T>
): Promise<ActionResult<{ readonly summary: string; readonly snapshot: WorldSnapshotDto }>> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const res = await fn(container, actor.userId);
    return {
      ok: true,
      data: { summary: res.summary, snapshot: await container.getWorldSnapshot.execute(actor.userId) },
    };
  } catch (err) {
    return { ok: false, error: toErr(err) };
  }
}

export async function relocateCapitalAction(input: { targetQ: number; targetR: number }) {
  const parsed = z.object({ targetQ: z.number().int().min(0).max(119), targetR: z.number().int().min(0).max(119) }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "유효하지 않은 천도 좌표입니다." };
  return runMega((c, userId) => c.sprint6.relocateCapital({ userId, ...parsed.data }));
}

export async function activatePeaceShieldAction() {
  return runMega((c, userId) => c.sprint6.activatePeaceShield({ userId }));
}

export async function claimMailAction(input: { mailId: string }) {
  const parsed = z.object({ mailId: z.string().min(1).max(64) }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "유효하지 않은 서신 ID입니다." };
  return runMega((c, userId) => c.sprint6.claimMail({ userId, mailId: parsed.data.mailId }));
}

export async function dailyCheckinAction() {
  return runMega((c, userId) => c.sprint6.dailyCheckin({ userId }));
}

export async function forgeOrEnhanceEquipmentAction(input: {
  mode: "FORGE" | "ENHANCE" | "DISMANTLE";
  equipmentId?: string | null;
  slot?: EquipmentSlot | null;
}) {
  const parsed = z
    .object({
      mode: z.enum(["FORGE", "ENHANCE", "DISMANTLE"]),
      equipmentId: z.string().uuid().nullable().optional(),
      slot: z.enum(["WEAPON", "MOUNT", "BOOK"]).nullable().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "대장간 입력값이 올바르지 않습니다." };
  return runMega((c, userId) => c.sprint6.forgeOrEnhanceEquipment({ userId, ...parsed.data }));
}

export async function setAllianceDiplomacyAction(input: {
  targetAllianceId: string;
  stance: DiplomacyStance;
}) {
  const parsed = z
    .object({
      targetAllianceId: z.string().uuid(),
      stance: z.enum(["ALLY", "NAP", "WAR", "NEUTRAL"]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "외교 설정 입력값이 올바르지 않습니다." };
  return runMega((c, userId) => c.sprint6.setAllianceDiplomacy({ userId, ...parsed.data }));
}

export async function trainGeneralExpAction(input: { pgId: string }) {
  const parsed = z.object({ pgId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "훈련할 장수 ID가 올바르지 않습니다." };
  return runMega((c, userId) => c.sprint6.trainGeneralExp({ userId, pgId: parsed.data.pgId }));
}

export async function researchAcademyTechAction(input: { techKey: AcademyTechKey }) {
  const parsed = z
    .object({ techKey: z.enum(["farming", "warehouse", "command", "offense", "defense", "medicine"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "유효하지 않은 태학 기술입니다." };
  return runMega((c, userId) => c.sprint6.researchAcademyTech({ userId, techKey: parsed.data.techKey }));
}

export async function emergencyDraftOrFieldSupplyAction(input: {
  mode: "EMERGENCY_DRAFT" | "FIELD_SUPPLY";
  squadId?: string | null;
}) {
  const parsed = z
    .object({
      mode: z.enum(["EMERGENCY_DRAFT", "FIELD_SUPPLY"]),
      squadId: z.string().uuid().nullable().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "동원/보급 입력값이 올바르지 않습니다." };
  return runMega((c, userId) => c.sprint6.emergencyDraftOrFieldSupply({ userId, ...parsed.data }));
}

export async function buyMeritShopAction(input: { itemId: string }) {
  const parsed = z.object({ itemId: z.string().min(2).max(40) }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "유효하지 않은 전공 상점 상품입니다." };
  return runMega((c, userId) => c.sprint6.buyMeritShop({ userId, itemId: parsed.data.itemId }));
}
