"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Shield, Sparkles } from "lucide-react";
import type { PlayerEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  equipSquadTroopMasteryAction,
  promoteSquadAdvancedTroopAction,
} from "@/app/actions/cheonha-mod20.actions";
import {
  ADVANCED_TROOP_UNLOCK,
  OFFICIAL_ADVANCED_TROOPS,
} from "@/domain/services/cheongyeol-advanced-troops";
import {
  getAllowedMasteriesForAdvancedTroop,
  hydrateAdvancedTroopsBySquad,
  type SquadAdvancedTroopRecord,
} from "@/domain/services/cheonha-advanced-troops-policy";
import { soundEngine } from "../assets/sound-engine";

interface SquadAdvancedTroopServerPanelProps {
  readonly player: PlayerEntity;
  readonly squadId: string;
  readonly troopType: TroopType;
  readonly slotGenerals: ReadonlyArray<PlayerGeneralEntity | null>;
  readonly disabled?: boolean;
}

/**
 * MOD-20: 《삼국지: 천하결전》 S2 8대 고급 병종 진급(Lv.35·동전5만) & 병종 정통(Lv.40·동전3만) 실서버 DB 영속 패널
 */
export function SquadAdvancedTroopServerPanel({
  player,
  squadId,
  troopType,
  slotGenerals,
  disabled = false,
}: SquadAdvancedTroopServerPanelProps) {
  const persistedRecord = useMemo(() => {
    const map = hydrateAdvancedTroopsBySquad(player.advancedTroopsBySquad);
    return map[squadId] ?? null;
  }, [player.advancedTroopsBySquad, squadId]);

  const [record, setRecord] = useState<SquadAdvancedTroopRecord | null>(persistedRecord);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setRecord(persistedRecord);
    setStatusMsg(null);
  }, [persistedRecord, squadId]);

  const choices = useMemo(
    () => OFFICIAL_ADVANCED_TROOPS.filter((t) => t.baseTroop === troopType),
    [troopType]
  );

  const maxGeneralLevel = useMemo(
    () => slotGenerals.reduce((m, g) => Math.max(m, g?.level ?? 0), 0),
    [slotGenerals]
  );

  const promotedSpec = useMemo(
    () => (record ? choices.find((c) => c.id === record.advancedTroopId) ?? null : null),
    [choices, record]
  );

  const allowedMasteries = useMemo(
    () => (promotedSpec ? getAllowedMasteriesForAdvancedTroop(promotedSpec.id) : []),
    [promotedSpec]
  );

  if (choices.length === 0) return null;

  const busy = disabled || isPending;

  const handlePromote = (advancedTroopId: string) => {
    startTransition(async () => {
      const res = await promoteSquadAdvancedTroopAction({ squadId, advancedTroopId });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setRecord(res.data.record);
      setStatusMsg(res.data.note);
    });
  };

  const handleEquipMastery = (masteryName: string) => {
    startTransition(async () => {
      const res = await equipSquadTroopMasteryAction({ squadId, masteryName });
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }
      soundEngine.playClick();
      setRecord(res.data.record);
      setStatusMsg(res.data.note);
    });
  };

  return (
    <div className="space-y-1.5 rounded-[3px] border border-[#BDA06E]/35 bg-[#121822] p-2 text-[10px]">
      <div className="flex items-center justify-between gap-1">
        <span className="flex items-center gap-1 font-bold text-[#F0D395]">
          <Shield className="h-3 w-3 text-amber-300" />
          고급 병종 진급 (Lv.{ADVANCED_TROOP_UNLOCK.promotionMinLevel}+ · 최고 Lv.{maxGeneralLevel})
        </span>
        {promotedSpec && (
          <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-200">
            진급: {promotedSpec.name}
          </span>
        )}
      </div>

      {statusMsg && (
        <p className="rounded border border-amber-400/40 bg-amber-950/35 px-2 py-1 text-[9.5px] font-semibold text-amber-200">
          {statusMsg}
        </p>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {choices.map((adv) => {
          const isPromotedHere = record?.advancedTroopId === adv.id;
          return (
            <button
              key={adv.id}
              type="button"
              disabled={busy || isPromotedHere}
              onClick={() => handlePromote(adv.id)}
              className={`rounded border p-1.5 text-left transition disabled:opacity-65 ${
                isPromotedHere
                  ? "border-emerald-400/70 bg-emerald-950/35 text-emerald-100"
                  : "border-[#465567]/60 bg-[#171E2A] text-slate-200 hover:border-amber-400/60"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-black text-[#FFF7E2]">{adv.name}</span>
                <span className="text-[9px] font-bold text-amber-300">
                  {isPromotedHere ? "적용 중 ✓" : adv.passiveTrait}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[9px] text-slate-300">
                전용 정통: {adv.exclusiveMastery}
              </p>
            </button>
          );
        })}
      </div>

      {promotedSpec && allowedMasteries.length > 0 && (
        <div className="space-y-1 border-t border-[#465567]/40 pt-1.5">
          <div className="flex items-center justify-between text-[9.5px] text-sky-200">
            <span className="flex items-center gap-1 font-bold">
              <Sparkles className="h-3 w-3" /> 병종 정통 (Lv.{ADVANCED_TROOP_UNLOCK.masteryMinLevel}+ · 동전 3만)
            </span>
            <span className="font-mono text-amber-200">
              장착: {record?.masteryName ?? "없음"}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {allowedMasteries.map((mName, idx) => {
              const equipped = record?.masteryName === mName;
              return (
                <button
                  key={mName}
                  type="button"
                  disabled={busy || equipped}
                  onClick={() => handleEquipMastery(mName)}
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold transition disabled:opacity-65 ${
                    equipped
                      ? "border-amber-300 bg-amber-500/25 text-amber-100"
                      : idx === 0
                        ? "border-emerald-400/50 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50"
                        : "border-[#465567] bg-[#161E29] text-slate-300 hover:border-sky-400/50"
                  }`}
                >
                  {idx === 0 ? `★${mName}` : mName}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
