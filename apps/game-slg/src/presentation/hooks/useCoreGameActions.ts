"use client";

import type { TransitionStartFunction } from "react";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  claimQuestRewardAction,
  freeDailyGachaAction,
  gachaRecruitAction,
  healWoundedAction,
  marketTradeAction,
  runExpeditionAction,
  tileActionAction,
} from "@/app/actions/game.actions";
import type { GachaBannerId } from "@/domain/services/gacha-policy";
import { soundEngine } from "../assets/sound-engine";

interface UseCoreGameActionsParams {
  readonly startTransition: TransitionStartFunction;
  readonly setSnapshot: (next: WorldSnapshotDto) => void;
  readonly setLastPull: (pull: GachaPullResponseDto) => void;
  readonly setLastExpedition: (exp: { readonly title: string; readonly description: string }) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
  readonly isGuestPreview?: boolean;
}

const GUEST_PREVIEW_BLOCK_MSG =
  "서버 연맹·실제 계정 등용은 로그인 후 이용할 수 있습니다. 게스트 플레이에서는 편성·출진·전투·막사·도로·공성·내정을 로컬에서 자유롭게 플레이하세요!";

/** 등용 · 패업임무 · 의관치료 · 시장교역 · 탐방 · 타일작전 공통 서버 액션 핸들러 훅 */
export function useCoreGameActions({
  startTransition,
  setSnapshot,
  setLastPull,
  setLastExpedition,
  showToast,
  isGuestPreview = false,
}: UseCoreGameActionsParams) {
  const blockIfGuestPreview = (): boolean => {
    if (!isGuestPreview) return false;
    showToast("err", GUEST_PREVIEW_BLOCK_MSG);
    return true;
  };

  const runAction = (
    fn: () => Promise<
      | { readonly ok: true; readonly data: WorldSnapshotDto }
      | { readonly ok: false; readonly error: string }
    >,
    okMsg: string,
    onSuccess?: (data: WorldSnapshotDto) => void
  ) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      try {
        const res = await fn();
        if (res.ok) {
          setSnapshot(res.data);
          onSuccess?.(res.data);
          showToast("ok", okMsg);
        } else {
          showToast("err", res.error);
        }
      } catch (err) {
        showToast("err", err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.");
      }
    });
  };

  const handleGachaPull = (rolls: 1 | 5 | 20, bannerId: GachaBannerId) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await gachaRecruitAction({ rolls, bannerId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        setLastPull(res.data.pull);
        const top = res.data.pull.items.some((i) => i.general.rarity >= 5);
        showToast("ok", top ? "축하합니다! 5★ 명장을 등용했습니다!" : `${rolls}회 명장 등용을 완료했습니다.`);
      } else showToast("err", res.error);
    });
  };

  const handleFreeGachaPull = (bannerId: GachaBannerId) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await freeDailyGachaAction({ bannerId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        setLastPull(res.data.pull);
        showToast("ok", "무료 일일 명장 등용 완료!");
      } else showToast("err", res.error);
    });
  };

  const handleClaimQuest = (questId: string) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await claimQuestRewardAction({ questId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(true);
        showToast("ok", `패업 보상 수령! (${res.data.rewardSummary})`);
      } else showToast("err", res.error);
    });
  };

  const handleHealWounded = (amount: number) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await healWoundedAction({ amount });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playHealChime();
        showToast(
          "ok",
          `의관 치료 완료: 부상병 ${res.data.healed.toLocaleString()}명 복귀 (식량 -${res.data.foodSpent.toLocaleString()})`
        );
      } else showToast("err", res.error);
    });
  };

  const handleTileAction = (params: {
    q: number;
    r: number;
    action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    squadId?: string | null;
  }) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await tileActionAction(params);
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        if (params.action === "SWEEP") soundEngine.playSwordClash();
        else soundEngine.playFanfare(false);
        showToast("ok", res.data.summary);
      } else showToast("err", res.error);
    });
  };

  const handleMarketTrade = (params: {
    sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    sellAmount: number;
  }) => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await marketTradeAction(params);
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        showToast("ok", `시장 교역 완료! (${res.data.sold.toLocaleString()} → ${res.data.bought.toLocaleString()})`);
      } else showToast("err", res.error);
    });
  };

  const handleRunExpedition = () => {
    if (blockIfGuestPreview()) return;
    startTransition(async () => {
      const res = await runExpeditionAction();
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        setLastExpedition({ title: res.data.title, description: res.data.description });
        soundEngine.playFanfare(true);
        showToast("ok", `탐방: ${res.data.title}`);
      } else showToast("err", res.error);
    });
  };

  return {
    runAction,
    handleGachaPull,
    handleFreeGachaPull,
    handleClaimQuest,
    handleHealWounded,
    handleTileAction,
    handleMarketTrade,
    handleRunExpedition,
  };
}
