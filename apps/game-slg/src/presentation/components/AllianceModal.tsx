"use client";

import { useState } from "react";
import { Flag, LogOut, PlusCircle, Shield, Trophy, Users, X } from "lucide-react";
import type { AllianceEntity, AllianceTechKey, DiplomacyStance, PlayerEntity } from "@/domain/entities/game-models";
import { AiWarlordDiplomacyPanel } from "./AiWarlordDiplomacyPanel";
import { AllianceDiplomacyPanel } from "./AllianceDiplomacyPanel";
import { AllianceTechPanel } from "./AllianceTechPanel";

interface AllianceModalProps {
  readonly player: PlayerEntity;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly isPending: boolean;
  readonly onCreate: (params: { name: string; tag: string; bannerColor: string }) => void;
  readonly onJoin: (allianceId: string) => void;
  readonly onLeave: () => void;
  readonly onDonateTech?: (params: {
    techKey: AllianceTechKey;
    resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    amount: number;
  }) => void;
  readonly onUpdateNotice?: (notice: string) => void;
  readonly onSetDiplomacy?: (targetAllianceId: string, stance: DiplomacyStance) => void;
  readonly onClose: () => void;
}

const BANNER_COLORS = ["#2E8B75", "#D97706", "#3B82F6", "#DC2626", "#7C3AED", "#EC4899"];

export function AllianceModal({
  player,
  alliances,
  isPending,
  onCreate,
  onJoin,
  onLeave,
  onDonateTech,
  onUpdateNotice,
  onSetDiplomacy,
  onClose,
}: AllianceModalProps) {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [color, setColor] = useState(BANNER_COLORS[0] ?? "#2E8B75");

  const myAlliance = player.allianceId
    ? alliances.find((a) => a.id === player.allianceId) ?? null
    : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        <div className="flex items-center justify-between border-b border-bronze-500/30 px-4 py-3">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-imperial-gold" />
            <div>
              <h2 className="text-base font-bold text-imperial-gold">천하 연맹 · 합동 공성</h2>
              <p className="text-[11px] text-bronze-300">
                연맹원의 영토를 징검다리(연지)로 공유하고, 성채 수성 시 [연맹명 + 공성 MVP]로 기부 확정!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-bronze-300 hover:bg-ink-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {myAlliance ? (
            <>
            <div className="rounded-xl border border-imperial-gold/45 bg-imperial-gold/10 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-black text-white shadow"
                    style={{ backgroundColor: myAlliance.bannerColor }}
                  >
                    {myAlliance.tag}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-white">{myAlliance.name}</h3>
                    <p className="text-xs text-bronze-300">
                      연맹원 {myAlliance.memberCount}명 · 누적 기부 실적{" "}
                      <strong className="text-emerald-300">
                        {myAlliance.totalDonatedKrw.toLocaleString()}원
                      </strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onLeave}
                  className="flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-950/50 px-2.5 py-1.5 text-xs font-bold text-red-300 hover:bg-red-900/60"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  연맹 탈퇴
                </button>
              </div>
            </div>
            {onDonateTech && onUpdateNotice && (
              <AllianceTechPanel
                alliance={myAlliance}
                isLeader={myAlliance.leaderPlayerId === player.id}
                isPending={isPending}
                onDonateTech={onDonateTech}
                onUpdateNotice={onUpdateNotice}
              />
            )}
            {onSetDiplomacy && (
              <AllianceDiplomacyPanel
                myAlliance={myAlliance}
                otherAlliances={alliances.filter((a) => a.id !== myAlliance.id)}
                isLeader={myAlliance.leaderPlayerId === player.id}
                isPending={isPending}
                onSetDiplomacy={onSetDiplomacy}
              />
            )}
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim().length >= 2 && tag.trim().length >= 1) {
                  onCreate({ name: name.trim(), tag: tag.trim(), bannerColor: color });
                }
              }}
              className="space-y-3 rounded-xl border border-bronze-500/35 bg-ink-950 p-3.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-imperial-gold">
                <PlusCircle className="h-4 w-4" />
                새 연맹 창설
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={16}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="연맹명 (예: 도원결의)"
                  className="rounded-lg border border-bronze-500/35 bg-ink-900 px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={4}
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="약칭 (예: 촉한)"
                  className="rounded-lg border border-bronze-500/35 bg-ink-900 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-bronze-300">깃발 색상:</span>
                  {BANNER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-5 w-5 rounded-full border-2 ${
                        color === c ? "border-white scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-imperial-gold px-4 py-1.5 text-xs font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  연맹 창설
                </button>
              </div>
            </form>
          )}

          {/* 4계층 살아있는 AI 생태계 · 중립 군벌 외교 서신 */}
          <AiWarlordDiplomacyPanel />

          {/* 시즌 전체 연맹 목록 */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-bronze-300">
              <Shield className="h-3.5 w-3.5 text-imperial-gold" />
              시즌 활성 연맹 ({alliances.length})
            </div>
            {alliances.length === 0 ? (
              <p className="rounded-xl border border-bronze-500/20 bg-ink-950 p-4 text-center text-xs text-stone-400">
                아직 창설된 연맹이 없습니다. 첫 번째 연맹의 맹주가 되어 중원을 제패해 보세요!
              </p>
            ) : (
              alliances.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-bronze-500/25 bg-ink-950/90 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[11px] font-black text-white"
                      style={{ backgroundColor: a.bannerColor }}
                    >
                      {a.tag}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{a.name}</p>
                      <p className="flex items-center gap-2 text-[11px] text-bronze-300">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" /> {a.memberCount}명
                        </span>
                        <span className="flex items-center gap-1 text-emerald-300">
                          <Trophy className="h-3 w-3" /> 누적 기부 {a.totalDonatedKrw.toLocaleString()}원
                        </span>
                      </p>
                    </div>
                  </div>
                  {!myAlliance && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onJoin(a.id)}
                      className="rounded-lg border border-imperial-gold/50 bg-imperial-gold/15 px-3 py-1.5 text-xs font-bold text-imperial-gold hover:bg-imperial-gold/30 disabled:opacity-50"
                    >
                      가입
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
