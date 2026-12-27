"use client";

import { Building2, Castle, Flame, Flag, Shield, Swords, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  computeAllianceCityBuildingBuffs,
  OFFICIAL_ALLIANCE_CITY_BUILDINGS,
  type AllianceCityBuildingId,
} from "@/domain/services/cheongyeol-alliance-buildings";
import {
  buildSiegeCampOnFoundation,
  cancelScheduledSiege,
  createAllianceForwardCamp,
  createFourGateCitySiege,
  declareScheduledSiege,
  delegateSquadToSiegeCamp,
  resolveAutoSiegeWave,
  resolveSiegeCampIronCost,
  transferSquadToAllianceCamp,
  undelegateSquadFromSiegeCamp,
  type AllianceForwardCampEntity,
  type CityGateSiegeState,
  type GateDirection,
  type SiegeCampEntity,
  type SiegeRallyRole,
} from "@/domain/services/cheongyeol-siege-camp";
import { SiegeOperationPhaseBar } from "./SiegeOperationPhaseBar";

export interface SiegeModalSquadInput {
  readonly id: string;
  readonly name: string;
  readonly troopsCount: number;
}

export interface SiegeWaveMapTriggerPayload {
  readonly gateDir: GateDirection;
  readonly gateLabel: string;
  readonly defendersKilled: number;
  readonly wallDamageDealt: number;
  readonly gateBreached: boolean;
  readonly triggeredAtMs: number;
}

interface CheongyeolSiegeCampModalProps {
  readonly open: boolean;
  readonly availableIron: number;
  readonly mySquads: ReadonlyArray<SiegeModalSquadInput>;
  readonly isGuestMode?: boolean;
  readonly onSpendIron?: (amount: number) => void;
  readonly onSiegeStatusChange?: (status: {
    readonly builtDirs: ReadonlyArray<GateDirection>;
    readonly declaredDirs: ReadonlyArray<GateDirection>;
  }) => void;
  readonly onSiegeWaveTriggered?: (payload: SiegeWaveMapTriggerPayload) => void;
  readonly onCityBuildingsChange?: (builtIds: ReadonlyArray<AllianceCityBuildingId>) => void;
  readonly onJumpToLuoyang?: () => void;
  readonly onClose: () => void;
}

const SIEGE_STORAGE_KEY = "slg-cheongyeol-siege-v1";
const CITY_BUILDING_IRON_COST = 1200;

const ALLIED_CO_DELEGATION_POOL: ReadonlyArray<{
  readonly squadId: string;
  readonly playerId: string;
  readonly commanderName: string;
  readonly role: SiegeRallyRole;
  readonly troops: number;
}> = [
  { squadId: "ally-guanyu", playerId: "ally-1", commanderName: "[AI 동맹] 관우 선봉대", role: "ASSAULT_MAIN", troops: 18500 },
  { squadId: "ally-zhugeliang", playerId: "ally-2", commanderName: "[AI 동맹] 제갈량 공성대", role: "SIEGE_DEMOLITION", troops: 15200 },
  { squadId: "ally-zhaoyun", playerId: "ally-3", commanderName: "[AI 동맹] 조운 기병대", role: "ASSAULT_MAIN", troops: 17400 },
  { squadId: "ally-zhangfei", playerId: "ally-4", commanderName: "[AI 동맹] 장비 돌격대", role: "ASSAULT_MAIN", troops: 16800 },
  { squadId: "ally-zhouyu", playerId: "ally-5", commanderName: "[AI 동맹] 주유 화공대", role: "SIEGE_DEMOLITION", troops: 14900 },
  { squadId: "ally-huangzhong", playerId: "ally-6", commanderName: "[AI 동맹] 황충 철거대", role: "SIEGE_DEMOLITION", troops: 14600 },
];

interface PersistedSiegeState {
  readonly tick: number;
  readonly gates: ReadonlyArray<CityGateSiegeState>;
  readonly campByDir: Partial<Record<GateDirection, SiegeCampEntity>>;
  readonly allianceCamps: ReadonlyArray<AllianceForwardCampEntity>;
  readonly builtCityBuildings: ReadonlyArray<AllianceCityBuildingId>;
  readonly battleLog: ReadonlyArray<string>;
}

function loadPersistedSiegeState(): PersistedSiegeState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SIEGE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedSiegeState;
  } catch {
    return null;
  }
}

export function CheongyeolSiegeCampModal({
  open,
  availableIron,
  mySquads,
  isGuestMode = false,
  onSpendIron,
  onSiegeStatusChange,
  onSiegeWaveTriggered,
  onCityBuildingsChange,
  onJumpToLuoyang,
  onClose,
}: CheongyeolSiegeCampModalProps) {
  const [tab, setTab] = useState<"SIEGE_CAMP" | "ALLIANCE_CAMP" | "CITY_BUILDINGS">("SIEGE_CAMP");
  const [persistedInit] = useState<PersistedSiegeState | null>(() => loadPersistedSiegeState());
  const [tick, setTick] = useState<number>(() => persistedInit?.tick ?? 10);
  const [gates, setGates] = useState<ReadonlyArray<CityGateSiegeState>>(() =>
    persistedInit?.gates?.length ? persistedInit.gates : createFourGateCitySiege(512, 512, "LUOYANG")
  );
  const [selectedDir, setSelectedDir] = useState<GateDirection>("WEST");
  const [campByDir, setCampByDir] = useState<Partial<Record<GateDirection, SiegeCampEntity>>>(
    () => persistedInit?.campByDir ?? {}
  );
  const [allianceCamps, setAllianceCamps] = useState<ReadonlyArray<AllianceForwardCampEntity>>(() =>
    persistedInit?.allianceCamps?.length
      ? persistedInit.allianceCamps
      : [
          createAllianceForwardCamp({
            id: "ally-camp-dongguan",
            allianceSide: "BLUE",
            name: "동관 전진 동맹 주둔지",
            gx: 486,
            gz: 512,
          }),
          createAllianceForwardCamp({
            id: "ally-camp-hulao",
            allianceSide: "BLUE",
            name: "호로관 전진 동맹 주둔지",
            gx: 536,
            gz: 518,
          }),
        ]
  );
  const [builtCityBuildings, setBuiltCityBuildings] = useState<ReadonlyArray<AllianceCityBuildingId>>(
    () => persistedInit?.builtCityBuildings ?? []
  );
  const [battleLog, setBattleLog] = useState<ReadonlyArray<string>>(() =>
    persistedInit?.battleLog?.length
      ? persistedInit.battleLog
      : ["낙양 4성문(북·남·서·동문) 외곽 공성 대영 지기가 탐지되었습니다. 지기를 점령해 공성 주둔지를 건설하세요."]
  );

  const cityBuffs = computeAllianceCityBuildingBuffs(builtCityBuildings);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const payload: PersistedSiegeState = {
        tick,
        gates,
        campByDir,
        allianceCamps,
        builtCityBuildings,
        battleLog,
      };
      window.localStorage.setItem(SIEGE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [tick, gates, campByDir, allianceCamps, builtCityBuildings, battleLog]);

  useEffect(() => {
    onCityBuildingsChange?.(builtCityBuildings);
  }, [builtCityBuildings, onCityBuildingsChange]);

  useEffect(() => {
    if (!onSiegeStatusChange) return;
    const entries = Object.entries(campByDir) as Array<[GateDirection, SiegeCampEntity | undefined]>;
    const builtDirs: GateDirection[] = [];
    const declaredDirs: GateDirection[] = [];
    for (const [dir, camp] of entries) {
      if (!camp) continue;
      builtDirs.push(dir);
      if (camp.phase === "DECLARED_COUNTDOWN" || camp.phase === "SIEGE_ACTIVE") {
        declaredDirs.push(dir);
      }
    }
    onSiegeStatusChange({ builtDirs, declaredDirs });
  }, [campByDir, onSiegeStatusChange]);

  if (!open) return null;

  const activeGate = gates.find((g) => g.direction === selectedDir) ?? gates[0];
  const activeCamp = campByDir[selectedDir] ?? null;

  const pushLog = (msg: string) => {
    setBattleLog((prev) => [`[T${tick}] ${msg}`, ...prev].slice(0, 10));
  };

  const emitMapSiegeSync = (nextMap: Partial<Record<GateDirection, SiegeCampEntity>>) => {
    if (!onSiegeStatusChange) return;
    const entries = Object.entries(nextMap) as Array<[GateDirection, SiegeCampEntity | undefined]>;
    const builtDirs: GateDirection[] = [];
    const declaredDirs: GateDirection[] = [];
    for (const [dir, camp] of entries) {
      if (!camp) continue;
      builtDirs.push(dir);
      if (camp.phase === "DECLARED_COUNTDOWN" || camp.phase === "SIEGE_ACTIVE") {
        declaredDirs.push(dir);
      }
    }
    onSiegeStatusChange({ builtDirs, declaredDirs });
  };

  const effectiveSquads: ReadonlyArray<SiegeModalSquadInput> = mySquads;
  const discountedCampIronCost = resolveSiegeCampIronCost(cityBuffs.siegeIronDiscountPct);

  const handleBuildCamp = () => {
    const res = buildSiegeCampOnFoundation({
      cityId: "luoyang",
      cityName: "낙양",
      gate: activeGate,
      ownerSide: "BLUE",
      availableIron,
      maxSquadSlots: 30,
      ironDiscountPct: cityBuffs.siegeIronDiscountPct,
    });
    if (!res.ok || !res.camp) {
      pushLog(`건설 실패: ${res.reason ?? "자원 부족"}`);
      return;
    }
    onSpendIron?.(res.camp.ironCostPaid);
    const nextMap = { ...campByDir, [selectedDir]: res.camp };
    setCampByDir(nextMap);
    emitMapSiegeSync(nextMap);
    pushLog(`낙양 ${activeGate.label} 외곽 [공성 주둔지] 건설 완료 (정철 -${res.camp.ironCostPaid.toLocaleString()})`);
  };

  const handleDeclare = () => {
    if (!activeCamp) return;
    const res = declareScheduledSiege(activeCamp, tick, 3);
    if (!res.ok) {
      pushLog(`선전포고 불가: ${res.reason}`);
      return;
    }
    const nextMap = { ...campByDir, [selectedDir]: res.camp };
    setCampByDir(nextMap);
    emitMapSiegeSync(nextMap);
    pushLog(`낙양 ${activeGate.label} 예약 공성 선전포고! (T${res.camp.launchTick} 자동 일제 출진)`);
  };

  const handleCancelDeclare = () => {
    if (!activeCamp) return;
    const next = cancelScheduledSiege(activeCamp, tick);
    const nextMap = { ...campByDir, [selectedDir]: next };
    setCampByDir(nextMap);
    emitMapSiegeSync(nextMap);
    pushLog(`예약 공성 취소 — 재선언 쿨다운 5틱 적용`);
  };

  const handleDelegateSquad = (squad: SiegeModalSquadInput, role: SiegeRallyRole) => {
    if (!activeCamp) return;
    const power = Math.max(4500, squad.troopsCount * 2.2);
    const siegeValue = role === "SIEGE_DEMOLITION" ? Math.round(squad.troopsCount * 0.42) : Math.round(squad.troopsCount * 0.14);
    const res = delegateSquadToSiegeCamp(activeCamp, {
      squadId: squad.id,
      playerId: "me",
      commanderName: squad.name,
      role,
      power,
      siegeValue,
      troops: squad.troopsCount,
    });
    if (!res.ok) {
      pushLog(`위탁 실패: ${res.reason}`);
      return;
    }
    setCampByDir((prev) => ({ ...prev, [selectedDir]: res.camp }));
    pushLog(
      `${squad.name} → [${role === "ASSAULT_MAIN" ? "주력 공견대" : "공성 철거대"}] 위탁 집결 완료`
    );
  };

  const handleUndelegateSquad = (squadId: string, squadName: string) => {
    if (!activeCamp) return;
    const res = undelegateSquadFromSiegeCamp(activeCamp, squadId);
    if (!res.ok) {
      pushLog(`위탁 철회 실패: ${res.reason}`);
      return;
    }
    setCampByDir((prev) => ({ ...prev, [selectedDir]: res.camp }));
    pushLog(`${squadName} 위탁 집결 철회 완료`);
  };

  const handleAlliedCoDelegation = () => {
    if (!activeCamp) return;
    let current = activeCamp;
    let addedCount = 0;
    for (const ally of ALLIED_CO_DELEGATION_POOL) {
      if (addedCount >= 3) break;
      if (current.delegatedSquads.some((d) => d.squadId === ally.squadId)) continue;
      const res = delegateSquadToSiegeCamp(current, {
        squadId: ally.squadId,
        playerId: ally.playerId,
        commanderName: ally.commanderName,
        role: ally.role,
        power: Math.round(ally.troops * 2.3),
        siegeValue: ally.role === "SIEGE_DEMOLITION" ? Math.round(ally.troops * 0.45) : Math.round(ally.troops * 0.15),
        troops: ally.troops,
      });
      if (res.ok) {
        current = res.camp;
        addedCount += 1;
      }
    }
    if (addedCount === 0) {
      pushLog("현재 합류 가능한 동맹원 군단이 모두 위탁 집결 완료 상태입니다.");
      return;
    }
    setCampByDir((prev) => ({ ...prev, [selectedDir]: current }));
    pushLog(`동맹원 ${addedCount}군단 공동 위탁 합류! (총 집결 ${current.delegatedSquads.length}/${current.maxSquadSlots})`);
  };

  const handleDelegateAllMySquads = () => {
    if (!activeCamp) return;
    let current = activeCamp;
    let addedCount = 0;
    for (let i = 0; i < effectiveSquads.length; i += 1) {
      const sq = effectiveSquads[i];
      if (!sq || current.delegatedSquads.some((d) => d.squadId === sq.id)) continue;
      const role: SiegeRallyRole = i === 0 ? "ASSAULT_MAIN" : "SIEGE_DEMOLITION";
      const res = delegateSquadToSiegeCamp(current, {
        squadId: sq.id,
        playerId: "me",
        commanderName: sq.name,
        role,
        power: Math.max(4500, sq.troopsCount * 2.2),
        siegeValue: role === "SIEGE_DEMOLITION" ? Math.round(sq.troopsCount * 0.42) : Math.round(sq.troopsCount * 0.14),
        troops: sq.troopsCount,
      });
      if (res.ok) {
        current = res.camp;
        addedCount += 1;
      }
    }
    if (addedCount === 0) {
      pushLog("이미 모든 아군 부대가 현재 공성 주둔지에 위탁 집결되어 있습니다.");
      return;
    }
    setCampByDir((prev) => ({ ...prev, [selectedDir]: current }));
    pushLog(`⚡ 내 전 부대 ${addedCount}개 원클릭 공성 합류 완료! (총 집결 ${current.delegatedSquads.length}/${current.maxSquadSlots})`);
  };

  const handleBuildCityBuilding = (buildingId: AllianceCityBuildingId, name: string) => {
    if (builtCityBuildings.includes(buildingId)) return;
    const discountedCost = Math.round(CITY_BUILDING_IRON_COST * (1 - cityBuffs.siegeIronDiscountPct / 100));
    if (availableIron < discountedCost) {
      pushLog(`성지 공건 [${name}] 건설 실패: 정철 ${discountedCost.toLocaleString()} 필요`);
      return;
    }
    onSpendIron?.(discountedCost);
    setBuiltCityBuildings((prev) => [...prev, buildingId]);
    pushLog(`성지 공건 [${name}] 완공! (정철 -${discountedCost.toLocaleString()}) · 전 동맹 버프 즉시 적용`);
  };

  const handleTriggerSiegeWave = () => {
    if (!activeCamp || activeCamp.delegatedSquads.length === 0) return;
    const nextTick = Math.max(tick + 1, activeCamp.launchTick ?? tick + 1);
    setTick(nextTick);
    const wave = resolveAutoSiegeWave(activeCamp, activeGate, nextTick, {
      siegeDamageBonusPct: cityBuffs.siegeDamageBonusPct,
    });
    const nextMap = { ...campByDir, [selectedDir]: wave.camp };
    setCampByDir(nextMap);
    emitMapSiegeSync(nextMap);
    setGates((prev) => prev.map((g) => (g.direction === selectedDir ? wave.gate : g)));
    onSiegeWaveTriggered?.({
      gateDir: selectedDir,
      gateLabel: activeGate.label,
      defendersKilled: wave.defendersKilled,
      wallDamageDealt: wave.wallDamageDealt,
      gateBreached: wave.gateBreached,
      triggeredAtMs: Date.now(),
    });
    pushLog(wave.summary);
  };

  const handleTransferToAllianceCamp = (campId: string, squad: SiegeModalSquadInput) => {
    const target = allianceCamps.find((c) => c.id === campId);
    if (!target) return;
    const res = transferSquadToAllianceCamp(target, squad.id);
    if (!res.ok) {
      pushLog(`조달 실패: ${res.reason}`);
      return;
    }
    const prevCamp = allianceCamps.find(
      (c) => c.id !== campId && c.garrisonedSquadIds.includes(squad.id)
    );
    setAllianceCamps((prev) =>
      prev.map((c) => {
        if (c.id === campId) return res.camp;
        if (c.garrisonedSquadIds.includes(squad.id)) {
          return {
            ...c,
            garrisonedSquadIds: c.garrisonedSquadIds.filter((id: string) => id !== squad.id),
          };
        }
        return c;
      })
    );
    pushLog(
      prevCamp
        ? `${squad.name}: [${prevCamp.name}] → [${target.name}] 재배치 완료 (2배속 · 사기 +${target.moraleRecoveryPerTick}/틱)`
        : `${squad.name} → [${target.name}] 2배속 신속 조달 완료 (사기 +${target.moraleRecoveryPerTick}/틱)`
    );
  };

  const fallbackSquads = effectiveSquads;
  const undelegatedMySquadCount = activeCamp
    ? effectiveSquads.filter((sq) => !activeCamp.delegatedSquads.some((d) => d.squadId === sq.id)).length
    : 0;
  const campIronShortfall = Math.max(0, discountedCampIronCost - availableIron);
  const declareCooldownRem = activeCamp ? Math.max(0, activeCamp.cancelCooldownUntilTick - tick) : 0;
  const wavePreview =
    activeCamp &&
    (activeCamp.phase === "DECLARED_COUNTDOWN" || activeCamp.phase === "SIEGE_ACTIVE") &&
    activeCamp.delegatedSquads.length > 0
      ? resolveAutoSiegeWave(activeCamp, activeGate, Math.max(tick + 1, activeCamp.launchTick ?? tick + 1), {
          siegeDamageBonusPct: cityBuffs.siegeDamageBonusPct,
        })
      : null;

  const durabilityPct = Math.round((activeGate.currentDurability / Math.max(1, activeGate.maxDurability)) * 100);
  const totalDefenders = activeGate.defenderGarrisonTroops + activeGate.wallDefenseTroops;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#101622] text-stone-100 shadow-2xl">
        <header
          className="relative border-b border-amber-400/35 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/siege-camp-bg.jpg')" }}
        >
          <div className="flex items-center justify-between bg-gradient-to-r from-[#0B101B]/78 via-[#121928]/38 to-[#1A1316]/68 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/60 bg-rose-950/75 text-rose-200 shadow">
                <Castle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-amber-100 drop-shadow">
                  공성 주둔지 (攻城大营) &amp; 동맹 주둔지 작전 지휘
                </h2>
                <p className="text-[11px] text-amber-100/75">
                  4성문 지기 점령 → 예약 공성 선전포고 → 주력/철거대 위탁 집결 → 반자동 일제 출진
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onJumpToLuoyang && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToLuoyang();
                    onClose();
                  }}
                  className="rounded-lg border border-amber-400/55 bg-amber-950/75 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-900/85"
                >
                  낙양(60,60) 보기
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className="rounded-lg border border-stone-600/80 bg-black/55 p-1.5 text-stone-200 hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="flex border-b border-stone-800 bg-stone-950/70 px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab("SIEGE_CAMP")}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-black transition ${
              tab === "SIEGE_CAMP"
                ? "border-rose-400 text-rose-200"
                : "border-transparent text-stone-400 hover:text-stone-200"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            4성문 공성 주둔지
          </button>
          <button
            type="button"
            onClick={() => setTab("ALLIANCE_CAMP")}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-black transition ${
              tab === "ALLIANCE_CAMP"
                ? "border-emerald-400 text-emerald-200"
                : "border-transparent text-stone-400 hover:text-stone-200"
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            동맹 주둔지 (2배속)
          </button>
          <button
            type="button"
            onClick={() => setTab("CITY_BUILDINGS")}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-black transition ${
              tab === "CITY_BUILDINGS"
                ? "border-amber-400 text-amber-200"
                : "border-transparent text-stone-400 hover:text-stone-200"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            성지 공건 ({builtCityBuildings.length}/12)
          </button>
          <div className="ml-auto flex items-center gap-3 pb-1 text-[11px] text-stone-400">
            <span>보유 정철: <strong className="text-amber-300">{availableIron.toLocaleString()}</strong></span>
            <span>작전 틱: <strong className="text-sky-300">T{tick}</strong></span>
          </div>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
          {tab === "SIEGE_CAMP" ? (
            <>
              {/* Sprint 35: 동맹 공성 예약 통합 대시보드 & 원클릭 전 부대 합류 */}
              {(() => {
                const builtCamps = Object.values(campByDir).filter((c): c is SiegeCampEntity => Boolean(c));
                const declaredCount = builtCamps.filter((c) => c.phase === "DECLARED_COUNTDOWN" || c.phase === "SIEGE_ACTIVE").length;
                const totalDelegated = builtCamps.reduce((sum, c) => sum + c.delegatedSquads.length, 0);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-400/35 bg-cyan-950/30 px-3 py-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 text-cyan-100">
                      <span className="font-black text-cyan-200">📅 공성 예약 현황</span>
                      <span>대영 건설 <strong>{builtCamps.length}/4</strong></span>
                      <span>예약 선전포고 <strong>{declaredCount}/4</strong></span>
                      <span>총 집결 <strong>{totalDelegated}군단</strong></span>
                    </div>
                    {activeCamp && activeCamp.phase !== "CAPTURED" && activeCamp.phase !== "CAMP_BUILT" && (
                      <button
                        type="button"
                        disabled={undelegatedMySquadCount === 0}
                        onClick={handleDelegateAllMySquads}
                        className="rounded-lg border border-cyan-300/75 bg-cyan-700/80 px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {undelegatedMySquadCount > 0
                          ? `⚡ 내 미합류 부대 일괄 합류 (${undelegatedMySquadCount}/${effectiveSquads.length})`
                          : "✓ 내 전 부대 합류 완료"}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* 4성문 선택 카드 */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {gates.map((g) => {
                  const c = campByDir[g.direction];
                  const active = g.direction === selectedDir;
                  const pct = Math.round((g.currentDurability / Math.max(1, g.maxDurability)) * 100);
                  const phaseBadge =
                    c?.phase === "CAPTURED"
                      ? { text: "함락", cls: "bg-emerald-500/25 text-emerald-300" }
                      : c?.phase === "SIEGE_ACTIVE"
                        ? { text: "공성중", cls: "bg-amber-500/25 text-amber-200" }
                        : c?.phase === "DECLARED_COUNTDOWN"
                          ? { text: `선전포고 T${c.launchTick ?? "?"}`, cls: "bg-rose-500/30 text-rose-200" }
                          : c
                            ? { text: "대영 완공", cls: "bg-sky-500/25 text-sky-200" }
                            : { text: "지기 중립", cls: "bg-stone-800 text-stone-400" };
                  return (
                    <button
                      key={g.direction}
                      type="button"
                      onClick={() => setSelectedDir(g.direction)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? "border-amber-400 bg-amber-500/15 shadow"
                          : "border-stone-800 bg-stone-900/80 hover:border-stone-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-amber-100">낙양 {g.label}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${phaseBadge.cls}`}>
                          {phaseBadge.text}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-stone-400">
                        <span>수비군 {(g.defenderGarrisonTroops + g.wallDefenseTroops).toLocaleString()}</span>
                        {c && (
                          <span className="font-mono text-[10px] font-bold text-sky-300">
                            {c.delegatedSquads.length}군단
                          </span>
                        )}
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                        <div
                          className="h-full bg-gradient-to-r from-rose-500 to-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sprint 61: 4단계 작전 스테퍼 & 2-Phase 주력/철거 집결 현황 바 */}
              <SiegeOperationPhaseBar camp={activeCamp} currentTick={tick} />

              {/* 선택된 성문 공성 주둔지 상태 & 액션 */}
              <div className="rounded-xl border border-stone-800 bg-stone-900/85 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-amber-200">
                      낙양 {activeGate.label} · 성문 내구도 {activeGate.currentDurability.toLocaleString()} /{" "}
                      {activeGate.maxDurability.toLocaleString()} ({durabilityPct}%)
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      주둔 수비군 {activeGate.defenderGarrisonTroops.toLocaleString()} + 성방 수비군{" "}
                      {activeGate.wallDefenseTroops.toLocaleString()} (총 {totalDefenders.toLocaleString()})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!activeCamp && (
                      <button
                        type="button"
                        disabled={campIronShortfall > 0}
                        onClick={handleBuildCamp}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-stone-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
                      >
                        {campIronShortfall > 0
                          ? `정철 부족 (-${campIronShortfall.toLocaleString()})`
                          : `공성 주둔지 건설 (정철 ${discountedCampIronCost.toLocaleString()}${cityBuffs.siegeIronDiscountPct > 0 ? ` · -${cityBuffs.siegeIronDiscountPct}%` : ""})`}
                      </button>
                    )}
                    {activeCamp?.phase === "CAMP_BUILT" && (
                      <button
                        type="button"
                        disabled={declareCooldownRem > 0}
                        onClick={handleDeclare}
                        className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-black text-white hover:bg-rose-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
                      >
                        {declareCooldownRem > 0
                          ? `재선언 쿨다운 (${declareCooldownRem}틱 남음)`
                          : "예약 공성 선전포고 (3틱 후 출진)"}
                      </button>
                    )}
                    {(activeCamp?.phase === "DECLARED_COUNTDOWN" || activeCamp?.phase === "SIEGE_ACTIVE") && (
                      <>
                        <button
                          type="button"
                          disabled={activeCamp.delegatedSquads.length === 0}
                          onClick={handleTriggerSiegeWave}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-black text-stone-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
                        >
                          {activeCamp.delegatedSquads.length === 0
                            ? "부대 위탁 필요"
                            : `일제 출진 웨이브 결산 (${activeCamp.delegatedSquads.length}부대)`}
                        </button>
                        {activeCamp.phase === "DECLARED_COUNTDOWN" && (
                          <button
                            type="button"
                            onClick={handleCancelDeclare}
                            className="rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1.5 text-xs font-bold text-stone-300 hover:bg-stone-700"
                          >
                            선언 취소
                          </button>
                        )}
                      </>
                    )}
                    {activeCamp?.phase === "CAPTURED" && (
                      <span className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-black text-emerald-200">
                        성문 함락 · 성지 공건 활성화!
                      </span>
                    )}
                  </div>
                </div>

                {wavePreview && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3 py-1.5 text-[11px] text-emerald-100">
                    <span className="font-black text-emerald-300">🎯 1웨이브 예상 결산</span>
                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-[10.5px]">
                      {wavePreview.defendersKilled > 0 && (
                        <span>수비군 -{wavePreview.defendersKilled.toLocaleString()}</span>
                      )}
                      {wavePreview.wallDamageDealt > 0 && (
                        <span className="text-amber-200">
                          성문 내구도 -{wavePreview.wallDamageDealt.toLocaleString()}
                          {cityBuffs.siegeDamageBonusPct > 0 ? ` (+${cityBuffs.siegeDamageBonusPct}%)` : ""}
                        </span>
                      )}
                      {wavePreview.gateBreached ? (
                        <span className="rounded bg-emerald-500/30 px-1.5 py-0.5 font-black text-emerald-200">이번 웨이브 함락 예상!</span>
                      ) : wavePreview.defendersKilled === 0 && wavePreview.wallDamageDealt === 0 ? (
                        <span className="text-rose-300">주력 공견대 배치 필요 (수비군 잔존)</span>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* 2-역할 위탁 집결 */}
                {activeCamp && activeCamp.phase !== "CAPTURED" && activeCamp.phase !== "CAMP_BUILT" && (
                  <div className="mt-4 space-y-2 border-t border-stone-800 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-stone-300">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-sky-300" />
                        위탁 집결 부대 배치 ({activeCamp.delegatedSquads.length} / {activeCamp.maxSquadSlots})
                      </span>
                      {isGuestMode && (
                        <button
                          type="button"
                          onClick={handleAlliedCoDelegation}
                          className="rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-[11px] font-black text-sky-200 hover:bg-sky-500/35"
                        >
                          + AI 동맹 지원군 합류 (3군단)
                        </button>
                      )}
                    </div>
                    {fallbackSquads.length === 0 ? (
                      <p className="rounded-lg border border-stone-800 bg-stone-950/75 px-3 py-3 text-center text-xs text-stone-400">
                        편성된 출진 부대가 없습니다. 먼저 [부대 편성]에서 장수와 병력을 배치해 주세요.
                      </p>
                    ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {fallbackSquads.map((sq) => {
                        const already = activeCamp.delegatedSquads.find((d) => d.squadId === sq.id);
                        return (
                          <div
                            key={sq.id}
                            className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950/80 px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-stone-100">{sq.name}</div>
                              <div className="text-[10.5px] text-stone-400">
                                병력 {sq.troopsCount.toLocaleString()}
                              </div>
                            </div>
                            {already ? (
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-sky-500/20 px-2 py-1 text-[10.5px] font-black text-sky-200">
                                  {already.role === "ASSAULT_MAIN" ? "주력 공견대" : "공성 철거대"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUndelegateSquad(sq.id, sq.name)}
                                  className="rounded border border-stone-700 bg-stone-800 px-1.5 py-1 text-[10px] font-bold text-stone-300 hover:border-rose-400/60 hover:text-rose-200"
                                >
                                  철회
                                </button>
                              </div>
                            ) : (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDelegateSquad(sq, "ASSAULT_MAIN")}
                                  className="flex items-center gap-1 rounded bg-rose-500/25 px-2 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-500/40"
                                >
                                  <Swords className="h-3 w-3" />
                                  주력
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelegateSquad(sq, "SIEGE_DEMOLITION")}
                                  className="flex items-center gap-1 rounded bg-amber-500/25 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/40"
                                >
                                  <Shield className="h-3 w-3" />
                                  철거
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : tab === "CITY_BUILDINGS" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-400/35 bg-amber-950/25 p-3 text-xs">
                <div className="font-black text-amber-200">
                  성지 공건 12건물 실엔진 적용 버프 ({cityBuffs.builtCount}/12 완공)
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-stone-200">
                  <span className="rounded bg-stone-900 px-2 py-0.5">창고 상한 +{cityBuffs.storageCapBonus.toLocaleString()}</span>
                  <span className="rounded bg-stone-900 px-2 py-0.5">공성 정철 할인 -{cityBuffs.siegeIronDiscountPct}%</span>
                  <span className="rounded bg-stone-900 px-2 py-0.5">공성 피해 +{cityBuffs.siegeDamageBonusPct}%</span>
                  <span className="rounded bg-stone-900 px-2 py-0.5">보급 운송 +{cityBuffs.supplySpeedBonusPct}%</span>
                  <span className="rounded bg-stone-900 px-2 py-0.5">산출 +{cityBuffs.hourlyYieldBonusPct}%</span>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {OFFICIAL_ALLIANCE_CITY_BUILDINGS.map((b) => {
                  const built = builtCityBuildings.includes(b.id);
                  const cost = Math.round(CITY_BUILDING_IRON_COST * (1 - cityBuffs.siegeIronDiscountPct / 100));
                  return (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                        built
                          ? "border-emerald-500/45 bg-emerald-950/25"
                          : "border-stone-800 bg-stone-900/80"
                      }`}
                    >
                      <div className="pr-2">
                        <div className="font-black text-stone-100">
                          {b.name} <span className="text-[10px] font-normal text-stone-400">(Lv.{b.minCityLevel}+)</span>
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-stone-300">{b.effectSummary}</div>
                      </div>
                      <button
                        type="button"
                        disabled={built || availableIron < cost}
                        onClick={() => handleBuildCityBuilding(b.id, b.name)}
                        className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition disabled:cursor-not-allowed ${
                          built
                            ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                            : availableIron < cost
                              ? "border border-stone-700 bg-stone-800/80 text-stone-500"
                              : "border border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35"
                        }`}
                      >
                        {built
                          ? "완공됨"
                          : availableIron < cost
                            ? `정철 부족 (-${(cost - availableIron).toLocaleString()})`
                            : `건설 (${cost.toLocaleString()})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {allianceCamps.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-xl border border-emerald-500/30 bg-stone-900/85 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-emerald-200">{camp.name}</div>
                      <div className="mt-0.5 text-xs text-stone-400">
                        조달 속도 <strong className="text-emerald-300">{camp.transferSpeedMultiplier}배</strong> · 보급
                        반경 +{camp.supplyRadiusBonus}칸 · 사기 회복 +{camp.moraleRecoveryPerTick}/틱
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200">
                      주둔 {camp.garrisonedSquadIds.length} / {camp.maxGarrisonSlots}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {fallbackSquads.length === 0 ? (
                      <span className="text-xs text-stone-400">
                        편성된 출진 부대가 없어 신속 조달할 부대가 없습니다.
                      </span>
                    ) : (
                      fallbackSquads.map((sq) => {
                        const inCamp = camp.garrisonedSquadIds.includes(sq.id);
                        return (
                          <button
                            key={sq.id}
                            type="button"
                            disabled={inCamp}
                            onClick={() => handleTransferToAllianceCamp(camp.id, sq)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                              inCamp
                                ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                                : "border border-stone-700 bg-stone-800 text-stone-200 hover:border-emerald-400"
                            }`}
                          >
                            {inCamp ? `${sq.name} 주둔 중` : `${sq.name} 신속 조달`}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 작전 전보 로그 */}
          <div className="rounded-xl border border-stone-800 bg-stone-950/90 p-3">
            <div className="text-[11px] font-black text-stone-400">실시간 공성·주둔 전보</div>
            <ul className="mt-1.5 space-y-1 text-xs text-stone-300">
              {battleLog.map((line, i) => (
                <li key={`${i}-${line}`}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
