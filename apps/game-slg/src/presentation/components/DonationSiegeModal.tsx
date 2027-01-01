"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CheckCircle2,
  Flame,
  Gift,
  HeartHandshake,
  Loader2,
  MapPin,
  Shield,
  Sparkles,
  Target,
  Trophy,
  X,
} from "lucide-react";
import {
  claimCityPredictionRewardAction,
  voteCityPredictionAction,
} from "@/app/actions/cheonha-mod22.actions";
import type { CityEntity, PlayerEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  CITY_PREDICTION_HIT_GOLD_REWARD,
  CITY_PREDICTION_HIT_MERIT_REWARD,
  hydrateCityPredictionsState,
  type CityPredictionsServerState,
} from "@/domain/services/cheonha-city-prediction-policy";
import {
  getCityGarrisonStatus,
  getRemainingHoldSeconds,
  resolveCityDonationInfo,
} from "@/domain/services/city-siege-policy";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { SiegeDelegationPanel } from "./SiegeDelegationPanel";

interface DonationSiegeModalProps {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayer?: PlayerEntity | null;
  readonly mySquads?: ReadonlyArray<SquadEntity>;
  readonly isPending?: boolean;
  readonly onSaveSiegeDelegation?: (input: {
    readonly cityId: string;
    readonly delayMinutes: number;
    readonly squadIds: ReadonlyArray<string>;
    readonly garrisonDelegated: boolean;
    readonly recruitDelegated: boolean;
  }) => void;
  readonly onCancelSiegeDelegation?: () => void;
  readonly onFocusCity: (q: number, r: number) => void;
  readonly onClose: () => void;
}

const PREDICTION_FACTIONS = [
  { key: "USER", label: "우리 연맹 · 유저 군주", tone: "border-sky-400/60 bg-sky-950/60 text-sky-200" },
  { key: "AI_WEI", label: "AI 조조 (위군)", tone: "border-purple-400/60 bg-purple-950/60 text-purple-200" },
  { key: "AI_WU", label: "AI 손권 (오군)", tone: "border-rose-400/60 bg-rose-950/60 text-rose-200" },
  { key: "NEUTRAL", label: "중립 수비군 방어", tone: "border-amber-400/60 bg-amber-950/60 text-amber-200" },
] as const;

type PredictionChoiceKey = (typeof PREDICTION_FACTIONS)[number]["key"];

function resolveWinnerCategory(city: CityEntity, owner: PlayerEntity | null): PredictionChoiceKey {
  if (!owner) return "NEUTRAL";
  if (owner.factionType === "USER") return "USER";
  if (owner.nickname.includes("손권") || owner.nickname.includes("오")) return "AI_WU";
  return "AI_WEI";
}

export function DonationSiegeModal({
  cities,
  playersById,
  myPlayer = null,
  mySquads = [],
  isPending = false,
  onSaveSiegeDelegation,
  onCancelSiegeDelegation,
  onFocusCity,
  onClose,
}: DonationSiegeModalProps) {
  const nowMs = useSharedNowMs(1000);
  const [predictionState, setPredictionState] = useState<CityPredictionsServerState>(() =>
    hydrateCityPredictionsState(myPlayer?.cityPredictions ?? null)
  );
  const [predictionNote, setPredictionNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPredictionPending, startPredictionTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "HOLDING" | "OPEN" | "DONATED">("ALL");

  const predictions = predictionState.picksByCityId;
  const claimedSet = useMemo(() => new Set(predictionState.claimedCityIds), [predictionState.claimedCityIds]);

  const handleVotePrediction = (cityId: string, choice: PredictionChoiceKey) => {
    soundEngine.playClick();
    setPredictionNote(null);
    startPredictionTransition(async () => {
      const res = await voteCityPredictionAction({ cityId, choice });
      if (!res.ok) {
        setPredictionNote({ ok: false, text: res.error });
        return;
      }
      setPredictionState(res.data.state);
      setPredictionNote({ ok: true, text: res.data.note });
    });
  };

  const handleClaimPredictionReward = (cityId: string) => {
    soundEngine.playClick();
    setPredictionNote(null);
    startPredictionTransition(async () => {
      const res = await claimCityPredictionRewardAction({ cityId });
      if (!res.ok) {
        setPredictionNote({ ok: false, text: res.error });
        return;
      }
      setPredictionState(res.data.state);
      setPredictionNote({ ok: true, text: res.data.note });
      soundEngine.playFanfare(false);
    });
  };

  const impactStats = useMemo(() => {
    let totalKrw = 0;
    let confirmedKrw = 0;
    let donatedCount = 0;
    let holdingCount = 0;
    let hitCount = 0;

    for (const c of cities) {
      const val = resolveCityDonationInfo(c).valueKrw;
      totalKrw += val;
      if (c.status === "DONATED") {
        donatedCount += 1;
        confirmedKrw += val;
        const owner = c.ownerPlayerId ? playersById.get(c.ownerPlayerId) ?? null : null;
        if (predictions[c.id] && predictions[c.id] === resolveWinnerCategory(c, owner)) {
          hitCount += 1;
        }
      } else if (c.status === "HOLDING") {
        holdingCount += 1;
      }
    }
    return {
      totalKrw,
      confirmedKrw,
      donatedCount,
      holdingCount,
      openCount: Math.max(0, cities.length - donatedCount - holdingCount),
      votedCount: Object.keys(predictions).length,
      hitCount,
    };
  }, [cities, playersById, predictions]);

  const filteredCities = useMemo(() => {
    const statusRank = (st: CityEntity["status"]): number =>
      st === "HOLDING" ? 0 : st === "DONATED" ? 2 : 1;
    return cities
      .filter((c) => {
        if (statusFilter === "HOLDING") return c.status === "HOLDING";
        if (statusFilter === "DONATED") return c.status === "DONATED";
        if (statusFilter === "OPEN") return c.status !== "HOLDING" && c.status !== "DONATED";
        return true;
      })
      .slice()
      .sort((a, b) => statusRank(a.status) - statusRank(b.status) || a.tier - b.tier);
  }, [cities, statusFilter]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 수묵 기부 성채 수성전 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3.5"
          style={{
            backgroundImage: "url('/assets/scenes/donation-bastion-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 48%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/54 via-[#121926]/16 to-[#1B1510]/46" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-emerald-400/60 bg-emerald-950/80 backdrop-blur-sm">
                <HeartHandshake className="h-5 w-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-[#FFF7E2] drop-shadow">
                    PosMul 중원 {cities.length}대 기부 성채 · 승자 예측 &amp; 사회공헌
                  </h2>
                  <span className="rounded border border-emerald-400/55 bg-emerald-950/85 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                    기부 확정 {impactStats.donatedCount}/{cities.length}성
                  </span>
                </div>
                <p className="text-[11px] text-[#E4ECF4] drop-shadow">
                  즐겁게 공성·수성할수록 실제 지역사회에 기부물품이 전달되고, 승자 예측 적중 시 명예가 쌓입니다!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-ink-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {/* PosMul 사회공헌 임팩트 요약 3카드 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/35 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <Gift className="h-3.5 w-3.5" />
                시즌 총 기부물품 풀
              </div>
              <p className="mt-1 font-mono text-lg font-black text-white">
                {impactStats.totalKrw.toLocaleString()}원
              </p>
              <p className="text-[10px] text-emerald-200/80">
                확정 전달 {impactStats.confirmedKrw.toLocaleString()}원 ({impactStats.donatedCount}/{cities.length}성채)
              </p>
            </div>
            <div className="rounded-lg border border-amber-400/40 bg-amber-950/30 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                <Flame className="h-3.5 w-3.5" />
                현재 공성·수성 격전지
              </div>
              <p className="mt-1 font-mono text-lg font-black text-amber-200">
                {impactStats.holdingCount}개 성채 교전 중
              </p>
              <p className="text-[10px] text-amber-200/80">
                성채 점령 후 수성 완료 시 기부자 명의 영구 등재
              </p>
            </div>
            <div className="rounded-lg border border-sky-400/40 bg-sky-950/35 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                <Target className="h-3.5 w-3.5" />
                &ldquo;그 성을 차지할 자는?&rdquo; 내 예측
              </div>
              <p className="mt-1 font-mono text-lg font-black text-sky-200">
                참여 {impactStats.votedCount}건 · 적중 {impactStats.hitCount}건
              </p>
              <p className="text-[10px] text-sky-200/80">
                아래 각 성채에서 최종 수성 세력을 1클릭 예측하세요!
              </p>
            </div>
          </div>

          {/* MOD-09: 예약 공성(60분 전 자동 출진) & 부대/징병 위탁 실서버 패널 */}
          {myPlayer && (
            <SiegeDelegationPanel
              cities={cities}
              squads={mySquads}
              activeDelegation={myPlayer.siegeDelegation ?? null}
              isPending={isPending}
              onSaveSiegeDelegation={onSaveSiegeDelegation}
              onCancelSiegeDelegation={onCancelSiegeDelegation}
            />
          )}

          {/* 성채 상태 필터 바 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: "ALL", label: `전체 (${cities.length})` },
              { id: "HOLDING", label: `🔥 교전·수성 중 (${impactStats.holdingCount})` },
              { id: "OPEN", label: `⚔️ 공성 가능 (${impactStats.openCount})` },
              { id: "DONATED", label: `🎁 기부 확정 (${impactStats.donatedCount})` },
            ] as const).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setStatusFilter(tab.id);
                  }}
                  className={`rounded border px-2.5 py-1 text-[11px] font-black transition ${
                    active
                      ? "border-[#FACC15] bg-[#2D2412] text-[#FEF08A]"
                      : "border-slate-700/80 bg-[#121923] text-slate-300 hover:border-slate-500 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {predictionNote && (
            <div
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                predictionNote.ok
                  ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
                  : "border-rose-400/50 bg-rose-950/60 text-rose-200"
              }`}
            >
              {predictionNote.text}
            </div>
          )}

          {filteredCities.length === 0 ? (
            <p className="rounded-lg border border-slate-700/60 bg-ink-950/70 py-6 text-center text-xs text-slate-400">
              해당 조건의 기부 성채가 없습니다.
            </p>
          ) : filteredCities.map((city) => {
            const owner = city.ownerPlayerId ? playersById.get(city.ownerPlayerId) ?? null : null;
            const remain = getRemainingHoldSeconds(city, nowMs);
            const garrison = getCityGarrisonStatus({ city });
            const myPick = predictions[city.id];
            const actualWinner = city.status === "DONATED" ? resolveWinnerCategory(city, owner) : null;
            const isPredictionHit = Boolean(actualWinner && myPick && actualWinner === myPick);

            return (
              <div
                key={city.id}
                className="rounded-xl border border-bronze-500/35 bg-ink-950/90 p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{city.name}</span>
                      <span className="text-xs text-bronze-300">{city.regionName}</span>
                      <StatusBadge status={city.status} />
                      <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-rose-200">
                        <Shield className="mr-0.5 inline h-3 w-3 text-rose-400" />
                        수비 {garrison.aliveSquads}/{garrison.totalSquads}부대
                      </span>
                    </div>
                    {(() => {
                      const don = resolveCityDonationInfo(city);
                      return (
                        <p className="mt-1 text-sm font-semibold text-imperial-gold">
                          🎁 {don.itemLabel}
                          <span className="ml-2 text-xs font-normal text-bronze-300">
                            ({don.valueKrw.toLocaleString()}원 상당 · 기부처: {don.recipientLabel})
                          </span>
                        </p>
                      );
                    })()}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onFocusCity(city.centerQ, city.centerR);
                      onClose();
                    }}
                    className="tactics-btn-gold flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    성채로 이동 · 공성
                  </button>
                </div>

                {/* 성벽 내구도 바 */}
                <div className="mt-2.5">
                  <div className="flex justify-between text-[11px] text-stone-400">
                    <span>성벽 내구도 {city.currentDurability} / {city.maxDurability} ({garrison.durabilityPct}%)</span>
                    <span>수비 병력 {garrison.currentTroops.toLocaleString()}명</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
                    <div className="h-full bg-imperial-gold" style={{ width: `${garrison.durabilityPct}%` }} />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-bronze-300">
                    현재 점령: <strong className="text-white">{owner ? owner.nickname : "미점령 (중립 수비군)"}</strong>
                  </span>
                  {city.status === "HOLDING" && (
                    <span className="font-mono font-bold text-amber-300">
                      🔥 수성 확정까지 {Math.floor(remain / 60)}분 {remain % 60}초
                    </span>
                  )}
                  {city.status === "DONATED" && city.bounty?.winnerLabel && (
                    <span className="flex items-center gap-1 font-bold text-emerald-300">
                      <Trophy className="h-3.5 w-3.5" />
                      기부 전달 확정: {city.bounty.winnerLabel}
                    </span>
                  )}
                </div>

                {/* 실시간 승자 예측 투표 바 (공성 개시 전 마감 규칙 적용 — D-20) */}
                {(() => {
                  const isPredictionClosed =
                    garrison.isUnderSiege || city.status === "HOLDING" || city.status === "DONATED";
                  return (
                    <div className="mt-2.5 rounded-lg border border-sky-500/30 bg-[#101824] p-2.5">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                        <span className="flex items-center gap-1 font-bold text-sky-300">
                          <Sparkles className="h-3 w-3" />
                          {city.status === "DONATED"
                            ? "최종 수성 예측 결과"
                            : isPredictionClosed
                              ? "예측 마감 · 공성전 진행 중"
                              : "누가 이 기부 성채를 최종 수성할까요? (공성 개시 전 마감)"}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                            isPredictionClosed
                              ? "border border-rose-400/50 bg-rose-950/70 text-rose-200"
                              : "border border-sky-400/50 bg-sky-950/70 text-sky-200"
                          }`}
                        >
                          {isPredictionClosed ? "🔒 공성 개시 전 마감 완료" : "⏱ 공성 개시 전 마감"}
                        </span>
                        {isPredictionHit && (
                          claimedSet.has(city.id) ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              예측 적중 · 보상 수령 완료
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isPredictionPending}
                              onClick={() => handleClaimPredictionReward(city.id)}
                              className="inline-flex items-center gap-1 rounded border border-emerald-400/70 bg-emerald-900/70 px-2 py-0.5 text-[10px] font-black text-emerald-100 hover:bg-emerald-800/80 disabled:opacity-50"
                            >
                              {isPredictionPending ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Gift className="h-3 w-3" />
                              )}
                              적중 보상 수령 (+{CITY_PREDICTION_HIT_GOLD_REWARD}금 · +{CITY_PREDICTION_HIT_MERIT_REWARD}전공)
                            </button>
                          )
                        )}
                        {myPick && city.status !== "DONATED" && (
                          <span className="font-semibold text-amber-200">
                            서버 저장 완료: {PREDICTION_FACTIONS.find((f) => f.key === myPick)?.label}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {PREDICTION_FACTIONS.map((fac) => {
                          const picked = myPick === fac.key;
                          return (
                            <button
                              key={`${city.id}-${fac.key}`}
                              type="button"
                              disabled={isPredictionClosed || isPredictionPending}
                              onClick={() => handleVotePrediction(city.id, fac.key)}
                              className={`rounded border px-2 py-1 text-[10px] font-bold transition ${
                                picked
                                  ? `${fac.tone} ring-1 ring-amber-300`
                                  : "border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-sky-400/60 hover:text-white"
                              } disabled:cursor-not-allowed disabled:opacity-55`}
                            >
                              {picked ? "✓ " : ""}
                              {fac.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { readonly status: CityEntity["status"] }) {
  const styles: Record<CityEntity["status"], string> = {
    LOCKED: "bg-stone-700/60 text-stone-300",
    OPEN: "bg-amber-500/20 text-amber-300",
    HOLDING: "bg-red-500/25 text-red-200",
    DONATED: "bg-emerald-500/25 text-emerald-300",
  };
  const labels: Record<CityEntity["status"], string> = {
    LOCKED: "개방 예고",
    OPEN: "공성 가능",
    HOLDING: "🔥 수성 공방중",
    DONATED: "✓ 기부 확정",
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
