"use client";

import type { TransitionStartFunction } from "react";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  activatePeaceShieldAction,
  buyMeritShopAction,
  claimMailAction,
  dailyCheckinAction,
  emergencyDraftOrFieldSupplyAction,
  forgeOrEnhanceEquipmentAction,
  relocateCapitalAction,
  researchAcademyTechAction,
  setAllianceDiplomacyAction,
  trainGeneralExpAction,
} from "@/app/actions/sprint6.actions";
import type { AcademyTechKey, DiplomacyStance, EquipmentSlot } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface UseSprint6ActionsParams {
  readonly startTransition: TransitionStartFunction;
  readonly setSnapshot: (next: WorldSnapshotDto) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
}

/** Sprint 6 10대 정통 SLG 시스템(천도·면전패·서신함·출석·대장간·외교·훈련소·태학·긴급동원·전공상점) 훅 */
export function useSprint6Actions({
  startTransition,
  setSnapshot,
  showToast,
}: UseSprint6ActionsParams) {
  const exec = (
    fn: () => Promise<
      | { readonly ok: true; readonly data: { readonly summary: string; readonly snapshot: WorldSnapshotDto } }
      | { readonly ok: false; readonly error: string }
    >,
    fanfare: boolean = false
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        if (fanfare) soundEngine.playFanfare(true);
        else soundEngine.playClick();
        showToast("ok", res.data.summary);
      } else {
        showToast("err", res.error);
      }
    });
  };

  return {
    handleRelocateCapital: (targetQ: number, targetR: number) =>
      exec(() => relocateCapitalAction({ targetQ, targetR }), true),
    handleActivatePeaceShield: () => exec(() => activatePeaceShieldAction(), true),
    handleClaimMail: (mailId: string) => exec(() => claimMailAction({ mailId }), true),
    handleDailyCheckin: () => exec(() => dailyCheckinAction(), true),
    handleForgeOrEnhance: (params: {
      mode: "FORGE" | "ENHANCE" | "DISMANTLE";
      equipmentId?: string | null;
      slot?: EquipmentSlot | null;
    }) => exec(() => forgeOrEnhanceEquipmentAction(params), params.mode !== "DISMANTLE"),
    handleSetDiplomacy: (targetAllianceId: string, stance: DiplomacyStance) =>
      exec(() => setAllianceDiplomacyAction({ targetAllianceId, stance })),
    handleTrainGeneralExp: (pgId: string) => exec(() => trainGeneralExpAction({ pgId })),
    handleResearchAcademy: (techKey: AcademyTechKey) => exec(() => researchAcademyTechAction({ techKey }), true),
    handleEmergencyDraft: () => exec(() => emergencyDraftOrFieldSupplyAction({ mode: "EMERGENCY_DRAFT" }), true),
    handleFieldSupply: (squadId: string) =>
      exec(() => emergencyDraftOrFieldSupplyAction({ mode: "FIELD_SUPPLY", squadId })),
    handleBuyMeritShop: (itemId: string) => exec(() => buyMeritShopAction({ itemId }), true),
  };
}

export type Sprint6ActionHandlers = ReturnType<typeof useSprint6Actions>;
