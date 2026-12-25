"use client";

import { useState } from "react";
import { CloudRain, ShoppingBag, Swords, Trophy } from "lucide-react";
import {
  evaluateWeatherAndTerrainModifiers,
  OFFICIAL_MERIT_SHOP_ITEMS,
  OFFICIAL_TERRAIN_CATALOG,
  OFFICIAL_WEATHER_CATALOG,
  purchaseMeritShopItem,
  simulateYanwuBo3Match,
  type CheongyeolTerrainId,
  type CheongyeolWeatherId,
  type YanwuBo3Result,
} from "@/domain/services/cheongyeol-arena-merit-weather";
import { soundEngine } from "../assets/sound-engine";

/**
 * 《삼국지: 천하결전》 공식 연무대회(3전 2선승) · 공적(전공) 상점 · 전장 날씨/지형 보정 패널
 */
export function YanwuArenaAndMeritShopPanel() {
  const [subTab, setSubTab] = useState<"YANWU" | "MERIT" | "WEATHER">("YANWU");
  const [merit, setMerit] = useState<number>(2400);
  const [boughtMap, setBoughtMap] = useState<Record<string, number>>({});
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [rankPoints, setRankPoints] = useState<number>(1260);
  const [lastMatch, setLastMatch] = useState<YanwuBo3Result | null>(null);
  const [weather, setWeather] = useState<CheongyeolWeatherId>("RAIN");
  const [terrain, setTerrain] = useState<CheongyeolTerrainId>("MOUNTAIN");

  const weatherEval = evaluateWeatherAndTerrainModifiers({
    weather,
    terrain,
    attackerTroop: "CAVALRY",
  });

  const handleRunYanwu = () => {
    const res = simulateYanwuBo3Match({
      playerDecks: [
        { name: "1군 도원결의 (창병)", power: 18500, troop: "SPEAR" },
        { name: "2군 조곽순 (방패)", power: 17900, troop: "SHIELD" },
        { name: "3군 오나라 화공 (궁병)", power: 17200, troop: "ARCHER" },
      ],
      enemyDecks: [
        { name: "적 1군 여포·초선 (기병)", power: 18400, troop: "CAVALRY" },
        { name: "적 2군 주유 화공 (궁병)", power: 17600, troop: "ARCHER" },
        { name: "적 3군 촉한 지략 (창병)", power: 17500, troop: "SPEAR" },
      ],
      currentRankPoints: rankPoints,
    });
    setLastMatch(res);
    setMerit((m) => m + res.rewardMerit);
    setRankPoints((p) => p + (res.wonMatch ? 40 : 10));
    if (res.wonMatch) soundEngine.playFanfare(false);
    else soundEngine.playClick();
  };

  const handleBuy = (itemId: string) => {
    const res = purchaseMeritShopItem({
      itemId,
      currentMerit: merit,
      purchasedSoFar: boughtMap[itemId] ?? 0,
    });
    if (!res.ok) {
      setShopMsg(res.reason);
      return;
    }
    soundEngine.playClick();
    setMerit(res.meritLeft);
    setBoughtMap((prev) => ({ ...prev, [itemId]: res.nextPurchased }));
    setShopMsg(`교환 완료: ${res.item.name} (잔여 전공 ${res.meritLeft.toLocaleString()})`);
  };

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Trophy className="h-4 w-4" />
          천하결전 공식 연무대회(3전 2선승) · 공적 상점 · 날씨/지형 보정
        </span>
        <div className="flex gap-1">
          {(
            [
              { id: "YANWU", label: "연무대회 Bo3", icon: Swords },
              { id: "MERIT", label: `공적 상점 (${merit.toLocaleString()})`, icon: ShoppingBag },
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
                현재 연무 점수 {rankPoints}점 · 3개 공존덱 3전 2선승 매칭 (상성 ±15%)
              </p>
              <p className="text-[10px] text-slate-300">
                승리 시 전공 +450 · 황금 +120 지급 (공적 상점에서 병법·철영사·상마령 교환)
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunYanwu}
              className="tactics-btn-gold rounded-[2px] px-3 py-1.5 text-[10.5px] font-black"
            >
              연무대회 3전 2선승 출전
            </button>
          </div>
          {lastMatch && (
            <div className="space-y-1.5 rounded border border-emerald-400/40 bg-emerald-950/20 p-2.5">
              <div className="flex items-center justify-between font-bold">
                <span className={lastMatch.wonMatch ? "text-emerald-300" : "text-rose-300"}>
                  {lastMatch.wonMatch ? "🏆 연무대회 승리!" : "패배"} ({lastMatch.playerWins} : {lastMatch.enemyWins}) · 등급 [{lastMatch.rankTier}]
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
                    onClick={() => handleBuy(item.id)}
                    className="tactics-btn-gold mt-2 w-full rounded-[2px] py-1 text-[10px] font-black"
                  >
                    전공 {item.meritCost} ({bought}/{item.weeklyLimit})
                  </button>
                </div>
              );
            })}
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
