"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Flame,
  Home,
  RotateCcw,
  ShieldAlert,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import type {
  GeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import type {
  GarrisonBreakthroughResult,
  TileGarrisonStack,
} from "@/domain/services/garrison-stack-breakthrough.service";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { BattleReplayStage } from "./BattleReplayStage";
import { BattleRoundChronicle } from "./BattleRoundChronicle";

interface GarrisonBreakthroughModalProps {
  readonly result: GarrisonBreakthroughResult;
  readonly currentStack: TileGarrisonStack | null;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly onFollowUpCharge: (squadId: string) => void;
  readonly onRespawnStack: (difficulty: "STANDARD" | "ELITE") => void;
  readonly onClose: () => void;
}

/**
 * 정통 삼국지 SLG 주둔 방어선 연참 돌파(적 부대 본성 강제 귀환 = "집으로 보내기!") 드라마틱 결과 모달
 */
export function GarrisonBreakthroughModal({
  result,
  currentStack,
  allGenerals,
  mySquads,
  onFollowUpCharge,
  onRespawnStack,
  onClose,
}: GarrisonBreakthroughModalProps) {
  const [selectedBoutIdx, setSelectedBoutIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(2);

  const followUpSquads = mySquads.filter(
    (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
  );
  const [nextSquadId, setNextSquadId] = useState<string>(followUpSquads[0]?.id ?? "");

  // 결과가 갱신되면 첫 연전으로 초기화
  useEffect(() => {
    setSelectedBoutIdx(0);
    setStepIdx(-1);
    setPlaying(false);
  }, [result]);

  const activeBout = result.bouts[selectedBoutIdx] ?? result.bouts[0] ?? null;
  const rounds = useMemo(() => activeBout?.report.rounds ?? [], [activeBout]);
  const effectiveIdx = useMemo(() => {
    if (rounds.length === 0) return -1;
    if (stepIdx < 0) return rounds.length - 1;
    return Math.min(stepIdx, rounds.length - 1);
  }, [rounds.length, stepIdx]);

  useEffect(() => {
    if (!playing || rounds.length === 0) return;
    if (effectiveIdx >= rounds.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(rounds.length - 1, prev < 0 ? 0 : prev + 1));
      soundEngine.playSwordClash();
    }, speed === 2 ? 320 : 680);
    return () => window.clearTimeout(timer);
  }, [playing, effectiveIdx, rounds.length, speed]);

  const portraitByName = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of allGenerals) {
      const url = resolveGeneralPortraitUrl(g);
      if (url) m.set(g.name, url);
    }
    return m;
  }, [allGenerals]);

  // 전체 5부대 카드 표시용 (격파되어 집으로 간 부대 + 남은 부대)
  const displayUnits = currentStack?.units ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-orange-400/65">
        {/* 상단 연참 돌파 전광판 헤더 */}
        <div className="flex items-center justify-between border-b border-orange-400/35 bg-gradient-to-r from-[#2D110C] via-[#1B1F29] to-[#17202B] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-orange-300/80 bg-orange-950/80 shadow-[0_0_16px_rgba(251,146,60,0.5)]">
              {result.fullyCleared ? (
                <Trophy className="h-5 w-5 text-amber-300" />
              ) : (
                <Flame className="h-5 w-5 text-orange-300" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-black tracking-wide text-[#FFF3D1] sm:text-base">
                {result.streakTitle}
              </h2>
              <p className="text-[11px] text-orange-200/90">
                {result.squadName} 돌격 · 전장 ({result.q}, {result.r}) ·{" "}
                <strong className="text-amber-300">
                  적 {result.enemiesSentHomeCount}부대 본성 강제 귀환!
                </strong>{" "}
                · 전공 +{result.meritEarned.toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {/* 핵심 4지표 요약 스트립 */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[2px] border border-orange-400/55 bg-orange-950/45 p-2 text-center">
              <p className="text-[10px] text-orange-200/80">연참 돌파 기록</p>
              <p className="mt-0.5 font-mono text-lg font-black text-amber-200">
                {result.streakCount}연참
              </p>
              <p className="text-[9.5px] text-orange-200/75">
                {result.fullyCleared ? "방어선 올킬 완료!" : `적 ${result.remainingEnemyCount}부대 잔존`}
              </p>
            </div>
            <div className="rounded-[2px] border border-rose-400/50 bg-rose-950/40 p-2 text-center">
              <p className="text-[10px] text-rose-200/80">집으로 보낸 적 부대</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-lg font-black text-rose-200">
                <Home className="h-4 w-4 text-orange-300" />
                {result.enemiesSentHomeCount}부대
              </p>
              <p className="font-mono text-[9.5px] text-rose-200/75">
                적 격파 {result.totalEnemyKilled.toLocaleString()}명
              </p>
            </div>
            <div className="rounded-[2px] border border-sky-400/45 bg-sky-950/35 p-2 text-center">
              <p className="text-[10px] text-sky-200/80">내 부대 잔여 병력</p>
              <p className="mt-0.5 font-mono text-lg font-black text-sky-200">
                {result.finalAttackerTroops.toLocaleString()}명
              </p>
              <p className="font-mono text-[9.5px] text-emerald-300">
                부상병 +{result.woundedRecovered.toLocaleString()} 회수
              </p>
            </div>
            <div className="rounded-[2px] border border-amber-400/45 bg-[#221E15] p-2 text-center">
              <p className="text-[10px] text-amber-200/80">획득 전공 보너스</p>
              <p className="mt-0.5 font-mono text-lg font-black text-amber-300">
                +{result.meritEarned.toLocaleString()}
              </p>
              <p className="text-[9.5px] text-amber-200/75">연참·격파 명예</p>
            </div>
          </div>

          {/* 적 주둔 5부대 현황 도열 ("🏠 집으로 귀환!" 스탬프!) */}
          <div className="rounded-[2px] border border-[#465567]/65 bg-[#141A22] p-2.5">
            <p className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#F0D395]">
              <span>⚔️ 적 주둔 방어선 격파 현황</span>
              <span className="font-mono text-[10px] text-[#AEB9C6]">
                {result.fullyCleared
                  ? "전 부대 본성 강제 귀환 완료!"
                  : `잔여 적 주둔 ${result.remainingEnemyCount}부대`}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {(displayUnits.length > 0
                ? displayUnits
                : result.bouts.map((b) => ({
                    id: b.enemyUnitId,
                    commanderName: b.enemyCommanderName,
                    squadName: b.enemySquadName,
                    factionName: b.enemyFactionName,
                    maxTroops: b.enemyTroopsBefore,
                    currentTroops: b.enemyTroopsAfter,
                    status: b.enemySentHome ? ("SENT_HOME" as const) : ("GARRISONED" as const),
                  }))
              ).map((u, idx) => {
                const sentHome = u.status === "SENT_HOME" || u.currentTroops <= 0;
                const portrait = portraitByName.get(u.commanderName);
                const hpPct = Math.round((u.currentTroops / Math.max(1, u.maxTroops)) * 100);
                return (
                  <div
                    key={u.id}
                    className={`relative overflow-hidden rounded-[2px] border p-2 text-center transition ${
                      sentHome
                        ? "border-emerald-400/50 bg-[#121C19]/85 opacity-80"
                        : "border-rose-400/60 bg-[#24161A]"
                    }`}
                  >
                    <div className="mx-auto h-10 w-10 overflow-hidden rounded-full border border-[#DFC186]/65 bg-black/50">
                      {portrait ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={portrait}
                          alt={u.commanderName}
                          className={`h-full w-full object-cover object-[50%_18%] ${sentHome ? "grayscale" : ""}`}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs font-black text-rose-200">
                          {u.commanderName.slice(0, 1)}
                        </div>
                      )}
                    </div>
                    <p className="mt-1 truncate text-[10.5px] font-bold text-[#FFF7E2]">
                      {idx + 1}. {u.commanderName}
                    </p>
                    <p className="truncate text-[9px] text-[#AEB9C6]">{u.factionName}</p>
                    {sentHome ? (
                      <span className="mt-1 inline-flex items-center gap-0.5 rounded-[2px] border border-emerald-400/70 bg-emerald-950/90 px-1.5 py-0.5 text-[9px] font-black text-emerald-200">
                        <Home className="h-2.5 w-2.5" />
                        집으로 귀환!
                      </span>
                    ) : (
                      <div className="mt-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/65">
                          <div className="h-full bg-rose-500" style={{ width: `${hpPct}%` }} />
                        </div>
                        <p className="mt-0.5 font-mono text-[9px] font-bold text-rose-200">
                          잔여 {u.currentTroops.toLocaleString()}명
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 연전별 1차전~N차전 선택 탭 + 3vs3 리플레이 */}
          {activeBout && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {result.bouts.map((b, idx) => {
                  const active = idx === selectedBoutIdx;
                  return (
                    <button
                      key={`bout-${b.boutIndex}-${b.enemyUnitId}`}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedBoutIdx(idx);
                        setPlaying(false);
                        setStepIdx(-1);
                      }}
                      className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? "border-[#F0D395] bg-[#342815] text-[#FFF3D1]"
                          : "border-[#435263] bg-[#18202B] text-[#BAC7D4] hover:border-[#BDA06E]"
                      }`}
                    >
                      {b.boutIndex}차전 · {b.enemyCommanderName}{" "}
                      <span className={b.enemySentHome ? "text-emerald-300" : "text-rose-300"}>
                        {b.enemySentHome ? "(격파·귀환)" : "(교착)"}
                      </span>
                      <span className="ml-1 font-mono text-[9px] text-amber-200/80">
                        피로×{b.fatigueMultiplier.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <BattleReplayStage
                report={activeBout.report}
                rounds={rounds}
                generals={allGenerals}
                effectiveIdx={effectiveIdx}
                activeStep={effectiveIdx >= 0 ? rounds[effectiveIdx] ?? null : null}
                highlightStepIdx={activeBout.analytics.highlightStepIdx}
                isFinalStep={rounds.length === 0 || effectiveIdx >= rounds.length - 1}
                playing={playing}
                speed={speed}
                onTogglePlay={() => {
                  if (playing) {
                    setPlaying(false);
                    return;
                  }
                  if (stepIdx < 0 || stepIdx >= rounds.length - 1) setStepIdx(0);
                  setPlaying(true);
                }}
                onToggleSpeed={() => setSpeed((s) => (s === 1 ? 2 : 1))}
                onStepDelta={(d) => {
                  setPlaying(false);
                  setStepIdx((prev) =>
                    Math.max(0, Math.min(rounds.length - 1, (prev < 0 ? rounds.length - 1 : prev) + d))
                  );
                }}
                onReset={() => {
                  setPlaying(false);
                  setStepIdx(0);
                }}
                onJumpToStep={(idx) => {
                  setPlaying(false);
                  setStepIdx(idx);
                }}
              />

              <BattleRoundChronicle
                rounds={rounds}
                activeStepIdx={effectiveIdx}
                onSelectStep={(idx) => {
                  setPlaying(false);
                  setStepIdx(idx);
                }}
                maxHeightClass="max-h-56"
              />
            </div>
          )}

          {/* 하단 파상공세(제2군/제3군 이어서 돌격!) 또는 완파 후 새 방어선 소환 바 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#BDA06E]/50 bg-[#19222D] p-3">
            {currentStack && result.remainingEnemyCount > 0 ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <ShieldAlert className="h-4 w-4 text-orange-300" />
                  <span className="font-bold text-[#FFF3D1]">
                    적 주둔 {result.remainingEnemyCount}부대 잔존! 후속 부대로 이어서 돌파하세요:
                  </span>
                  {followUpSquads.length > 0 && (
                    <select
                      value={nextSquadId}
                      onChange={(e) => setNextSquadId(e.target.value)}
                      className="rounded border border-[#536478] bg-[#121821] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      {followUpSquads.map((sq) => (
                        <option key={sq.id} value={sq.id}>
                          {sq.name} ({TROOP_LABELS[sq.troopType]} · {sq.troopsCount.toLocaleString()}명)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!nextSquadId}
                  onClick={() => {
                    soundEngine.playWarDrum();
                    onFollowUpCharge(nextSquadId);
                  }}
                  className="flex items-center gap-1.5 rounded-[2px] bg-[#B83227] px-4 py-2 text-xs font-black text-white shadow hover:bg-[#D13B2F] disabled:opacity-45"
                >
                  <Swords className="h-4 w-4" />
                  후속 부대 이어서 돌격!
                </button>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Trophy className="h-4 w-4 text-amber-300" />
                  전선 완전 돌파 성공! 적 주둔 방어선 5부대를 모두 본성으로 돌려보냈습니다!
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playWarDrum();
                      onRespawnStack("STANDARD");
                    }}
                    className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-3 py-1.5 text-xs font-bold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    표준 5부대 다시 소환
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playWarDrum();
                      onRespawnStack("ELITE");
                    }}
                    className="flex items-center gap-1 rounded-[2px] border border-orange-400/75 bg-orange-950/75 px-3 py-1.5 text-xs font-bold text-orange-200 hover:bg-orange-900/75"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    정예 5부대 도전!
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
