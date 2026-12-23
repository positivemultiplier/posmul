"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flame, Repeat, Sparkles, Swords } from "lucide-react";
import { simulateCombatV3, type CombatV3Result } from "@/domain/services/combat-v2-engine";
import {
  createBuilderStateFromPreset,
  runBatchCombatV3,
  toCombatV3SquadInput,
  type BatchSeriesSummary,
  type BuilderSquadState,
} from "@/presentation/components/battle-lab/battle-lab-types";
import { SquadBuilderPanel } from "@/presentation/components/battle-lab/SquadBuilderPanel";
import { BattleResultPanel } from "@/presentation/components/battle-lab/BattleResultPanel";

const FOOD_CHAIN_SHORTCUTS: ReadonlyArray<{
  readonly label: string;
  readonly hint: string;
  readonly build: () => { attacker: BuilderSquadState; defender: BuilderSquadState };
}> = [
  {
    label: "1) 여포 속공 vs 주유 화공",
    hint: "기병 초고속 연참 > 미드 화염폭풍",
    build: () => ({
      attacker: createBuilderStateFromPreset("FLEX1_LUBU_BLITZ", 0),
      defender: createBuilderStateFromPreset("MID_FIRE_STORM", 0),
    }),
  },
  {
    label: "2) 관우 거인사냥 vs 여포 천하무쌍(5연참)",
    hint: "거인 도살자 + 무쌍 저지!!",
    build: () => ({
      attacker: createBuilderStateFromPreset("FLEX2_GIANT_SLAYER", 0),
      defender: createBuilderStateFromPreset("FLEX1_LUBU_BLITZ", 5),
    }),
  },
  {
    label: "3) 주유 화염폭풍 vs 사마의 철벽",
    hint: "방패 밀집 소각 + 적벽화공",
    build: () => ({
      attacker: createBuilderStateFromPreset("MID_FIRE_STORM", 0),
      defender: createBuilderStateFromPreset("TOP_IRON_WALL", 0),
    }),
  },
  {
    label: "4) 사마의 철벽 vs 관우 일반전",
    hint: "1~3턴 철벽 + 4턴 압도(OVERPOWER)",
    build: () => ({
      attacker: createBuilderStateFromPreset("TOP_IRON_WALL", 0),
      defender: createBuilderStateFromPreset("FLEX2_GIANT_SLAYER", 0),
    }),
  },
];

export default function BattleLabPage() {
  const [attacker, setAttacker] = useState<BuilderSquadState>(() =>
    createBuilderStateFromPreset("FLEX2_GIANT_SLAYER", 0)
  );
  const [defender, setDefender] = useState<BuilderSquadState>(() =>
    createBuilderStateFromPreset("FLEX1_LUBU_BLITZ", 5)
  );
  const [seed, setSeed] = useState(20260401);
  const [isCitySiege, setIsCitySiege] = useState(false);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  const [singleResult, setSingleResult] = useState<CombatV3Result | null>(() =>
    simulateCombatV3({
      seed: 20260401,
      attacker: toCombatV3SquadInput(createBuilderStateFromPreset("FLEX2_GIANT_SLAYER", 0)),
      defender: toCombatV3SquadInput(createBuilderStateFromPreset("FLEX1_LUBU_BLITZ", 5)),
      isCitySiege: false,
      maxRounds: 8,
    })
  );
  const [batchSummary, setBatchSummary] = useState<BatchSeriesSummary | null>(() =>
    runBatchCombatV3({
      attacker: createBuilderStateFromPreset("FLEX2_GIANT_SLAYER", 0),
      defender: createBuilderStateFromPreset("FLEX1_LUBU_BLITZ", 5),
      baseSeed: 20260401,
      isCitySiege: false,
      trials: 20,
    }).summary
  );

  const runSingle = (nextAtk = attacker, nextDef = defender, nextSeed = seed, nextSiege = isCitySiege) => {
    const res = simulateCombatV3({
      seed: nextSeed,
      attacker: toCombatV3SquadInput(nextAtk),
      defender: toCombatV3SquadInput(nextDef),
      isCitySiege: nextSiege,
      maxRounds: 8,
    });
    setSingleResult(res);
  };

  const runBatch20 = (nextAtk = attacker, nextDef = defender, nextSeed = seed, nextSiege = isCitySiege) => {
    const { summary, sampleResult } = runBatchCombatV3({
      attacker: nextAtk,
      defender: nextDef,
      baseSeed: nextSeed,
      isCitySiege: nextSiege,
      trials: 20,
    });
    setBatchSummary(summary);
    setSingleResult(sampleResult);
  };

  const applyShortcut = (idx: number) => {
    const picked = FOOD_CHAIN_SHORTCUTS[idx];
    if (!picked) return;
    const { attacker: nextAtk, defender: nextDef } = picked.build();
    setAttacker(nextAtk);
    setDefender(nextDef);
    runBatch20(nextAtk, nextDef, seed, isCitySiege);
    requestAnimationFrame(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const swapSides = () => {
    setAttacker(defender);
    setDefender(attacker);
    runBatch20(defender, attacker, seed, isCitySiege);
  };

  return (
    <main className="h-screen overflow-y-auto overscroll-y-contain bg-gradient-to-b from-[#131822] via-[#0B0E14] to-black px-4 py-6 pb-16 text-slate-100">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* 상단 헤더 */}
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-amber-300">
              <Link href="/" className="inline-flex items-center gap-1 hover:underline">
                <ArrowLeft className="h-3.5 w-3.5" />
                게임 메인으로
              </Link>
              <Link href="/gacha-lab" className="inline-flex items-center gap-1 text-slate-300 hover:text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                등용 연출 랩 (/gacha-lab)
              </Link>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-stone-950">
                COMBAT V3 LAB · PREVIEW
              </span>
              <span className="text-[11px] text-amber-200/90">
                순수 도메인 시뮬레이터 · 36종 상태 · 6대 원소폭발 · 30인 로스터(90도략) · 18종 시너지 아이템
              </span>
            </div>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              <Swords className="h-7 w-7 text-amber-400" />
              v3 전투 생태계 실험실 (/battle-lab)
            </h1>
          </div>

          <button
            type="button"
            onClick={swapSides}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-stone-900/90 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-stone-800"
          >
            <Repeat className="h-4 w-4" />
            아군 ↔ 적군 진영 맞바꾸기
          </button>
        </header>

        {/* 4각 먹이사슬 1클릭 상성 매치업 바 */}
        <section className="rounded-2xl border border-amber-400/25 bg-black/45 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-amber-200">
            <Flame className="h-4 w-4 text-orange-400" />
            Phase 1 4각 먹이사슬 상성 원클릭 테스트 (클릭 즉시 20시드 자동 검증)
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FOOD_CHAIN_SHORTCUTS.map((item, idx) => (
              <button
                key={item.label}
                type="button"
                onClick={() => applyShortcut(idx)}
                className="rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-left transition hover:border-amber-400/70 hover:bg-slate-800/80"
              >
                <div className="text-xs font-black text-white">{item.label}</div>
                <div className="mt-0.5 text-[11px] text-amber-200/80">{item.hint}</div>
              </button>
            ))}
          </div>
        </section>

        {/* 좌(아군) / 우(적군) 3인 부대 빌더 */}
        <div className="grid gap-4 lg:grid-cols-2">
          <SquadBuilderPanel
            sideLabel="아군 (ATTACKER)"
            accentTone="blue"
            state={attacker}
            onChange={setAttacker}
          />
          <SquadBuilderPanel
            sideLabel="적군 (DEFENDER)"
            accentTone="red"
            state={defender}
            onChange={setDefender}
          />
        </div>

        {/* 전투 실행 & 결과 시각화 패널 */}
        <div ref={resultSectionRef} className="scroll-mt-4">
          <BattleResultPanel
            attackerName={attacker.name}
            defenderName={defender.name}
            attackerTroopType={attacker.troopType}
            defenderTroopType={defender.troopType}
            attackerMaxTroops={attacker.troops}
            defenderMaxTroops={defender.troops}
            seed={seed}
            isCitySiege={isCitySiege}
            singleResult={singleResult}
            batchSummary={batchSummary}
            onChangeSeed={setSeed}
            onToggleSiege={() => setIsCitySiege((v) => !v)}
            onRunSingle={() => runSingle()}
            onRunBatch20={() => runBatch20()}
          />
        </div>
      </div>
    </main>
  );
}
