"use client";

import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PlayerEntity, PolicyCode } from "@/domain/entities/game-models";
import type { GachaBannerId } from "@/domain/services/gacha-policy";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { AllianceModal } from "./AllianceModal";
import { AuthOnboardingModal } from "./AuthOnboardingModal";
import { BattleReportModal } from "./BattleReportModal";
import { CastleInteriorModal } from "./CastleInteriorModal";
import { DonationSiegeModal } from "./DonationSiegeModal";
import { RecruitTavernModal } from "./RecruitTavernModal";
import { SquadBarracksModal } from "./SquadBarracksModal";

export type ActiveModal =
  | "NONE"
  | "CASTLE"
  | "SQUAD"
  | "TAVERN"
  | "ALLIANCE"
  | "DONATION"
  | "REPORTS"
  | "AUTH";

interface GameModalLayerProps {
  readonly modal: ActiveModal;
  readonly snapshot: WorldSnapshotDto;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly isAuth: boolean;
  readonly actorEmail: string | null;
  readonly isPending: boolean;
  readonly castleDefaultTab: "CASTLE" | "MARKET" | "POLICY";
  readonly lastExpedition: { readonly title: string; readonly description: string } | null;
  readonly lastPull: GachaPullResponseDto | null;
  readonly onUpgradeBuilding: (buildingKey: BuildingKey) => void;
  readonly onRecruitTroops: (amount: number) => void;
  readonly onHealWounded: (amount: number) => void;
  readonly onMarketTrade: (params: {
    sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    sellAmount: number;
  }) => void;
  readonly onRunExpedition: () => void;
  readonly onSetPolicy: (policyCode: PolicyCode) => void;
  readonly onSaveSquad: (params: {
    squadId: string;
    troopType: TroopType;
    formation: FormationType;
    commanderPgId: string | null;
    vice1PgId: string | null;
    vice2PgId: string | null;
    assignTroops: number;
  }) => void;
  readonly onUpgradeGeneral: (params: {
    pgId: string;
    tactic1: string | null;
    tactic2: string | null;
    addMight: number;
    addIntellect: number;
    addLeadership: number;
    addSpeed: number;
  }) => void;
  readonly onEquipItem: (equipmentId: string, pgId: string | null) => void;
  readonly onGachaPull: (rolls: 1 | 5, bannerId: GachaBannerId) => void;
  readonly onFreeGachaPull: (bannerId: GachaBannerId) => void;
  readonly onCreateAlliance: (params: { name: string; tag: string; bannerColor: string }) => void;
  readonly onJoinAlliance: (allianceId: string) => void;
  readonly onLeaveAlliance: () => void;
  readonly onFocusCity: (q: number, r: number) => void;
  readonly onJoinSeason: (nickname: string) => void;
  readonly onAuthSuccess: () => void;
  readonly onCloseCastle: () => void;
  readonly onCloseModal: () => void;
}

/** 게임 뷰포트 모달 레이어 (내성 · 군영 · 등용 · 연맹 · 기부공성 · 전투전보 · 인증) */
export function GameModalLayer({
  modal,
  snapshot,
  playersById,
  isAuth,
  actorEmail,
  isPending,
  castleDefaultTab,
  lastExpedition,
  lastPull,
  onUpgradeBuilding,
  onRecruitTroops,
  onHealWounded,
  onMarketTrade,
  onRunExpedition,
  onSetPolicy,
  onSaveSquad,
  onUpgradeGeneral,
  onEquipItem,
  onGachaPull,
  onFreeGachaPull,
  onCreateAlliance,
  onJoinAlliance,
  onLeaveAlliance,
  onFocusCity,
  onJoinSeason,
  onAuthSuccess,
  onCloseCastle,
  onCloseModal,
}: GameModalLayerProps) {
  return (
    <>
      {modal === "CASTLE" && snapshot.myPlayer && (
        <CastleInteriorModal
          season={snapshot.season}
          player={snapshot.myPlayer}
          isPending={isPending}
          defaultTab={castleDefaultTab}
          lastExpedition={lastExpedition}
          onUpgradeBuilding={onUpgradeBuilding}
          onRecruitTroops={onRecruitTroops}
          onHealWounded={onHealWounded}
          onMarketTrade={onMarketTrade}
          onRunExpedition={onRunExpedition}
          onSetPolicy={onSetPolicy}
          onClose={onCloseCastle}
        />
      )}

      {modal === "SQUAD" && snapshot.myPlayer && (
        <SquadBarracksModal
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          generals={snapshot.myGenerals}
          allGenerals={snapshot.allGenerals}
          equipments={snapshot.myEquipments}
          isPending={isPending}
          onSaveSquad={onSaveSquad}
          onUpgradeGeneral={onUpgradeGeneral}
          onEquipItem={onEquipItem}
          onClose={onCloseModal}
        />
      )}

      {modal === "TAVERN" && snapshot.myPlayer && (
        <RecruitTavernModal
          season={snapshot.season}
          player={snapshot.myPlayer}
          allGenerals={snapshot.allGenerals}
          myGenerals={snapshot.myGenerals}
          isPending={isPending}
          lastPull={lastPull}
          onPull={onGachaPull}
          onFreePull={onFreeGachaPull}
          onClose={onCloseModal}
        />
      )}

      {modal === "ALLIANCE" && snapshot.myPlayer && (
        <AllianceModal
          player={snapshot.myPlayer}
          alliances={snapshot.alliances}
          isPending={isPending}
          onCreate={onCreateAlliance}
          onJoin={onJoinAlliance}
          onLeave={onLeaveAlliance}
          onClose={onCloseModal}
        />
      )}

      {modal === "DONATION" && (
        <DonationSiegeModal
          cities={snapshot.cities}
          playersById={playersById}
          onFocusCity={onFocusCity}
          onClose={onCloseModal}
        />
      )}

      {modal === "REPORTS" && (
        <BattleReportModal reports={snapshot.myBattleReports} onClose={onCloseModal} />
      )}

      {modal === "AUTH" && (
        <AuthOnboardingModal
          isAuthenticated={isAuth}
          actorEmail={actorEmail}
          hasPlayer={Boolean(snapshot.myPlayer)}
          isPending={isPending}
          onJoinSeason={onJoinSeason}
          onAuthSuccess={onAuthSuccess}
          onClose={onCloseModal}
        />
      )}
    </>
  );
}
