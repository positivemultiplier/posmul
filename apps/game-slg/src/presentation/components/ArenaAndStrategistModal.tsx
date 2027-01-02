"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import { recordDailyArenaMatchAction } from "@/app/actions/cheonha-mod31.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { GeneralEntity, PlayerEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  DAILY_ARENA_MAX_REWARDS_PER_DAY,
  hydrateDailyArenaState,
} from "@/domain/services/cheonha-daily-arena-policy";
import type { StrategistRecommendation } from "@/domain/services/ai-strategist.service";
import {
  ARENA_FAIR_CAP_LEVEL,
  ARENA_FAIR_CAP_TROOPS,
  ARENA_PREDICTION_WINDOW_SECONDS,
  buildDefaultPlayerArenaDecks,
  canPlaceArenaPrediction,
  computeBlindDeckHash,
  createDailyArenaOpponents,
  runArenaSeriesMatch,
  validateArenaDeckSet,
  type ArenaDeckSlot,
  type ArenaPhase,
  type ArenaPredictionTicket,
  type ArenaSeriesResult,
  type FactionSide,
} from "@/domain/services/arena-tournament.service";
import { FORMATION_SPECS, type FormationType } from "@/domain/services/synergy-and-formation";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { AiStrategistPanel } from "./AiStrategistPanel";
import { BattleWarReportView } from "./BattleWarReportView";
import { OfficialFormationCodexPanel } from "./OfficialFormationCodexPanel";
import { RomanceTacticsPanel } from "./RomanceTacticsPanel";
import { ScenarioStratagemsPanel } from "./ScenarioStratagemsPanel";
import { SeasonSettlementAndHeirloomPanel } from "./SeasonSettlementAndHeirloomPanel";
import { YanwuArenaAndMeritShopPanel } from "./YanwuArenaAndMeritShopPanel";

interface ArenaAndStrategistModalProps {
  readonly open: boolean;
  readonly player: PlayerEntity | null;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly defaultTab?: "ARENA" | "STRATEGIST";
  readonly isSandboxMode?: boolean;
  readonly onNotify?: (kind: "ok" | "err", message: string) => void;
  readonly onSnapshotUpdated?: (snapshot: WorldSnapshotDto) => void;
  readonly onClose: () => void;
}

const TROOP_OPTIONS: readonly TroopType[] = ["CAVALRY", "SPEAR", "ARCHER", "SHIELD"];
const FORMATION_OPTIONS: readonly FormationType[] = [
  "BALANCED",
  "FISH_SCALE",
  "CRANE_WING",
  "SQUARE_SHIELD",
];
const PMP_STAKES = [50, 100, 200, 500] as const;

/**
 * Phase A: 1일 연무전(24시간 Bo3 블라인드 덱 + 3분 예측 마켓 + 8라운드 리플레이) & AI 군사 통합 모달
 */
export function ArenaAndStrategistModal({
  open,
  player,
  allGenerals,
  myGenerals,
  defaultTab = "ARENA",
  isSandboxMode = false,
  onNotify,
  onSnapshotUpdated,
  onClose,
}: ArenaAndStrategistModalProps) {
  const [tab, setTab] = useState<"ARENA" | "REWARDS" | "STRATEGIST">(defaultTab);
  const serverArenaState = useMemo(
    () => hydrateDailyArenaState(player?.dailyArenaState ?? null),
    [player?.dailyArenaState]
  );
  const opponents = useMemo(() => createDailyArenaOpponents(), []);
  const [opponentId, setOpponentId] = useState<string>(opponents[0]?.id ?? "");
  const [phase, setPhase] = useState<ArenaPhase>("BLIND_SUBMIT");
  const [playerDecks, setPlayerDecks] = useState<ReadonlyArray<ArenaDeckSlot>>(() =>
    buildDefaultPlayerArenaDecks({ allGenerals, myGenerals })
  );
  const [matchId, setMatchId] = useState<string>(() => `arena-${Date.now()}`);
  const [blindHash, setBlindHash] = useState<string | null>(null);
  const [predictionClosesAtIso, setPredictionClosesAtIso] = useState<string | null>(null);
  const [spectatorMode, setSpectatorMode] = useState<boolean>(false);
  const [pickedSide, setPickedSide] = useState<FactionSide>("BLUE");
  const [stakePmp, setStakePmp] = useState<number>(100);
  const [ticket, setTicket] = useState<ArenaPredictionTicket | null>(null);
  const [deckError, setDeckError] = useState<string | null>(null);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [seriesResult, setSeriesResult] = useState<ArenaSeriesResult | null>(null);
  const [activeSetIdx, setActiveSetIdx] = useState<number>(0);

  const nowMs = useSharedNowMs(1000, open && phase === "PREDICTION_OPEN");

  useEffect(() => {
    if (open) setTab(defaultTab);
  }, [open, defaultTab]);

  useEffect(() => {
    if (playerDecks.length === 0 && allGenerals.length >= 3) {
      setPlayerDecks(buildDefaultPlayerArenaDecks({ allGenerals, myGenerals }));
    }
  }, [allGenerals, myGenerals, playerDecks.length]);

  if (!open) return null;

  const opponent = opponents.find((o) => o.id === opponentId) ?? opponents[0]!;
  const bluePlayerId = player?.id ?? "guest-blue-player";
  const predRemainSec = predictionClosesAtIso
    ? Math.max(0, Math.ceil((new Date(predictionClosesAtIso).getTime() - nowMs) / 1000))
    : 0;

  const updateDeckSlot = (
    idx: number,
    patch: Partial<Pick<ArenaDeckSlot, "troopType" | "formation">>
  ) => {
    setPlayerDecks((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, ...patch } : d))
    );
  };

  const handleApplyStrategistDeck = (rec: StrategistRecommendation) => {
    const appliedSlot: ArenaDeckSlot = {
      slotIndex: 0,
      label: `${rec.badge} · ${rec.title}`,
      troopType: rec.troopType,
      formation: rec.formation,
      generals: [rec.members[0].general, rec.members[1].general, rec.members[2].general],
      levels: [rec.members[0].level, rec.members[1].level, rec.members[2].level],
    };
    setPlayerDecks((prev) => {
      if (prev.length === 0) return [appliedSlot];
      return [appliedSlot, ...prev.slice(1)];
    });
    setPhase("BLIND_SUBMIT");
    setSeriesResult(null);
    setTicket(null);
    setTab("ARENA");
    onNotify?.("ok", `🧠 AI 군사 [${rec.title}]을 연무전 1번 덱에 배치했습니다!`);
  };

  const handleSubmitBlindDeck = () => {
    const check = validateArenaDeckSet(playerDecks);
    if (!check.ok) {
      const msg = check.reason ?? "단일 세트(3인) 내 중복 무장이 있어 제출할 수 없습니다.";
      setDeckError(msg);
      onNotify?.("err", msg);
      return;
    }
    setDeckError(null);
    const nextMatchId = `arena-${Date.now()}`;
    const hash = computeBlindDeckHash({
      matchId: nextMatchId,
      playerId: bluePlayerId,
      side: "BLUE",
      decks: playerDecks.map((d) => ({
        troopType: d.troopType,
        generalIds: [d.generals[0].id, d.generals[1].id, d.generals[2].id],
      })),
    });
    const closesIso = new Date(Date.now() + ARENA_PREDICTION_WINDOW_SECONDS * 1000).toISOString();
    setMatchId(nextMatchId);
    setBlindHash(hash);
    setPredictionClosesAtIso(closesIso);
    setTicket(null);
    setPredictionError(null);
    setSeriesResult(null);
    setPhase("PREDICTION_OPEN");
    soundEngine.playRallyHorn();
    onNotify?.("ok", "🔒 블라인드 덱 제출 완료! 교전 전 3분 승자 예측 마켓이 열렸습니다.");
  };

  const handlePlacePrediction = () => {
    if (!predictionClosesAtIso) return;
    const predictorId = spectatorMode ? "spectator-viewer" : bluePlayerId;
    const check = canPlaceArenaPrediction({
      nowMs: Date.now(),
      predictionClosesAtIso,
      predictorPlayerId: predictorId,
      bluePlayerId,
      redPlayerId: opponent.id,
      pickedSide,
      stakePmp,
    });
    if (!check.ok) {
      setPredictionError(check.reason ?? "예측 참여 불가");
      onNotify?.("err", check.reason ?? "예측 참여 불가");
      return;
    }
    setPredictionError(null);
    setTicket({
      matchId,
      predictorPlayerId: predictorId,
      pickedSide,
      stakePmp,
      placedAtIso: new Date().toISOString(),
      predictionClosesAtIso,
      rewardChannel: "PREDICTION_MARKET_PMC_HOOK",
    });
    soundEngine.playTreasureDrop();
    onNotify?.(
      "ok",
      `📊 ${pickedSide === "BLUE" ? "청진영" : "홍진영"} 승리에 ${stakePmp} PMP 예측 완료! (적중 시 Prediction 마켓 PMC 정산 훅 기록)`
    );
  };

  const handleStartSeriesBattle = () => {
    const result = runArenaSeriesMatch({
      matchId,
      format: "BO3",
      seed: Date.now() % 100000,
      blueName: player?.nickname ?? "청진영 선봉",
      redName: opponent.name,
      blueDecks: playerDecks,
      redDecks: opponent.decks,
      prediction: ticket,
    });
    setSeriesResult(result);
    setActiveSetIdx(0);
    setPhase("SETTLED");
    if (result.winnerSide === "BLUE") {
      soundEngine.playFanfare(true);
    } else {
      soundEngine.playWarDrum();
    }
    if (player) {
      void recordDailyArenaMatchAction({
        matchId,
        opponentName: opponent.name,
        winnerSide: result.winnerSide === "BLUE" ? "BLUE" : "RED",
        blueWins: result.blueWins,
        redWins: result.redWins,
        predictedSide: ticket?.pickedSide ?? null,
      }).then((res) => {
        if (res.ok) {
          onSnapshotUpdated?.(res.data.snapshot);
          onNotify?.("ok", res.data.note);
        } else {
          onNotify?.("err", res.error);
        }
      });
    }
  };

  const resetMatch = () => {
    setPhase("BLIND_SUBMIT");
    setSeriesResult(null);
    setTicket(null);
    setPredictionError(null);
    setBlindHash(null);
    setPredictionClosesAtIso(null);
  };

  const activeSet = seriesResult?.sets[activeSetIdx] ?? seriesResult?.sets[0] ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/60">
        {/* 《삼국지: 천하결전》 연무장 고대 비무대 키비주얼 헤더 + 3탭 */}
        <div className="relative overflow-hidden border-b border-[#BDA06E]/45 px-4 py-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-45"
            style={{ backgroundImage: "url('/assets/scenes/arena-yanwu-bg.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C121B]/90 via-[#0C121B]/72 to-[#0C121B]/90"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sm font-black tracking-wide text-[#FFF7E2]">
                연무장 · 책사 전략실
              </h2>
              <span className="rounded-[2px] border border-emerald-400/55 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                공정 상한 · Lv.{ARENA_FAIR_CAP_LEVEL} · {ARENA_FAIR_CAP_TROOPS.toLocaleString()}명 · P2W 0%
              </span>
              <span className="rounded-[2px] border border-amber-400/55 bg-amber-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                실서버 전적 {serverArenaState.wins}승 {serverArenaState.losses}패 · 예측적중 {serverArenaState.predictionHits} · 일일보상 {serverArenaState.dailyRewardCount}/{DAILY_ARENA_MAX_REWARDS_PER_DAY}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-[2px] border border-[#4A5B6E]/75 bg-[#0F141C]/90 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab("ARENA");
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 font-bold transition ${
                    tab === "ARENA" ? "tactics-btn-gold !text-[#1A1308]" : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Swords className="h-3.5 w-3.5" />
                  1일 연무전
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab("REWARDS");
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 font-bold transition ${
                    tab === "REWARDS" ? "tactics-btn-gold !text-[#1A1308]" : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  연무 보상 · 상점
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab("STRATEGIST");
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 font-bold transition ${
                    tab === "STRATEGIST" ? "tactics-btn-gold !text-[#1A1308]" : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Brain className="h-3.5 w-3.5" />
                  AI 군사
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-[#DFC186] hover:bg-[#2B3746] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-3.5">
          {tab === "STRATEGIST" ? (
            <div className="space-y-4">
              <AiStrategistPanel
                allGenerals={allGenerals}
                myGenerals={myGenerals}
                onApplyDeckToArena={handleApplyStrategistDeck}
              />
              <OfficialFormationCodexPanel
                allGenerals={allGenerals}
                myGenerals={myGenerals}
                onApplyDeck={(deck) => {
                  const matched = deck.generals
                    .map((n) => allGenerals.find((g) => g.name === n))
                    .filter((g): g is GeneralEntity => Boolean(g));
                  const filled: GeneralEntity[] = [...matched];
                  for (const g of allGenerals) {
                    if (filled.length >= 3) break;
                    if (!filled.some((m) => m.id === g.id)) filled.push(g);
                  }
                  if (filled.length >= 3) {
                    const appliedSlot: ArenaDeckSlot = {
                      slotIndex: 0,
                      label: `${deck.seasonLabel} · ${deck.title}`,
                      troopType: deck.troopType,
                      formation: deck.formation,
                      generals: [filled[0]!, filled[1]!, filled[2]!],
                      levels: [ARENA_FAIR_CAP_LEVEL, ARENA_FAIR_CAP_LEVEL, ARENA_FAIR_CAP_LEVEL],
                    };
                    setPlayerDecks((prev) => (prev.length === 0 ? [appliedSlot] : [appliedSlot, ...prev.slice(1)]));
                    setPhase("BLIND_SUBMIT");
                    setSeriesResult(null);
                    setTicket(null);
                    setTab("ARENA");
                    onNotify?.("ok", `✓ [${deck.title}] 조합을 1세트 연무 덱에 적용했습니다! (추천 전법: ${deck.recommendedTactics.join(", ")})`);
                  } else {
                    onNotify?.("ok", `[${deck.title}] 추천 전법: ${deck.recommendedTactics.join(", ")}`);
                  }
                }}
              />
              <SeasonSettlementAndHeirloomPanel
                player={player}
                myGenerals={myGenerals}
                onNotify={onNotify}
                onSnapshotUpdated={onSnapshotUpdated}
              />
              <RomanceTacticsPanel
                player={player}
                onNotify={onNotify}
                onSnapshotUpdated={onSnapshotUpdated}
              />
              <ScenarioStratagemsPanel
                player={player}
                onNotify={onNotify}
                onSnapshotUpdated={onSnapshotUpdated}
              />
            </div>
          ) : tab === "REWARDS" ? (
            <YanwuArenaAndMeritShopPanel player={player} />
          ) : (
            <div className="space-y-3.5">
              {/* 단계 표시바 */}
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
                {[
                  { id: "BLIND_SUBMIT", label: "① 블라인드 덱 제출" },
                  { id: "PREDICTION_OPEN", label: "② 교전 전 3분 예측 (PMP→PMC)" },
                  { id: "SETTLED", label: "③ Bo3 8라운드 리플레이 & 정산" },
                ].map((step) => {
                  const active = phase === step.id;
                  return (
                    <div
                      key={step.id}
                      className={`rounded border py-1.5 ${
                        active
                          ? "border-[#FACC15] bg-amber-950/55 text-[#FEF08A]"
                          : "border-slate-700/80 bg-[#101620] text-slate-400"
                      }`}
                    >
                      {step.label}
                    </div>
                  );
                })}
              </div>

              {/* PHASE 1: 블라인드 덱 편성 & 대진 선택 */}
              {phase === "BLIND_SUBMIT" && (
                <div className="space-y-3">
                  {/* 대진 상대 선택 */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {opponents.map((op) => {
                      const selected = op.id === opponent.id;
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setOpponentId(op.id);
                          }}
                          className={`rounded border p-2.5 text-left transition ${
                            selected
                              ? "border-rose-400 bg-rose-950/45 text-white"
                              : "border-slate-700 bg-[#111824] text-slate-300 hover:border-rose-400/50"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-rose-300">{op.title}</span>
                            <span className="font-mono text-amber-200">{op.tierBadge}</span>
                          </div>
                          <div className="mt-1 text-xs font-black">{op.name}</div>
                          <div className="mt-0.5 text-[10px] opacity-80">{op.strategySummary}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 내 청진영 3인 1부대 3세트 편성 */}
                  <div className="rounded border border-[#BDA06E]/45 bg-[#121924] p-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#F0D395]">
                        청진영 출진 덱 (3판 2선승 · 3인 1부대 × 3세트)
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab("STRATEGIST")}
                        className="flex items-center gap-1 rounded border border-sky-400/55 bg-sky-950/55 px-2.5 py-1 text-[10.5px] font-bold text-sky-200 hover:bg-sky-900/65"
                      >
                        <Brain className="h-3 w-3" />
                        AI 군사 추천 불러오기
                      </button>
                    </div>
                    <p className="mb-2 text-[10.5px] text-slate-300">
                      편성 규칙: <strong className="text-amber-200">단일 세트(3인) 내 중복 무장 금지</strong> · 1~3세트 간 중복 출전 허용 (보유·체험 무장 풀 기준)
                    </p>
                    {deckError && (
                      <div className="mb-2 flex items-center gap-1.5 rounded border border-rose-400/65 bg-rose-950/55 px-2.5 py-1.5 text-xs font-bold text-rose-200">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{deckError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
                      {playerDecks.map((deck, idx) => (
                        <div
                          key={idx}
                          className="space-y-2 rounded border border-slate-700/80 bg-[#0B1018] p-2.5"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-black text-sky-200">
                              {idx + 1}세트 · {deck.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1 text-[10.5px]">
                            {deck.generals.map((g, gIdx) => (
                              <span
                                key={`${idx}-${g.code}-${gIdx}`}
                                className="rounded border border-amber-400/40 bg-amber-950/40 px-1.5 py-0.5 font-bold text-amber-100"
                              >
                                {g.name} Lv.{deck.levels[gIdx]}
                              </span>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                            <select
                              value={deck.troopType}
                              onChange={(e) =>
                                updateDeckSlot(idx, { troopType: e.target.value as TroopType })
                              }
                              className="rounded border border-slate-600 bg-[#141D2A] px-2 py-1 text-white"
                            >
                              {TROOP_OPTIONS.map((t) => (
                                <option key={t} value={t}>
                                  {TROOP_LABELS[t]}
                                </option>
                              ))}
                            </select>
                            <select
                              value={deck.formation}
                              onChange={(e) =>
                                updateDeckSlot(idx, { formation: e.target.value as FormationType })
                              }
                              className="rounded border border-slate-600 bg-[#141D2A] px-2 py-1 text-white"
                            >
                              {FORMATION_OPTIONS.map((f) => (
                                <option key={f} value={f}>
                                  {FORMATION_SPECS[f].name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleSubmitBlindDeck}
                      className="tactics-btn-gold mt-3 flex w-full items-center justify-center gap-2 rounded py-2.5 text-xs font-black"
                    >
                      <Lock className="h-4 w-4" />
                      블라인드 덱 확정 제출 → 양측 공개 & 3분 승자 예측 오픈
                    </button>
                  </div>
                </div>
              )}

              {/* PHASE 2: 양측 동시 공개 + 교전 전 3분 승자 예측 마켓 */}
              {phase === "PREDICTION_OPEN" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400/55 bg-amber-950/35 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 font-black text-amber-200">
                      <Clock className="h-4 w-4" />
                      교전 전 승자 예측 마켓 오픈 — 마감까지 {Math.floor(predRemainSec / 60)}:
                      {String(predRemainSec % 60).padStart(2, "0")}
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      블라인드 해시: {blindHash}
                    </span>
                  </div>

                  {/* 동시 공개된 양측 3세트 대진표 */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded border border-sky-400/50 bg-sky-950/25 p-2.5">
                      <div className="text-xs font-black text-sky-200">
                        🔵 청진영 ({player?.nickname ?? "나"}) 공개 덱
                      </div>
                      <div className="mt-1.5 space-y-1 text-[11px]">
                        {playerDecks.map((d, idx) => (
                          <div key={idx} className="flex justify-between rounded bg-black/35 px-2 py-1">
                            <span className="text-white">
                              {idx + 1}세트: {d.generals.map((g) => g.name).join("·")}
                            </span>
                            <span className="text-sky-300">{TROOP_LABELS[d.troopType]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded border border-rose-400/50 bg-rose-950/25 p-2.5">
                      <div className="text-xs font-black text-rose-200">
                        🔴 홍진영 ({opponent.name}) 공개 덱
                      </div>
                      <div className="mt-1.5 space-y-1 text-[11px]">
                        {opponent.decks.map((d, idx) => (
                          <div key={idx} className="flex justify-between rounded bg-black/35 px-2 py-1">
                            <span className="text-white">
                              {idx + 1}세트: {d.generals.map((g) => g.name).join("·")}
                            </span>
                            <span className="text-rose-300">{TROOP_LABELS[d.troopType]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 3분 승자 예측 마켓 패널 */}
                  <div className="space-y-2.5 rounded border border-[#BDA06E]/55 bg-[#121924] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-black text-[#F0D395]">
                          📊 승자 예측 마켓 (교전 전 3분 · PMP 참여)
                        </span>
                        <p className="mt-0.5 text-[10.5px] font-semibold text-emerald-300">
                          게임 내 PMC 직접 지급 없음 (Prediction 마켓 정산 전용)
                        </p>
                      </div>
                      {isSandboxMode ? (
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={spectatorMode}
                            onChange={(e) => {
                              setSpectatorMode(e.target.checked);
                              setPredictionError(null);
                            }}
                          />
                          관전자 시점 전환 (시뮬레이션)
                        </label>
                      ) : (
                        <span className="rounded border border-emerald-400/45 bg-emerald-950/50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200">
                          참전 진영(청진영) · 역베팅 자동 차단
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPickedSide("BLUE");
                          setPredictionError(null);
                        }}
                        className={`rounded border py-2 text-xs font-black ${
                          pickedSide === "BLUE"
                            ? "border-sky-300 bg-sky-900/70 text-white"
                            : "border-slate-700 bg-[#0B1018] text-slate-300"
                        }`}
                      >
                        🔵 청진영 승리 예측
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPickedSide("RED");
                          setPredictionError(null);
                        }}
                        className={`rounded border py-2 text-xs font-black ${
                          pickedSide === "RED"
                            ? "border-rose-300 bg-rose-900/70 text-white"
                            : "border-slate-700 bg-[#0B1018] text-slate-300"
                        }`}
                      >
                        🔴 홍진영 승리 예측 {!spectatorMode ? "(상대 진영)" : ""}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {PMP_STAKES.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setStakePmp(amt)}
                          className={`rounded border px-2.5 py-1 font-mono text-xs font-bold ${
                            stakePmp === amt
                              ? "border-amber-300 bg-amber-950/70 text-amber-200"
                              : "border-slate-700 bg-[#0B1018] text-slate-300"
                          }`}
                        >
                          {amt} PMP
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handlePlacePrediction}
                        className="ml-auto rounded border border-emerald-400/70 bg-emerald-900/75 px-3 py-1.5 text-xs font-black text-emerald-100 hover:bg-emerald-800"
                      >
                        예측 참여 확정
                      </button>
                    </div>

                    {predictionError && (
                      <div className="flex items-center gap-1.5 rounded border border-rose-400/60 bg-rose-950/55 px-2.5 py-1.5 text-xs font-bold text-rose-200">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{predictionError}</span>
                      </div>
                    )}
                    {ticket && (
                      <div className="flex items-center gap-1.5 rounded border border-emerald-400/60 bg-emerald-950/50 px-2.5 py-1.5 text-xs font-bold text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          예측 접수 완료: {ticket.pickedSide === "BLUE" ? "청진영" : "홍진영"} ·{" "}
                          {ticket.stakePmp} PMP (교전 개시 즉시 마감)
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleStartSeriesBattle}
                      className="flex w-full items-center justify-center gap-2 rounded bg-[#A3362C] py-2.5 text-xs font-black text-white hover:bg-[#BE3E32]"
                    >
                      <Swords className="h-4 w-4" />
                      예측 마감 & 3판 2선승(Bo3) 연무전 즉시 개시!
                    </button>
                  </div>
                </div>
              )}

              {/* PHASE 3: Bo3 결과 + 8라운드 리플레이 관전 + 스카우트 평점 & 관문전 연계 */}
              {phase === "SETTLED" && seriesResult && (
                <div className="space-y-3">
                  {/* 최종 스코어보드 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#BDA06E]/65 bg-gradient-to-r from-sky-950/60 via-[#151D29] to-rose-950/60 px-4 py-3">
                    <div className="text-sm font-black text-sky-200">{seriesResult.blueName}</div>
                    <div className="text-center">
                      <div className="font-mono text-2xl font-black text-[#FEF08A]">
                        {seriesResult.blueWins} : {seriesResult.redWins}
                      </div>
                      <div className="text-[11px] font-bold text-amber-200">
                        {seriesResult.winnerSide === "BLUE"
                          ? "🏆 청진영 연무전 승리!"
                          : seriesResult.winnerSide === "RED"
                            ? "홍진영 연무전 승리"
                            : "무승부"}
                      </div>
                    </div>
                    <div className="text-sm font-black text-rose-200">{seriesResult.redName}</div>
                  </div>

                  {/* 스카우트 평점 · 관문전 연계 · 예측 정산 훅 3카드 */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                    <div className="rounded border border-amber-400/50 bg-amber-950/30 p-2.5">
                      <div className="flex items-center gap-1 font-black text-amber-200">
                        <Award className="h-3.5 w-3.5" /> 선봉장 용병 스카우트 평점
                      </div>
                      <div className="mt-1 font-mono text-base font-black text-white">
                        {seriesResult.scoutRating.grade}등급 ({seriesResult.scoutRating.score}점 · 승률{" "}
                        {seriesResult.scoutRating.winRatePct}%)
                      </div>
                      <div className="text-[10.5px] text-amber-200/90">
                        {seriesResult.scoutRating.mercenaryTag}
                      </div>
                    </div>

                    <div className="rounded border border-sky-400/50 bg-sky-950/30 p-2.5">
                      <div className="flex items-center gap-1 font-black text-sky-200">
                        <Trophy className="h-3.5 w-3.5" /> 주말 3일천하 관문전 연계
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-white">
                        {seriesResult.gateBonus.summary}
                      </div>
                    </div>

                    <div className="rounded border border-emerald-400/50 bg-emerald-950/30 p-2.5">
                      <div className="flex items-center gap-1 font-black text-emerald-200">
                        <Sparkles className="h-3.5 w-3.5" /> 예측 마켓 정산 훅
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-white">
                        {seriesResult.predictionSettlement.hookLabel}
                      </div>
                    </div>
                  </div>

                  {/* 세트 선택 탭 + 기존 BattleWarReportView 8라운드 리플레이 내장 */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {seriesResult.sets.map((s, idx) => (
                        <button
                          key={s.setNumber}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setActiveSetIdx(idx);
                          }}
                          className={`rounded border px-3 py-1 text-xs font-bold ${
                            activeSetIdx === idx
                              ? "tactics-btn-gold"
                              : "border-slate-700 bg-[#121924] text-slate-300"
                          }`}
                        >
                          {s.setNumber}세트 ({s.winnerSide === "BLUE" ? "청 승" : s.winnerSide === "RED" ? "홍 승" : "무"})
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={resetMatch}
                      className="rounded border border-[#BDA06E]/60 bg-[#1B2432] px-3 py-1 text-xs font-bold text-[#F0D395] hover:bg-[#273448]"
                    >
                      새 연무전 도전
                    </button>
                  </div>

                  {activeSet && (
                    <BattleWarReportView
                      key={activeSet.report.id}
                      report={activeSet.report}
                      generals={allGenerals}
                      defaultTab="REPLAY"
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
