"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Compass } from "lucide-react";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  abandonTileAction,
  claimQuestRewardAction,
  configureSquadAction,
  createAllianceAction,
  dispatchMarchAction,
  freeDailyGachaAction,
  gachaRecruitAction,
  getWorldSnapshotAction,
  joinAllianceAction,
  joinSeasonAction,
  leaveAllianceAction,
  marketTradeAction,
  recruitTroopsAction,
  runExpeditionAction,
  setPolicyAction,
  tileActionAction,
  upgradeBuildingAction,
  upgradeGeneralAction,
} from "@/app/actions/game.actions";
import type { PolicyCode } from "@/domain/entities/game-models";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type { GachaBannerId } from "@/domain/services/gacha-policy";
import { soundEngine } from "../assets/sound-engine";
import { HexMapCanvas, type ViewportTileBounds } from "../canvas/HexMapCanvas";
import { ActiveMarchesHud } from "./ActiveMarchesHud";
import { AllianceModal } from "./AllianceModal";
import { AuthOnboardingModal } from "./AuthOnboardingModal";
import { BattleReportModal } from "./BattleReportModal";
import { BottomCommandDock } from "./BottomCommandDock";
import { CastleInteriorModal } from "./CastleInteriorModal";
import { DonationSiegeModal } from "./DonationSiegeModal";
import { MinimapOverlay } from "./MinimapOverlay";
import { QuestAndRankHud } from "./QuestAndRankHud";
import { RecruitTavernModal } from "./RecruitTavernModal";
import { RightSquadsHud } from "./RightSquadsHud";
import { SquadBarracksModal } from "./SquadBarracksModal";
import { TileInspectorSheet } from "./TileInspectorSheet";
import { TileSearchPanel } from "./TileSearchPanel";
import { TopResourceBar } from "./TopResourceBar";
import { WorldTickerBar } from "./WorldTickerBar";

type ActiveModal =
  | "NONE"
  | "CASTLE"
  | "SQUAD"
  | "TAVERN"
  | "ALLIANCE"
  | "DONATION"
  | "REPORTS"
  | "AUTH";

interface GameViewportClientProps {
  readonly initialSnapshot: WorldSnapshotDto;
  readonly initialActorEmail: string | null;
  readonly isAuthenticated: boolean;
}

export function GameViewportClient({
  initialSnapshot,
  initialActorEmail,
  isAuthenticated: initialAuth,
}: GameViewportClientProps) {
  const [snapshot, setSnapshot] = useState<WorldSnapshotDto>(initialSnapshot);
  const [isAuth, setIsAuth] = useState<boolean>(initialAuth);
  const [selectedCoord, setSelectedCoord] = useState<{ q: number; r: number } | null>(null);
  const [focusCoord, setFocusCoord] = useState<{ q: number; r: number; nonce: number } | null>(
    () =>
      initialSnapshot.myPlayer
        ? { q: initialSnapshot.myPlayer.homeQ, r: initialSnapshot.myPlayer.homeR, nonce: 1 }
        : { q: 20, r: 20, nonce: 1 }
  );
  const [modal, setModal] = useState<ActiveModal>(
    initialAuth && !initialSnapshot.myPlayer ? "AUTH" : "NONE"
  );
  const [castleDefaultTab, setCastleDefaultTab] = useState<"CASTLE" | "MARKET" | "POLICY">("CASTLE");
  const [lastExpedition, setLastExpedition] = useState<{ readonly title: string; readonly description: string } | null>(null);
  const [lastPull, setLastPull] = useState<GachaPullResponseDto | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showTileLevels, setShowTileLevels] = useState<boolean>(true);
  const [showSupplyRange, setShowSupplyRange] = useState<boolean>(true);
  const [highlightedTileKeys, setHighlightedTileKeys] = useState<Set<string>>(() => new Set());
  const [viewportBounds, setViewportBounds] = useState<ViewportTileBounds | null>(null);
  const [isPending, startTransition] = useTransition();

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3800);
  }, []);

  const refreshWorld = useCallback(async () => {
    const res = await getWorldSnapshotAction();
    if (res.ok) setSnapshot(res.data);
  }, []);

  // 작전(출진/교전/귀환) 중 2초 고속 폴링 · 로그인 평시 6초 · 관전 모드 15초
  const hasActiveMarches = snapshot.activeMarches.length > 0;
  const hasMyPlayer = Boolean(snapshot.myPlayer);
  useEffect(() => {
    const intervalMs = hasActiveMarches ? 2000 : hasMyPlayer ? 6000 : 15000;
    const id = window.setInterval(() => {
      void refreshWorld();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [refreshWorld, hasActiveMarches, hasMyPlayer]);

  const playersById = useMemo(
    () => new Map(snapshot.players.map((p) => [p.id, p])),
    [snapshot.players]
  );
  const citiesById = useMemo(
    () => new Map(snapshot.cities.map((c) => [c.id, c])),
    [snapshot.cities]
  );
  const tileMap = useMemo(
    () => new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t])),
    [snapshot.tiles]
  );

  const ownedTileCount = useMemo(() => {
    if (!snapshot.myPlayer) return 0;
    return snapshot.tiles.filter((t) => t.ownerPlayerId === snapshot.myPlayer?.id).length;
  }, [snapshot.tiles, snapshot.myPlayer]);

  const selectedTile = selectedCoord
    ? tileMap.get(`${selectedCoord.q},${selectedCoord.r}`) ?? null
    : null;
  const selectedCity = selectedTile?.cityId ? citiesById.get(selectedTile.cityId) ?? null : null;
  const selectedOwner = selectedTile?.ownerPlayerId
    ? playersById.get(selectedTile.ownerPlayerId) ?? null
    : null;

  const focusMap = (q: number, r: number) => {
    setFocusCoord({ q, r, nonce: Date.now() });
    setSelectedCoord({ q, r });
  };

  const runAction = (
    fn: () => Promise<{ readonly ok: true; readonly data: WorldSnapshotDto } | { readonly ok: false; readonly error: string }>,
    okMsg: string,
    onSuccess?: (data: WorldSnapshotDto) => void
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setSnapshot(res.data);
        onSuccess?.(res.data);
        showToast("ok", okMsg);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleGachaPull = (rolls: 1 | 5, bannerId: GachaBannerId) => {
    startTransition(async () => {
      const res = await gachaRecruitAction({ rolls, bannerId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        setLastPull(res.data.pull);
        const top = res.data.pull.items.some((i) => i.general.rarity >= 5);
        showToast("ok", top ? "축하합니다! 5★ 명장을 등용했습니다!" : `${rolls}회 명장 등용을 완료했습니다.`);
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleFreeGachaPull = (bannerId: GachaBannerId) => {
    startTransition(async () => {
      const res = await freeDailyGachaAction({ bannerId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        setLastPull(res.data.pull);
        showToast("ok", "무료 일일 명장 등용 완료!");
      } else {
        showToast("err", res.error);
      }
    });
  };

  const handleClaimQuest = (questId: string) => {
    startTransition(async () => {
      const res = await claimQuestRewardAction({ questId });
      if (res.ok) {
        setSnapshot(res.data.snapshot);
        soundEngine.playFanfare(true);
        showToast("ok", `패업 보상 수령! (${res.data.rewardSummary})`);
      } else {
        showToast("err", res.error);
      }
    });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-ink-950">
      <HexMapCanvas
        tiles={snapshot.tiles}
        cities={snapshot.cities}
        players={snapshot.players}
        myPlayerId={snapshot.myPlayer?.id ?? null}
        activeMarches={snapshot.activeMarches}
        selectedCoord={selectedCoord}
        focusCoord={focusCoord}
        highlightedTileKeys={highlightedTileKeys}
        showTileLevels={showTileLevels}
        showSupplyRange={showSupplyRange}
        onSelectTile={(q, r) => {
          soundEngine.playClick();
          setSelectedCoord({ q, r });
        }}
        onViewportBoundsChange={setViewportBounds}
      />

      {/* 상단 자원 & 시즌 HUD + 실시간 천하 전황 속보 티커 */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20">
        <TopResourceBar
          season={snapshot.season}
          player={snapshot.myPlayer}
          ownedTileCount={ownedTileCount}
          onOpenAuth={() => setModal("AUTH")}
        />
        <WorldTickerBar cities={snapshot.cities} players={snapshot.players} />
      </div>

      {/* 좌측 상단 패업 임무 · 세력판 + 실시간 출진 행군 HUD */}
      <div className="pointer-events-none fixed left-3 top-24 z-20 space-y-2 sm:top-20">
        <QuestAndRankHud
          myPlayer={snapshot.myPlayer}
          players={snapshot.players}
          tiles={snapshot.tiles}
          myGenerals={snapshot.myGenerals}
          isPending={isPending}
          onClaimQuest={handleClaimQuest}
          onOpenModal={(m) => setModal(m)}
        />
        <ActiveMarchesHud
          marches={snapshot.activeMarches}
          myPlayerId={snapshot.myPlayer?.id ?? null}
          onFocusCoord={(q, r) => focusMap(q, r)}
        />
      </div>

      {/* 우측 상단 40x40 미니맵 + 부대 주장 얼굴 퀵슬롯 HUD */}
      <div className="pointer-events-none fixed right-3 top-24 z-20 flex flex-col items-end gap-2.5 sm:top-20">
        <MinimapOverlay
          mapSize={snapshot.season.mapSize}
          tiles={snapshot.tiles}
          cities={snapshot.cities}
          playersById={playersById}
          myPlayer={snapshot.myPlayer}
          viewportBounds={viewportBounds}
          onJumpToCoord={(q, r) => focusMap(q, r)}
        />
        <RightSquadsHud
          squads={snapshot.mySquads}
          myGenerals={snapshot.myGenerals}
          activeMarches={snapshot.activeMarches}
          onFocusCoord={(q, r) => focusMap(q, r)}
          onOpenSquadModal={() => setModal("SQUAD")}
        />
      </div>

      {/* 우측 하단 탐방 퀵 버튼 + 유형·레벨별 토지 검색 팝업 */}
      <div className="pointer-events-none fixed bottom-20 right-3 z-20 flex flex-col items-end gap-2">
        {snapshot.myPlayer && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setCastleDefaultTab("POLICY");
              setModal("CASTLE");
            }}
            title="천하 탐방 · 치세 정책"
            className="tactics-btn-gold pointer-events-auto flex h-10 w-10 flex-col items-center justify-center rounded-[3px] border border-[#F0D395] shadow-lg"
          >
            <Compass className="h-4 w-4" />
            <span className="text-[9px] font-black leading-none">탐방</span>
          </button>
        )}
        <TileSearchPanel
          tiles={snapshot.tiles}
          myPlayer={snapshot.myPlayer}
          showTileLevels={showTileLevels}
          showSupplyRange={showSupplyRange}
          onToggleTileLevels={() => setShowTileLevels((v) => !v)}
          onToggleSupplyRange={() => setShowSupplyRange((v) => !v)}
          onHighlightChange={setHighlightedTileKeys}
          onJumpToTile={(q, r) => focusMap(q, r)}
        />
      </div>

      {/* 토스트 알림 */}
      {toast && (
        <div
          className={`fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border px-4 py-2 text-xs font-bold shadow-xl backdrop-blur-md ${
            toast.type === "ok"
              ? "border-emerald-400/50 bg-emerald-950/90 text-emerald-200"
              : "border-red-400/50 bg-red-950/90 text-red-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* 선택 타일 인스펙터 */}
      {selectedTile && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-3">
          <TileInspectorSheet
            tile={selectedTile}
            city={selectedCity}
            owner={selectedOwner}
            myPlayer={snapshot.myPlayer}
            mySquads={snapshot.mySquads}
            myGenerals={snapshot.myGenerals}
            season={snapshot.season}
            isPending={isPending}
            onDispatchMarch={(squadId, q, r) =>
              runAction(
                () => dispatchMarchAction({ squadId, targetQ: q, targetR: r }),
                `(${q}, ${r}) 목표로 출진했습니다!`,
                () => {
                  soundEngine.playWarDrum();
                  setSelectedCoord(null);
                }
              )
            }
            onTileAction={(p) =>
              startTransition(async () => {
                const res = await tileActionAction(p);
                if (res.ok) {
                  setSnapshot(res.data.snapshot);
                  soundEngine.playFanfare(false);
                  showToast("ok", res.data.summary);
                } else showToast("err", res.error);
              })
            }
            onAbandonTile={(q, r) =>
              runAction(
                () => abandonTileAction({ q, r }),
                `(${q}, ${r}) 영토를 포기했습니다.`,
                () => setSelectedCoord(null)
              )
            }
            onClose={() => setSelectedCoord(null)}
          />
        </div>
      )}

      <BottomCommandDock
        hasPlayer={Boolean(snapshot.myPlayer)}
        reportCount={snapshot.myBattleReports.length}
        onOpenCastle={() => {
          setCastleDefaultTab("CASTLE");
          setModal("CASTLE");
        }}
        onOpenSquad={() => setModal("SQUAD")}
        onOpenTavern={() => setModal("TAVERN")}
        onOpenDonation={() => setModal("DONATION")}
        onOpenAlliance={() => setModal("ALLIANCE")}
        onOpenReports={() => setModal("REPORTS")}
        onFocusHome={() => snapshot.myPlayer && focusMap(snapshot.myPlayer.homeQ, snapshot.myPlayer.homeR)}
      />

      {/* 모달 레이어 */}
      {modal === "CASTLE" && snapshot.myPlayer && (
        <CastleInteriorModal
          season={snapshot.season}
          player={snapshot.myPlayer}
          isPending={isPending}
          defaultTab={castleDefaultTab}
          lastExpedition={lastExpedition}
          onUpgradeBuilding={(buildingKey: BuildingKey) =>
            runAction(() => upgradeBuildingAction({ buildingKey }), "건물 증축이 완료되었습니다.", () => soundEngine.playFanfare(false))
          }
          onRecruitTroops={(amount: number) =>
            runAction(() => recruitTroopsAction({ amount }), `예비병 ${amount.toLocaleString()}명을 징병했습니다.`, () => soundEngine.playWarDrum())
          }
          onMarketTrade={(p) =>
            startTransition(async () => {
              const res = await marketTradeAction(p);
              if (res.ok) {
                setSnapshot(res.data.snapshot);
                showToast("ok", `시장 교역 완료! (${res.data.sold.toLocaleString()} → ${res.data.bought.toLocaleString()})`);
              } else showToast("err", res.error);
            })
          }
          onRunExpedition={() =>
            startTransition(async () => {
              const res = await runExpeditionAction();
              if (res.ok) {
                setSnapshot(res.data.snapshot);
                setLastExpedition({ title: res.data.title, description: res.data.description });
                soundEngine.playFanfare(true);
                showToast("ok", `탐방: ${res.data.title}`);
              } else showToast("err", res.error);
            })
          }
          onSetPolicy={(policyCode: PolicyCode) =>
            runAction(() => setPolicyAction({ policyCode }), "군주 치세 정책이 변경되었습니다.")
          }
          onClose={() => {
            setCastleDefaultTab("CASTLE");
            setModal("NONE");
          }}
        />
      )}

      {modal === "SQUAD" && snapshot.myPlayer && (
        <SquadBarracksModal
          player={snapshot.myPlayer}
          squads={snapshot.mySquads}
          generals={snapshot.myGenerals}
          allGenerals={snapshot.allGenerals}
          isPending={isPending}
          onSaveSquad={(params) =>
            runAction(() => configureSquadAction(params), "부대 편성 및 전술 진형이 저장되었습니다.")
          }
          onUpgradeGeneral={(params) =>
            runAction(() => upgradeGeneralAction(params), "장수 전법 장착 및 능력치 배분이 적용되었습니다.")
          }
          onClose={() => setModal("NONE")}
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
          onPull={handleGachaPull}
          onFreePull={handleFreeGachaPull}
          onClose={() => setModal("NONE")}
        />
      )}

      {modal === "ALLIANCE" && snapshot.myPlayer && (
        <AllianceModal
          player={snapshot.myPlayer}
          alliances={snapshot.alliances}
          isPending={isPending}
          onCreate={(p) => runAction(() => createAllianceAction(p), `[${p.tag}] ${p.name} 연맹이 창설되었습니다!`)}
          onJoin={(allianceId) => runAction(() => joinAllianceAction({ allianceId }), "연맹에 가입했습니다! 연맹원 영토 연지가 공유됩니다.")}
          onLeave={() => runAction(() => leaveAllianceAction(), "연맹에서 탈퇴했습니다.")}
          onClose={() => setModal("NONE")}
        />
      )}

      {modal === "DONATION" && (
        <DonationSiegeModal
          cities={snapshot.cities}
          playersById={playersById}
          onFocusCity={(q, r) => focusMap(q, r)}
          onClose={() => setModal("NONE")}
        />
      )}

      {modal === "REPORTS" && (
        <BattleReportModal reports={snapshot.myBattleReports} onClose={() => setModal("NONE")} />
      )}

      {modal === "AUTH" && (
        <AuthOnboardingModal
          isAuthenticated={isAuth}
          actorEmail={initialActorEmail}
          hasPlayer={Boolean(snapshot.myPlayer)}
          isPending={isPending}
          onJoinSeason={(nickname) =>
            runAction(
              () => joinSeasonAction({ nickname }),
              `${nickname} 군주님, 중원 쟁패에 합류하셨습니다!`,
              (data) => {
                setModal("NONE");
                if (data.myPlayer) focusMap(data.myPlayer.homeQ, data.myPlayer.homeR);
              }
            )
          }
          onAuthSuccess={() => {
            setIsAuth(true);
            window.location.reload();
          }}
          onClose={() => setModal("NONE")}
        />
      )}
    </div>
  );
}
