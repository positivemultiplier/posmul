"use client";

import type { TransitionStartFunction } from "react";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  attackWorldBossAction,
  claimChronicleAction,
  createRallyAction,
  joinRallyAction,
  postChatMessageAction,
  recallSquadAction,
  updateQolSettingsAction,
} from "@/app/actions/social.actions";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import { soundEngine } from "../assets/sound-engine";
import type { CreateRallyInput } from "../components/ChronicleAndBossModal";
import type { QolUpdatePayload } from "../components/QolSettingsPopover";

interface UseSocialActionsParams {
  readonly startTransition: TransitionStartFunction;
  readonly setSnapshot: (next: WorldSnapshotDto) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
}

/** 채팅 · 중원 보스 토벌 · 천하대세 보상 · 연맹 집결 5종 서버 액션 핸들러 훅 */
export function useSocialActions({
  startTransition,
  setSnapshot,
  showToast,
}: UseSocialActionsParams) {
  const handleSendChat = (channel: "WORLD" | "ALLIANCE", message: string) => {
    startTransition(async () => {
      const res = await postChatMessageAction({ channel, message });
      if (res.ok) {
        setSnapshot(res.data);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleAttackBoss = (bossId: string, squadId: string) => {
    startTransition(async () => {
      const res = await attackWorldBossAction({ bossId, squadId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        if (res.data.defeated && res.data.rewardItemCode) {
          soundEngine.playTreasureDrop();
        } else {
          soundEngine.playBossRoar();
        }
        const rewardSpec = getEquipmentByCode(res.data.rewardItemCode);
        const dropNote =
          res.data.defeated && rewardSpec
            ? ` · 전설 보물 [${rewardSpec.name}] 획득!`
            : "";
        showToast("ok", `${res.data.summary}${dropNote}`);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleClaimChronicle = (chapterId: string) => {
    startTransition(async () => {
      const res = await claimChronicleAction({ chapterId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(true);
        showToast("ok", `천하대세 보상 수령! (${res.data.summary})`);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleCreateRally = (input: CreateRallyInput) => {
    startTransition(async () => {
      const res = await createRallyAction(input);
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playRallyHorn();
        showToast("ok", `[${input.targetName}] 연맹 집결이 소집되었습니다! (+15% 합동 공격)`);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleJoinRally = (rallyId: string, squadId: string) => {
    startTransition(async () => {
      const res = await joinRallyAction({ rallyId, squadId });
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playRallyHorn();
        showToast("ok", "연맹 집결군에 합류했습니다!");
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleRecallSquad = (squadId: string) => {
    startTransition(async () => {
      const res = await recallSquadAction({ squadId });
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playClick();
        showToast("ok", "부대가 2배속으로 본성으로 귀환합니다!");
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleRecallAllSquads = (squadIds: ReadonlyArray<string>) => {
    const uniqueIds = Array.from(new Set(squadIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    startTransition(async () => {
      let latestSnapshot: WorldSnapshotDto | null = null;
      let recalledCount = 0;
      let lastError: string | null = null;
      for (const squadId of uniqueIds) {
        const res = await recallSquadAction({ squadId });
        if (res.ok) {
          latestSnapshot = res.data;
          recalledCount += 1;
        } else {
          lastError = res.error;
        }
      }
      if (latestSnapshot) {
        setSnapshot(latestSnapshot);
        soundEngine.playClick();
        showToast("ok", `출진 중인 ${recalledCount}개 부대가 2배속으로 본성으로 일괄 귀환합니다!`);
      } else if (lastError) {
        showToast("err", lastError);
      }
    });
  };

  const handleUpdateQol = (input: QolUpdatePayload) => {
    startTransition(async () => {
      const res = await updateQolSettingsAction(input);
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playClick();
        showToast("ok", "편의 자동화 설정이 저장되었습니다.");
      } else {
        showToast("err", res.error);
      }
    });
  };

  return {
    handleSendChat,
    handleAttackBoss,
    handleClaimChronicle,
    handleCreateRally,
    handleJoinRally,
    handleRecallSquad,
    handleRecallAllSquads,
    handleUpdateQol,
  };
}
