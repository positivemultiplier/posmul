"use client";

import { useState } from "react";
import { Flame, Hammer, Lock, Sparkles } from "lucide-react";
import {
  appraiseHorse,
  breedHorses,
  continuousRefineGear,
  EXCLUSIVE_GEAR_SKILLS,
  GEAR_EFFECTS,
  getCarryoverWarehouseCapacity,
  getHorseMasterOdds,
  polishGearTraits,
  refineGearBaseStat,
  ROLE_GEAR_MOUNT_PRESETS,
  type ForgedGearItem,
} from "@/domain/services/cheongyeol-equipment-horses";
import { soundEngine } from "../assets/sound-engine";

const INITIAL_GEAR: ForgedGearItem[] = [
  {
    id: "eq-qinglong-1",
    name: "청룡언월도",
    slot: "WEAPON",
    rarity: "PEERLESS",
    baseStatLabel: "무력",
    baseStatValue: 22,
    specialSkill: EXCLUSIVE_GEAR_SKILLS[1]!, // 무성 (관우 전용)
    effect: GEAR_EFFECTS[0]!, // 연마
    isCarryover: false,
  },
  {
    id: "eq-goldarmor-1",
    name: "황금중갑",
    slot: "ARMOR",
    rarity: "LEGENDARY",
    baseStatLabel: "통솔",
    baseStatValue: 18,
    specialSkill: EXCLUSIVE_GEAR_SKILLS[0]!, // 반석
    effect: GEAR_EFFECTS[7]!, // 철벽
    isCarryover: false,
  },
];

/**
 * 《삼국지: 천하결전》 공식 대장간(제련·연마·전용 특기) + 말 시장(상마사 1~10급·번식) + 시즌 이월 창고
 */
export function EquipmentForgeAndHorsesPanel() {
  const [subTab, setSubTab] = useState<"FORGE" | "HORSES" | "PRESETS">("FORGE");
  const [gearList, setGearList] = useState<ForgedGearItem[]>(INITIAL_GEAR);
  const [selectedGearId, setSelectedGearId] = useState<string>(INITIAL_GEAR[0]!.id);
  const [ironSand, setIronSand] = useState<number>(12);
  const [polishStone, setPolishStone] = useState<number>(10);
  const [rollCount, setRollCount] = useState<number>(1);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [masterLevel, setMasterLevel] = useState<number>(8);
  const [horseTokens, setHorseTokens] = useState<number>(6);
  const [stable, setStable] = useState<ForgedGearItem[]>([]);

  const selectedGear = gearList.find((g) => g.id === selectedGearId) ?? gearList[0]!;
  const odds = getHorseMasterOdds(masterLevel);
  const carryoverCap = getCarryoverWarehouseCapacity(true);

  const handleRefine = () => {
    const res = refineGearBaseStat({
      item: selectedGear,
      ironSandCount: ironSand,
      seed: `ref-${rollCount}`,
    });
    setRollCount((c) => c + 1);
    if (!res.ok) {
      setStatusMsg(res.reason);
      return;
    }
    soundEngine.playClick();
    setIronSand(res.ironSandLeft);
    setGearList((prev) => prev.map((g) => (g.id === selectedGear.id ? res.updated : g)));
    setStatusMsg(`제련 완료: ${res.updated.name} ${res.updated.baseStatLabel} +${res.updated.baseStatValue}`);
  };

  const handleContinuousRefine = () => {
    const res = continuousRefineGear({
      item: selectedGear,
      ironSandCount: ironSand,
      maxRolls: 5,
      seed: `cref-${rollCount}`,
    });
    setRollCount((c) => c + 1);
    if (!res.ok) {
      setStatusMsg(res.reason);
      return;
    }
    soundEngine.playFanfare(false);
    setIronSand(res.ironSandLeft);
    setGearList((prev) => prev.map((g) => (g.id === selectedGear.id ? res.updated : g)));
    setStatusMsg(
      `연속 제련 ${res.rollsUsed}회 완료 (자동 유지 ${res.keptCount} · 자동 포기 ${res.discardedCount}) → ${res.updated.name} ${res.updated.baseStatLabel} +${res.updated.baseStatValue}`
    );
  };

  const handlePolish = () => {
    const res = polishGearTraits({
      item: selectedGear,
      polishStoneCount: polishStone,
      seed: `pol-${rollCount}`,
    });
    setRollCount((c) => c + 1);
    if (!res.ok) {
      setStatusMsg(res.reason);
      return;
    }
    soundEngine.playClick();
    setPolishStone(res.polishStoneLeft);
    setGearList((prev) => prev.map((g) => (g.id === selectedGear.id ? res.updated : g)));
    setStatusMsg(
      `연마 완료: 특기 [${res.updated.specialSkill?.name ?? "없음"}] · 이펙트 [${res.updated.effect?.name ?? "없음"}]`
    );
  };

  const handleAppraiseHorse = () => {
    const res = appraiseHorse({
      masterLevel,
      horseTokenCount: horseTokens,
      seed: `app-${rollCount}`,
    });
    setRollCount((c) => c + 1);
    if (!res.ok) {
      setStatusMsg(res.reason);
      return;
    }
    soundEngine.playClick();
    setHorseTokens(res.horseTokenLeft);
    setStable((prev) => [res.horse, ...prev].slice(0, 8));
    setStatusMsg(`상마 획득: [${res.horse.rarity}] ${res.horse.name} (선공 +${res.horse.baseStatValue})`);
  };

  const handleBreed = () => {
    const eligible = stable.filter((h) => h.rarity === "EPIC" || h.rarity === "LEGENDARY");
    if (eligible.length < 2) {
      setStatusMsg("영웅 또는 전설 등급 탈것 2마리가 필요합니다.");
      return;
    }
    const res = breedHorses({
      parentA: eligible[0]!,
      parentB: eligible[1]!,
      seed: `breed-${rollCount}`,
    });
    setRollCount((c) => c + 1);
    if (!res.ok) {
      setStatusMsg(res.reason);
      return;
    }
    soundEngine.playFanfare(false);
    const consumedIds = new Set([eligible[0]!.id, eligible[1]!.id]);
    setStable((prev) => [res.offspring, ...prev.filter((h) => !consumedIds.has(h.id))]);
    setStatusMsg(`번식 성공: [${res.offspring.rarity}] ${res.offspring.name} 탄생!`);
  };

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <div className="flex items-center gap-2">
          <Hammer className="h-4 w-4 text-[#F0D395]" />
          <span className="font-black text-[#FFF7E2]">천하결전 공식 대장간(제련·연마) & 말 시장(상마·번식)</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSubTab("FORGE")}
            className={`rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
              subTab === "FORGE" ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
            }`}
          >
            대장간 제련·연마
          </button>
          <button
            type="button"
            onClick={() => setSubTab("HORSES")}
            className={`rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
              subTab === "HORSES" ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
            }`}
          >
            말 시장 상마·번식
          </button>
          <button
            type="button"
            onClick={() => setSubTab("PRESETS")}
            className={`rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
              subTab === "PRESETS" ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
            }`}
          >
            🎯 추천 세팅 (#5281)
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-amber-400/40 bg-amber-950/35 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-200">
          {statusMsg}
        </div>
      )}

      {subTab === "FORGE" ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
            <span>장착 해금: 무장 Lv.15 · 최대 특기 1 + 이펙트 1 · 이월 창고 {carryoverCap}칸(천하유람)</span>
            <span className="font-mono text-amber-200">
              철영사 {ironSand} · 연마석 {polishStone}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {gearList.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGearId(g.id)}
                className={`rounded border p-2.5 text-left transition ${
                  g.id === selectedGear.id
                    ? "border-[#F0D395] bg-[#1E2735]"
                    : "border-[#465567]/60 bg-[#151D27] hover:border-[#BDA06E]/70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-[#FFF7E2]">{g.name}</span>
                  <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                    {g.rarity === "PEERLESS" ? "절세" : "전설"}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[10.5px] text-emerald-300">
                  기본 속성: {g.baseStatLabel} +{g.baseStatValue}
                </p>
                <p className="mt-0.5 text-[10px] text-sky-200">
                  특기: <strong>{g.specialSkill?.name ?? "없음"}</strong>
                  {g.specialSkill?.isExclusive && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-amber-300">
                      <Lock className="h-2.5 w-2.5" /> 전용
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[10px] text-purple-200">
                  이펙트: <strong>{g.effect?.name ?? "없음"}</strong> ({g.effect?.statBonusSummary ?? "-"})
                </p>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRefine}
              className="tactics-btn-gold inline-flex items-center gap-1 rounded-[2px] px-3 py-1.5 text-[10.5px] font-black"
            >
              <Flame className="h-3.5 w-3.5" /> 제련 (철영사 1)
            </button>
            <button
              type="button"
              onClick={handleContinuousRefine}
              className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/65 bg-emerald-950/65 px-3 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
            >
              ⚡ 연속 제련 (최대 5회 · 자동 유지/포기)
            </button>
            <button
              type="button"
              onClick={handlePolish}
              className="inline-flex items-center gap-1 rounded-[2px] border border-sky-400/50 bg-sky-950/50 px-3 py-1.5 text-[10.5px] font-bold text-sky-200 hover:bg-sky-900/60"
            >
              <Sparkles className="h-3.5 w-3.5" /> 연마 (연마석 1 · 특기/이펙트 교체)
            </button>
          </div>
        </div>
      ) : subTab === "PRESETS" ? (
        <div className="space-y-2">
          <p className="text-[10px] text-slate-300">
            공식 카페 #5281 역할군별 장비·탈것(군마) 종결 옵션 및 무손실 장비 공유 가이드
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {ROLE_GEAR_MOUNT_PRESETS.map((p) => (
              <div
                key={p.id}
                className="rounded border border-[#465567]/70 bg-[#151D27] p-2 text-[10px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black text-[#FFF7E2]">{p.roleLabel}</span>
                  <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                    {p.recommendedStats}
                  </span>
                </div>
                <p className="mt-0.5 text-[9.5px] text-sky-300">대표 무장: {p.exampleGenerals}</p>
                <p className="mt-1 text-slate-200">⚔️ 장비: <strong className="text-emerald-200">{p.gearTraits}</strong></p>
                <p className="text-slate-200">🐎 탈것: <strong className="text-amber-200">{p.mountTraits}</strong></p>
                <p className="mt-0.5 text-[9.5px] text-slate-400">💡 {p.shareNote}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-bold text-[#F0D395]">상마사 등급:</span>
              <select
                value={masterLevel}
                onChange={(e) => setMasterLevel(Number(e.target.value))}
                className="rounded border border-[#465567] bg-[#161F2A] px-2 py-0.5 text-[10.5px] text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}급 상마사
                  </option>
                ))}
              </select>
            </div>
            <span className="font-mono text-[10px] text-slate-300">
              희귀 {odds.rarePct}% · 영웅 {odds.epicPct}% · <strong className="text-amber-300">전설 {odds.legendaryPct}%</strong>
            </span>
          </div>
          <div className="rounded border border-slate-700/70 bg-[#0E151F] px-2.5 py-1 text-[10px] text-slate-300">
            공식 상마사 확률표 (#1189): 1급(희80/영20/전0) → 5급(희40/영45/전15) → 9급(희0/영76/전24) → <strong className="text-amber-200">10급(희0/영74/전26)</strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAppraiseHorse}
              className="tactics-btn-gold rounded-[2px] px-3 py-1.5 text-[10.5px] font-black"
            >
              상마 실행 (상마령 {horseTokens}개 보유)
            </button>
            <button
              type="button"
              onClick={handleBreed}
              className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/50 px-3 py-1.5 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-900/60"
            >
              말 번식 (영웅/전설 2마리 → 새 탈것)
            </button>
          </div>
          {stable.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {stable.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded border border-[#465567]/60 bg-[#151D27] px-2.5 py-1.5"
                >
                  <div>
                    <span className="font-bold text-[#FFF7E2]">{h.name}</span>
                    <span className="ml-1.5 text-[9.5px] text-amber-300">[{h.rarity}]</span>
                    <p className="text-[9.5px] text-slate-400">
                      선공 +{h.baseStatValue}
                      {h.specialSkill ? ` · 특기 ${h.specialSkill.name}` : ""}
                      {h.effect ? ` · ${h.effect.name}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
