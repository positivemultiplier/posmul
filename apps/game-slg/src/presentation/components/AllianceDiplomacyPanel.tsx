"use client";

import { Handshake } from "lucide-react";
import type { AllianceEntity, DiplomacyStance } from "@/domain/entities/game-models";
import { DIPLOMACY_LABELS } from "@/domain/services/slg-mega-systems";
import { soundEngine } from "../assets/sound-engine";

interface AllianceDiplomacyPanelProps {
  readonly myAlliance: AllianceEntity;
  readonly otherAlliances: ReadonlyArray<AllianceEntity>;
  readonly isLeader: boolean;
  readonly isPending: boolean;
  readonly onSetDiplomacy: (targetAllianceId: string, stance: DiplomacyStance) => void;
}

const STANCES: ReadonlyArray<DiplomacyStance> = ["ALLY", "NAP", "WAR", "NEUTRAL"];

/** 연맹 외교(우호 동맹 · 불가침 · 선전포고 공격 +6%) 관리 패널 */
export function AllianceDiplomacyPanel({
  myAlliance,
  otherAlliances,
  isLeader,
  isPending,
  onSetDiplomacy,
}: AllianceDiplomacyPanelProps) {
  if (otherAlliances.length === 0) return null;

  return (
    <div className="space-y-2 rounded-xl border border-bronze-500/35 bg-ink-950/90 p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold text-imperial-gold">
          <Handshake className="h-3.5 w-3.5" />
          연맹 외교 (선전포고 연맹 공격 시 전투력 +6%)
        </span>
        {!isLeader && <span className="text-[10px] text-bronze-300">맹주만 외교 변경 가능</span>}
      </div>

      <div className="space-y-1.5">
        {otherAlliances.map((target) => {
          const curStance: DiplomacyStance = myAlliance.diplomacy?.[target.id] ?? "NEUTRAL";
          const meta = DIPLOMACY_LABELS[curStance];
          return (
            <div
              key={target.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bronze-500/25 bg-ink-900 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded text-[10px] font-black text-white"
                  style={{ backgroundColor: target.bannerColor }}
                >
                  {target.tag}
                </span>
                <span className="text-xs font-bold text-white">{target.name}</span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                  {meta.label}
                </span>
              </div>

              {isLeader && (
                <div className="flex items-center gap-1">
                  {STANCES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isPending || curStance === st}
                      onClick={() => {
                        soundEngine.playClick();
                        onSetDiplomacy(target.id, st);
                      }}
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-35 ${
                        curStance === st
                          ? "border-imperial-gold bg-imperial-gold/20 text-imperial-gold"
                          : "border-bronze-500/35 bg-ink-950 text-bronze-300 hover:border-imperial-gold"
                      }`}
                    >
                      {DIPLOMACY_LABELS[st].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
