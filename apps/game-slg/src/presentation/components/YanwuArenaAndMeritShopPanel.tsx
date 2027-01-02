"use client";

import { useEffect, useState, useTransition } from "react";
import { CloudRain, HeartPulse, Package, ShoppingBag, Swords, Trophy } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  buyMeritShopItemAction,
  placeYanwuPredictionAction,
  runYanwuBo3MatchAction,
} from "@/app/actions/cheonha-mod18.actions";
import {
  castQishengRevivalAction,
  claimDailyResourceChestAction,
  exchangeDailyFoodShopAction,
  openResourceChoiceChestAction,
  toggleXuanweiMitigationAction,
} from "@/app/actions/cheonha-mod42.actions";
import {
  hydrateRestFatigueState,
  MAX_REST_FATIGUE_STACKS,
  type RestFatigueServerState,
} from "@/domain/services/cheongyeol-combat-depth";
import {
  DAILY_FOOD_SHOP_CATALOG,
  hydrateDailyFoodShopState,
  RESOURCE_CHEST_AMOUNT_PER_BOX,
  RESOURCE_CHEST_SOURCES,
  type DailyFoodShopItemId,
  type DailyFoodShopServerState,
  type ResourceChestResourceKey,
  type ResourceChestSourceKey,
} from "@/domain/services/cheonha-daily-food-shop-policy";
import {
  evaluateWeatherAndTerrainModifiers,
  OFFICIAL_MERIT_SHOP_ITEMS,
  OFFICIAL_TERRAIN_CATALOG,
  OFFICIAL_WEATHER_CATALOG,
  YANWU_BROCADE_OPTIONS,
  type CheongyeolTerrainId,
  type CheongyeolWeatherId,
  type YanwuBo3Result,
  type YanwuBrocadeId,
} from "@/domain/services/cheongyeol-arena-merit-weather";
import {
  hydrateYanwuAndMeritShopState,
  YANWU_DAILY_MATCH_LIMIT,
  type PlayerYanwuAndMeritShopState,
} from "@/domain/services/cheonha-yanwu-and-merit-shop-policy";
import { soundEngine } from "../assets/sound-engine";

interface YanwuArenaAndMeritShopPanelProps {
  readonly player?: PlayerEntity | null;
}

/**
 * MOD-18: 《삼국지: 천하결전》 공식 연무대회(3전 2선승 · 금낭 · 예측 주화) · 공적(전공) 상점 · 전장 날씨/지형 보정 실서버 패널
 */
export function YanwuArenaAndMeritShopPanel({ player }: YanwuArenaAndMeritShopPanelProps) {
  const [subTab, setSubTab] = useState<"YANWU" | "MERIT" | "DAILY_FOOD" | "REST_FATIGUE" | "WEATHER">("YANWU");
  const [merit, setMerit] = useState<number>(() => player?.meritPoints ?? 0);
  const [yanwuState, setYanwuState] = useState<PlayerYanwuAndMeritShopState>(() =>
    hydrateYanwuAndMeritShopState(player?.yanwuAndMeritShop)
  );
  const [dailyFoodState, setDailyFoodState] = useState<DailyFoodShopServerState>(() =>
    hydrateDailyFoodShopState(player?.dailyFoodShop)
  );
  const [restFatigueState, setRestFatigueState] = useState<RestFatigueServerState>(() =>
    hydrateRestFatigueState(player?.pvpRestFatigue)
  );
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [dailyFoodMsg, setDailyFoodMsg] = useState<string | null>(null);
  const [restMsg, setRestMsg] = useState<string | null>(null);
  const [brocadeId, setBrocadeId] = useState<YanwuBrocadeId>("HERO_TACTIC_SLOT");
  const [predictionStake, setPredictionStake] = useState<number>(1000);
  const [predictionLog, setPredictionLog] = useState<string | null>(null);
  const [lastMatch, setLastMatch] = useState<YanwuBo3Result | null>(null);
  const [weather, setWeather] = useState<CheongyeolWeatherId>("RAIN");
  const [terrain, setTerrain] = useState<CheongyeolTerrainId>("MOUNTAIN");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (typeof player?.meritPoints === "number") setMerit(player.meritPoints);
    if (player?.yanwuAndMeritShop) {
      setYanwuState(hydrateYanwuAndMeritShopState(player.yanwuAndMeritShop));
    }
    if (player?.dailyFoodShop) {
      setDailyFoodState(hydrateDailyFoodShopState(player.dailyFoodShop));
    }
    if (player?.pvpRestFatigue) {
      setRestFatigueState(hydrateRestFatigueState(player.pvpRestFatigue));
    }
  }, [player?.meritPoints, player?.yanwuAndMeritShop, player?.dailyFoodShop, player?.pvpRestFatigue]);

  const rankPoints = yanwuState.rankPoints;
  const predictionCoins = yanwuState.predictionCoins;
  const boughtMap = yanwuState.weeklyBought;

  const weatherEval = evaluateWeatherAndTerrainModifiers({
    weather,
    terrain,
    attackerTroop: "CAVALRY",
  });

  const handleRunYanwu = () => {
    startTransition(async () => {
      const res = await runYanwuBo3MatchAction({ brocadeId });
      if (!res.ok) {
        setPredictionLog(res.error);
        return;
      }
      setLastMatch(res.data.matchResult);
      setYanwuState(res.data.state);
      setMerit(res.data.meritBalance);
      if (res.data.matchResult.wonMatch) soundEngine.playFanfare(false);
      else soundEngine.playClick();
    });
  };

  const handlePredict = (pickLabel: string, winOddsPct: number) => {
    startTransition(async () => {
      const res = await placeYanwuPredictionAction({
        pickLabel,
        winOddsPct,
        stake: predictionStake,
      });
      if (!res.ok) {
        setPredictionLog(res.error);
        return;
      }
      soundEngine.playClick();
      setYanwuState(res.data.state);
      setPredictionLog(res.data.note);
    });
  };

  const handleBuy = (itemId: string) => {
    startTransition(async () => {
      const res = await buyMeritShopItemAction({ itemId });
      if (!res.ok) {
        setShopMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setYanwuState(res.data.state);
      setMerit(res.data.meritBalance);
      setShopMsg(res.data.note);
    });
  };

  const handleExchangeDailyFood = (itemId: DailyFoodShopItemId) => {
    startTransition(async () => {
      const res = await exchangeDailyFoodShopAction({ itemId });
      if (!res.ok) {
        setDailyFoodMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setDailyFoodState(res.data.state);
      setDailyFoodMsg(res.data.note);
    });
  };

  const handleClaimChestSource = (source: ResourceChestSourceKey) => {
    startTransition(async () => {
      const res = await claimDailyResourceChestAction({ source });
      if (!res.ok) {
        setDailyFoodMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setDailyFoodState(res.data.state);
      setDailyFoodMsg(res.data.note);
    });
  };

  const handleOpenChest = (resourceType: ResourceChestResourceKey) => {
    startTransition(async () => {
      const res = await openResourceChoiceChestAction({ resourceType, quantity: 1 });
      if (!res.ok) {
        setDailyFoodMsg(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setDailyFoodState(res.data.state);
      setDailyFoodMsg(res.data.note);
    });
  };

  const handleCastQisheng = () => {
    startTransition(async () => {
      const res = await castQishengRevivalAction();
      if (!res.ok) {
        setRestMsg(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setRestFatigueState(res.data.state);
      setRestMsg(res.data.note);
    });
  };

  const handleToggleXuanwei = () => {
    startTransition(async () => {
      const res = await toggleXuanweiMitigationAction({ enabled: !restFatigueState.xuanweiActive });
      if (!res.ok) {
        setRestMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setRestFatigueState(res.data.state);
      setRestMsg(res.data.note);
    });
  };

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Trophy className="h-4 w-4" />
          천하결전 연무대회 · 공적/일일 군량상점 · 휴군 완화 · 날씨/지형
        </span>
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: "YANWU", label: "연무대회 Bo3", icon: Swords },
              { id: "MERIT", label: `공적 상점 (${merit.toLocaleString()})`, icon: ShoppingBag },
              { id: "DAILY_FOOD", label: `일일 군량상점·상자 (${dailyFoodState.resourceChests})`, icon: Package },
              { id: "REST_FATIGUE", label: `휴군·기사회생 (${restFatigueState.stacks}/${MAX_REST_FATIGUE_STACKS})`, icon: HeartPulse },
              { id: "WEATHER", label: "날씨·지형 보정", icon: CloudRain },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
                  subTab === t.id ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
                }`}
              >
                <Icon className="h-3 w-3" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "YANWU" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
            <div>
              <p className="font-bold text-[#FFF7E2]">
                현재 연무 점수 {rankPoints}점 · 오늘 출전 {yanwuState.dailyMatchesUsed}/{YANWU_DAILY_MATCH_LIMIT}회 · 3개 공존덱 Bo3
              </p>
              <p className="text-[10px] text-slate-300">
                #1032 공식: 3:0=10점 · 2:1=9점 · 1:2=1점 · 승리 시 전공 +450 · 황금 +120 (실서버 DB 영속)
              </p>
            </div>
            <button
              type="button"
              disabled={isPending || yanwuState.dailyMatchesUsed >= YANWU_DAILY_MATCH_LIMIT}
              onClick={handleRunYanwu}
              className="tactics-btn-gold rounded-[2px] px-3 py-1.5 text-[10.5px] font-black disabled:opacity-50"
            >
              {isPending ? "대전 정산 중..." : "연무대회 3전 2선승 출전"}
            </button>
          </div>

          {/* #1032 7라운드 금낭 선택 */}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {YANWU_BROCADE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBrocadeId(opt.id)}
                className={`rounded border p-2 text-left transition ${
                  brocadeId === opt.id
                    ? "border-amber-400/75 bg-amber-950/35 text-amber-100"
                    : "border-[#465567]/50 bg-[#151D27] text-slate-300 hover:border-slate-400"
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>{opt.name}</span>
                  <span className="font-mono text-[9.5px] text-emerald-300">+{opt.powerBonusPct}%</span>
                </div>
                <p className="mt-0.5 text-[9.5px] text-slate-400">{opt.summary}</p>
              </button>
            ))}
          </div>

          {lastMatch && (
            <div className="space-y-1.5 rounded border border-emerald-400/40 bg-emerald-950/20 p-2.5">
              <div className="flex items-center justify-between font-bold">
                <span className={lastMatch.wonMatch ? "text-emerald-300" : "text-rose-300"}>
                  {lastMatch.wonMatch ? "🏆 연무대회 승리!" : "패배"} ({lastMatch.playerWins} : {lastMatch.enemyWins}) · 공식 승점 +{lastMatch.matchScorePoints}점 · 등급 [{lastMatch.rankTier}]
                </span>
                <span className="font-mono text-[10px] text-amber-200">
                  전공 +{lastMatch.rewardMerit} · 황금 +{lastMatch.rewardGold}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                {lastMatch.rounds.map((r) => (
                  <div key={r.round} className="rounded border border-[#465567]/50 bg-[#151D27] p-1.5 text-[10px]">
                    <div className="font-bold text-[#FFF7E2]">
                      제{r.round}경기 — {r.winner === "PLAYER" ? "승" : "패"}
                    </div>
                    <p className="truncate text-sky-200">{r.playerDeck}</p>
                    <p className="truncate text-slate-400">vs {r.enemyDeck}</p>
                    <p className="text-[9.5px] text-amber-300">{r.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* #1032 전지역 토너먼트 예측 주화 (기본 6,000 · 적중 ×1.5 / 실패 ×0.7) */}
          <div className="rounded border border-sky-400/35 bg-sky-950/20 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-sky-200">
                  🎲 전지역 토너먼트 예측 (#1032 · 보유 주화 {predictionCoins.toLocaleString()}개)
                </span>
                <p className="text-[9.5px] text-slate-300">
                  적중 시 ×1.5(+50%) · 실패 시 ×0.7(-30% 환급) — 전서버 우승 시 +120점 · 황금 1,500 보상
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={predictionStake}
                  onChange={(e) => setPredictionStake(Number(e.target.value))}
                  className="rounded border border-[#465567] bg-[#161F2A] px-1.5 py-1 font-mono text-[10px] text-white"
                >
                  {[500, 1000, 2000, 3000].map((v) => (
                    <option key={v} value={v}>
                      베팅 {v.toLocaleString()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handlePredict("촉한 제갈·강유 4강전", 62)}
                  className="rounded border border-emerald-400/50 bg-emerald-950/40 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50"
                >
                  정배 예측 (62%)
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handlePredict("여포·초선 이변픽", 44)}
                  className="rounded border border-amber-400/50 bg-amber-950/40 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50"
                >
                  역배 예측 (44%)
                </button>
              </div>
            </div>
            {predictionLog && (
              <p className="mt-1.5 rounded bg-[#101722] px-2 py-1 text-[10px] text-amber-200">
                {predictionLog}
              </p>
            )}
          </div>
        </div>
      )}

      {subTab === "MERIT" && (
        <div className="space-y-2">
          {shopMsg && (
            <div className="rounded border border-amber-400/40 bg-amber-950/35 px-2.5 py-1 text-[10px] text-amber-200">
              {shopMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {OFFICIAL_MERIT_SHOP_ITEMS.map((item) => {
              const bought = boughtMap[item.id] ?? 0;
              return (
                <div key={item.id} className="flex flex-col justify-between rounded border border-[#465567]/60 bg-[#151D27] p-2">
                  <div>
                    <div className="font-bold text-[#FFF7E2]">{item.name}</div>
                    <p className="mt-0.5 text-[9.5px] text-slate-400">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending || bought >= item.weeklyLimit || merit < item.meritCost}
                    onClick={() => handleBuy(item.id)}
                    className="tactics-btn-gold mt-2 w-full rounded-[2px] py-1 text-[10px] font-black disabled:opacity-45"
                  >
                    전공 {item.meritCost} ({bought}/{item.weeklyLimit})
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === "DAILY_FOOD" && (
        <div className="space-y-2.5">
          {dailyFoodMsg && (
            <div className="rounded border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1 text-[10px] text-emerald-200">
              {dailyFoodMsg}
            </div>
          )}
          <div className="rounded border border-[#BDA06E]/45 bg-[#151D27] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-[#F0D395]">
                🎁 자원 선택상자 보유: {dailyFoodState.resourceChests}개 (1개당 선택 자원 +{RESOURCE_CHEST_AMOUNT_PER_BOX.toLocaleString()})
              </span>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "FOOD", label: "🌾 군량 개봉" },
                    { id: "WOOD", label: "🪵 목재 개봉" },
                    { id: "IRON", label: "⛏ 철광 개봉" },
                    { id: "STONE", label: "🪨 석재 개봉" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={isPending || dailyFoodState.resourceChests <= 0}
                    onClick={() => handleOpenChest(r.id)}
                    className="tactics-btn-gold rounded-[2px] px-2 py-1 text-[10px] font-black disabled:opacity-40"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {RESOURCE_CHEST_SOURCES.map((src) => {
                const claimed = dailyFoodState.dailyClaimedSources.includes(src.id);
                return (
                  <button
                    key={src.id}
                    type="button"
                    disabled={isPending || claimed}
                    onClick={() => handleClaimChestSource(src.id)}
                    className="rounded border border-[#465567]/60 bg-[#101722] p-1.5 text-left hover:border-amber-400/60 disabled:opacity-45"
                  >
                    <div className="font-bold text-[#FFF7E2]">{src.label}</div>
                    <div className="text-[9.5px] text-slate-400">
                      {claimed ? "오늘 수령 완료" : `상자 +${src.chestReward}개 수령`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {DAILY_FOOD_SHOP_CATALOG.map((item) => {
              const used = dailyFoodState.dailyExchanged[item.id] ?? 0;
              return (
                <div key={item.id} className="flex flex-col justify-between rounded border border-[#465567]/60 bg-[#151D27] p-2">
                  <div>
                    <div className="font-bold text-[#FFF7E2]">{item.name}</div>
                    <p className="mt-0.5 text-[9.5px] text-slate-400">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending || used >= item.dailyLimit}
                    onClick={() => handleExchangeDailyFood(item.id)}
                    className="tactics-btn-gold mt-2 w-full rounded-[2px] py-1 text-[10px] font-black disabled:opacity-45"
                  >
                    교환 실행 ({used}/{item.dailyLimit}회)
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === "REST_FATIGUE" && (
        <div className="space-y-2.5">
          {restMsg && (
            <div className="rounded border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1 text-[10px] text-emerald-200">
              {restMsg}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded border border-emerald-400/45 bg-[#151D27] p-2.5 space-y-2">
              <div className="font-black text-emerald-300">💚 청낭 · 기사회생 (중상 즉시 해제 + 30분 버프)</div>
              <p className="text-[10px] text-slate-300">
                현재 휴군 스택: <strong className="text-amber-300">{restFatigueState.stacks}/{MAX_REST_FATIGUE_STACKS}</strong> ·
                중상 상태: <strong className="text-rose-300">{restFatigueState.injuredUntil ? "중상 진행 중" : "정상"}</strong>
              </p>
              <p className="text-[9.5px] text-slate-400">
                발동 시 전 무장 중상을 즉시 제거하고 휴군 -3스택 경감 및 30분 동안 중상 시간 -50% 버프를 부여합니다.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={handleCastQisheng}
                className="tactics-btn-gold w-full rounded-[2px] py-1.5 text-[10.5px] font-black disabled:opacity-45"
              >
                기사회생 발동 (누적 {restFatigueState.qishengCastCount}회)
              </button>
            </div>
            <div className="rounded border border-sky-400/45 bg-[#151D27] p-2.5 space-y-2">
              <div className="font-black text-sky-300">🛡️ 진군 · 선위 (PvP 휴군 스택 경감)</div>
              <p className="text-[10px] text-slate-300">
                현재 상태: <strong className={restFatigueState.xuanweiActive ? "text-emerald-300" : "text-slate-400"}>
                  {restFatigueState.xuanweiActive ? "활성 (PvP 중상당 +1스택)" : "비활성 (기본 +3스택)"}
                </strong>
              </p>
              <p className="text-[9.5px] text-slate-400">
                활성화 시 패업 &apos;파죽지세/낙양 포위&apos; 이후 PvP 패배 중상 시 누적되는 휴군 스택을 3스택에서 1스택으로 경감합니다.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={handleToggleXuanwei}
                className="w-full rounded-[2px] border border-sky-400/60 bg-sky-950/50 py-1.5 text-[10.5px] font-black text-sky-100 hover:bg-sky-900/60 disabled:opacity-45"
              >
                {restFatigueState.xuanweiActive ? "선위 비활성화" : "진군 선위 활성화"}
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === "WEATHER" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-400/35 bg-sky-950/20 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value as CheongyeolWeatherId)}
                className="rounded border border-[#465567] bg-[#161F2A] px-2 py-1 text-[10.5px] text-white"
              >
                {OFFICIAL_WEATHER_CATALOG.map((w) => (
                  <option key={w.id} value={w.id}>
                    날씨: {w.name}
                  </option>
                ))}
              </select>
              <select
                value={terrain}
                onChange={(e) => setTerrain(e.target.value as CheongyeolTerrainId)}
                className="rounded border border-[#465567] bg-[#161F2A] px-2 py-1 text-[10.5px] text-white"
              >
                {OFFICIAL_TERRAIN_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    지형: {t.name}
                  </option>
                ))}
              </select>
            </div>
            <span className="font-mono text-[10.5px] font-bold text-emerald-300">{weatherEval.badgeLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {OFFICIAL_WEATHER_CATALOG.map((w) => (
              <div key={w.id} className="rounded border border-[#465567]/50 bg-[#151D27] p-2">
                <div className="font-bold text-sky-200">{w.name}</div>
                <p className="mt-0.5 text-[9.5px] text-slate-300">{w.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
