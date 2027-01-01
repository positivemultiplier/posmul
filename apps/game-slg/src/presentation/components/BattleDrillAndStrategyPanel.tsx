"use client";

import { useEffect, useState, useTransition } from "react";
import { BookOpen, CheckCircle2, Shield, Swords } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  activateStrategyBoardCardAction,
  attemptBattleDrillStageAction,
  claimRomanceEventAction,
} from "@/app/actions/cheonha-mod19.actions";
import {
  OFFICIAL_BATTLE_DRILL_STAGES,
  OFFICIAL_ROMANCE_EVENTS,
  OFFICIAL_STRATEGY_BOARD_CARDS,
} from "@/domain/services/cheongyeol-battle-drill-and-strategy";
import {
  hydrateDrillStrategyRomanceState,
  type PlayerDrillStrategyRomanceState,
} from "@/domain/services/cheonha-drill-strategy-romance-policy";
import { soundEngine } from "../assets/sound-engine";

const TROOP_CHOICES: ReadonlyArray<{ readonly id: TroopType; readonly label: string }> = [
  { id: "CAVALRY", label: "기병" },
  { id: "SPEAR", label: "창병" },
  { id: "SHIELD", label: "방패병" },
  { id: "ARCHER", label: "궁병" },
];

const FORMATION_CHOICES = ["일자진", "기형진", "안형진", "방원진", "추행진", "어린진", "구행진", "언월진"];

interface BattleDrillAndStrategyPanelProps {
  readonly player?: PlayerEntity | null;
}

/**
 * MOD-19: 《삼국지: 천하결전》 공식 사창점병(병력 지휘 1~10장) · 군략대(전략 카드 6종) · 연의(역사 사건 4종) 실서버 DB 패널
 */
export function BattleDrillAndStrategyPanel({ player }: BattleDrillAndStrategyPanelProps) {
  const [subTab, setSubTab] = useState<"DRILL" | "STRATEGY" | "ROMANCE">("DRILL");
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [playerTroop, setPlayerTroop] = useState<TroopType>("CAVALRY");
  const [playerFormation, setPlayerFormation] = useState<string>("추행진");
  const [serverState, setServerState] = useState<PlayerDrillStrategyRomanceState>(() =>
    hydrateDrillStrategyRomanceState(player?.drillStrategyRomance)
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (player?.drillStrategyRomance) {
      setServerState(hydrateDrillStrategyRomanceState(player.drillStrategyRomance));
    }
  }, [player?.drillStrategyRomance]);

  const clearedChapters = serverState.clearedChapters;
  const activeStratId = serverState.activeStrategyCardId;
  const claimedRomanceIds = serverState.claimedRomanceIds;

  const stage =
    OFFICIAL_BATTLE_DRILL_STAGES.find((s) => s.chapter === selectedChapter) ??
    OFFICIAL_BATTLE_DRILL_STAGES[0]!;

  const handleAttempt = () => {
    startTransition(async () => {
      const res = await attemptBattleDrillStageAction({
        chapter: stage.chapter,
        playerTroop,
        playerFormation,
      });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      setServerState(res.data.state);
      setStatusMsg(res.data.note);
      if (res.data.cleared) soundEngine.playFanfare(false);
      else soundEngine.playClick();
    });
  };

  const handleActivateStrategy = (cardId: string) => {
    startTransition(async () => {
      const res = await activateStrategyBoardCardAction({ cardId });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setServerState(res.data.state);
      setStatusMsg(res.data.note);
    });
  };

  const handleClaimRomance = (eventId: string) => {
    startTransition(async () => {
      const res = await claimRomanceEventAction({ eventId });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setServerState(res.data.state);
      setStatusMsg(res.data.note);
    });
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-3 rounded-[3px] border border-[#BDA06E]/45 bg-[#121923] p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#465567]/50 pb-2">
        <span className="flex items-center gap-1.5 font-black text-[#F0D395]">
          <Swords className="h-4 w-4" />
          천하결전 공식 사창점병(1~10장) · 군략대(전략 카드) · 연의 사건
        </span>
        <div className="flex gap-1">
          {(
            [
              { id: "DRILL", label: `사창점병 (${clearedChapters.length}/10)` },
              { id: "STRATEGY", label: "군략대 6종" },
              { id: "ROMANCE", label: `연의 사건 (${claimedRomanceIds.length}/4)` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-[2px] px-2.5 py-1 text-[10px] font-bold ${
                subTab === t.id ? "tactics-btn-gold" : "border border-[#465567] text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-amber-400/40 bg-amber-950/35 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-200">
          {statusMsg}
        </div>
      )}

      {subTab === "DRILL" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1">
            {OFFICIAL_BATTLE_DRILL_STAGES.map((st) => {
              const cleared = clearedChapters.includes(st.chapter);
              const active = st.chapter === stage.chapter;
              return (
                <button
                  key={st.chapter}
                  type="button"
                  onClick={() => setSelectedChapter(st.chapter)}
                  className={`inline-flex items-center gap-0.5 rounded border px-2 py-1 text-[10px] font-bold ${
                    active
                      ? "border-[#F0D395] bg-[#242E3D] text-[#FFF7E2]"
                      : cleared
                        ? "border-emerald-400/50 bg-emerald-950/40 text-emerald-200"
                        : "border-[#465567]/60 bg-[#151D27] text-slate-300"
                  }`}
                >
                  {cleared && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
                  {st.chapter}장
                </button>
              );
            })}
          </div>

          <div className="rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-[#FFF7E2]">
                {stage.title} — 적장 {stage.enemyCommander} ({stage.enemyTroop} · {stage.enemyFormation})
              </span>
              <span className="font-mono text-[10px] text-amber-300">
                보상: 황금 +{stage.rewardGold} · 동전 +{stage.rewardCopper.toLocaleString()} · {stage.rewardBookLabel}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={playerTroop}
                onChange={(e) => setPlayerTroop(e.target.value as TroopType)}
                className="rounded border border-[#465567] bg-[#1A2330] px-2 py-1 text-[10.5px] text-white"
              >
                {TROOP_CHOICES.map((c) => (
                  <option key={c.id} value={c.id}>
                    아군 병종: {c.label}
                  </option>
                ))}
              </select>
              <select
                value={playerFormation}
                onChange={(e) => setPlayerFormation(e.target.value)}
                className="rounded border border-[#465567] bg-[#1A2330] px-2 py-1 text-[10.5px] text-white"
              >
                {FORMATION_CHOICES.map((f) => (
                  <option key={f} value={f}>
                    아군 진형: {f}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isPending}
                onClick={handleAttempt}
                className="tactics-btn-gold rounded-[2px] px-3 py-1 text-[10.5px] font-black disabled:opacity-50"
              >
                {isPending ? "전술 판정 중..." : "전술 돌파 도전"}
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === "STRATEGY" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_STRATEGY_BOARD_CARDS.map((card) => {
            const on = activeStratId === card.id;
            const cdUntil = serverState.strategyCooldownUntilById[card.id] ?? 0;
            const onCooldown = cdUntil > nowMs;
            const remHours = onCooldown ? Math.ceil((cdUntil - nowMs) / (60 * 60 * 1000)) : 0;
            return (
              <button
                key={card.id}
                type="button"
                disabled={isPending || onCooldown}
                onClick={() => handleActivateStrategy(card.id)}
                className={`rounded border p-2.5 text-left transition disabled:opacity-60 ${
                  on
                    ? "border-[#F0D395] bg-[#222B38] text-[#FFF7E2]"
                    : "border-[#465567]/60 bg-[#151D27] text-slate-300 hover:border-amber-400/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-bold">
                    <Shield className="h-3.5 w-3.5 text-amber-300" /> {card.name}
                  </span>
                  <span className="font-mono text-[9.5px] text-amber-200">
                    {onCooldown ? `쿨 ${remHours}h 남음` : `쿨 ${card.cooldownHours}h`}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-snug">{card.effectText}</p>
              </button>
            );
          })}
        </div>
      )}

      {subTab === "ROMANCE" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OFFICIAL_ROMANCE_EVENTS.map((ev) => {
            const claimed = claimedRomanceIds.includes(ev.id);
            return (
              <div key={ev.id} className="flex flex-col justify-between rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 font-black text-[#FFF7E2]">
                      <BookOpen className="h-3.5 w-3.5 text-[#F0D395]" /> [{ev.eraLabel}] {ev.title}
                    </span>
                    <span className="font-mono text-[10px] text-amber-300">+{ev.rewardGold} 황금</span>
                  </div>
                  <p className="mt-1 text-[10px] text-emerald-300">{ev.buffSummary}</p>
                </div>
                <button
                  type="button"
                  disabled={isPending || claimed}
                  onClick={() => handleClaimRomance(ev.id)}
                  className={`mt-2 w-full rounded-[2px] py-1 text-[10px] font-black ${
                    claimed
                      ? "border border-emerald-400/40 bg-emerald-950/35 text-emerald-300"
                      : "tactics-btn-gold"
                  } disabled:opacity-60`}
                >
                  {claimed ? "보상 수령 완료 ✓" : `황금 +${ev.rewardGold} 수령`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
