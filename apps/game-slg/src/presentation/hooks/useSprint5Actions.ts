"use client";

import type { TransitionStartFunction } from "react";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  assignOfficerAction,
  awakenOrUpgradeTacticAction,
  collectTaxAction,
  donateAllianceTechAction,
  saveBookmarksAction,
  scoutTileAction,
  updateAllianceNoticeAction,
} from "@/app/actions/sprint5.actions";
import type {
  AllianceTechKey,
  BookmarkKind,
  MapBookmark,
  OfficerRole,
} from "@/domain/entities/game-models";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";

interface UseSprint5ActionsParams {
  readonly startTransition: TransitionStartFunction;
  readonly setSnapshot: (next: WorldSnapshotDto) => void;
  readonly showToast: (type: "ok" | "err", text: string) => void;
}

/** Sprint 5 정찰 · 일일징세 · 내정관위임 · 각성/전법연성 · 연맹기술/법령 · 북마크 핸들러 훅 */
export function useSprint5Actions({
  startTransition,
  setSnapshot,
  showToast,
}: UseSprint5ActionsParams) {
  const handleScoutTile = (q: number, r: number) => {
    startTransition(async () => {
      const res = await scoutTileAction({ q, r });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playClick();
        const info = res.data.scoutEntry;
        showToast(
          "ok",
          `정찰 완료! [${info.defenderName}] ${TROOP_LABELS[info.troopType]} 확인 → 추천 상성: ${TROOP_LABELS[info.counterTroop]}`
        );
      } else showToast("err", res.error);
    });
  };

  const handleCollectTax = () => {
    startTransition(async () => {
      const res = await collectTaxAction();
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(false);
        showToast(
          "ok",
          `징세 완료! 금화 +${res.data.goldGained.toLocaleString()} (${res.data.dailyTaxCount}/3회)`
        );
      } else showToast("err", res.error);
    });
  };

  const handleAssignOfficer = (role: OfficerRole, pgId: string | null) => {
    startTransition(async () => {
      const res = await assignOfficerAction({ role, pgId });
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playClick();
        showToast("ok", pgId ? "내정관 위임이 완료되었습니다." : "내정관 위임을 해제했습니다.");
      } else showToast("err", res.error);
    });
  };

  const handleAwakenOrUpgradeTactic = (pgId: string, mode: "AWAKEN" | "UPGRADE_TACTIC") => {
    startTransition(async () => {
      const res = await awakenOrUpgradeTacticAction({ pgId, mode });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(mode === "AWAKEN");
        showToast("ok", res.data.summary);
      } else showToast("err", res.error);
    });
  };

  const handleDonateAllianceTech = (params: {
    techKey: AllianceTechKey;
    resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    amount: number;
  }) => {
    startTransition(async () => {
      const res = await donateAllianceTechAction(params);
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(res.data.leveledUp);
        showToast("ok", res.data.summary);
      } else showToast("err", res.error);
    });
  };

  const handleUpdateAllianceNotice = (notice: string) => {
    startTransition(async () => {
      const res = await updateAllianceNoticeAction({ notice });
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playClick();
        showToast("ok", "연맹 법령이 공포되었습니다.");
      } else showToast("err", res.error);
    });
  };

  const handleSaveBookmarks = (bookmarks: ReadonlyArray<MapBookmark>, toastMsg?: string) => {
    startTransition(async () => {
      const res = await saveBookmarksAction({ bookmarks });
      if (res.ok) {
        setSnapshot(res.data);
        soundEngine.playClick();
        showToast("ok", toastMsg ?? "전략 좌표 북마크가 저장되었습니다.");
      } else showToast("err", res.error);
    });
  };

  const handleToggleBookmark = (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => {
    const exists = current.find((b) => b.q === target.q && b.r === target.r);
    if (exists) {
      handleSaveBookmarks(
        current.filter((b) => b.id !== exists.id),
        `(${target.q}, ${target.r}) 북마크를 삭제했습니다.`
      );
      return;
    }
    if (current.length >= 12) {
      showToast("err", "좌표 북마크는 최대 12개까지 저장할 수 있습니다.");
      return;
    }
    const next: MapBookmark = {
      id: `${target.q}_${target.r}_${Date.now()}`,
      q: target.q,
      r: target.r,
      label: target.label.slice(0, 22),
      kind: target.kind,
    };
    handleSaveBookmarks([...current, next], `(${target.q}, ${target.r}) 전략 좌표 북마크 저장!`);
  };

  return {
    handleScoutTile,
    handleCollectTax,
    handleAssignOfficer,
    handleAwakenOrUpgradeTactic,
    handleDonateAllianceTech,
    handleUpdateAllianceNotice,
    handleSaveBookmarks,
    handleToggleBookmark,
  };
}
