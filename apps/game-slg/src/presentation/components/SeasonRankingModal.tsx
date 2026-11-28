"use client";

import { useMemo, useState } from "react";
import { Castle, Crown, Flag, MapPin, Medal, Skull, Trophy, Users, X } from "lucide-react";
import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  SeasonConfig,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import { soundEngine } from "../assets/sound-engine";

interface SeasonRankingModalProps {
  readonly season: SeasonConfig;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly bosses: ReadonlyArray<WorldBossEntity>;
  readonly myPlayerId: string | null;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

type RankingTab = "LORDS" | "ALLIANCES" | "WORLD";

function RankBadge({ rank }: { readonly rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#F6DF9F] bg-gradient-to-b from-[#E9C46A] to-[#9E772E] font-mono text-[11px] font-black text-[#1E170B] shadow">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-gradient-to-b from-slate-200 to-slate-500 font-mono text-[11px] font-black text-[#141A22] shadow">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-amber-300/70 bg-gradient-to-b from-[#D4966A] to-[#7D4A28] font-mono text-[11px] font-black text-[#1C120B] shadow">
        3
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#435263] bg-[#1A222C] font-mono text-[11px] font-bold text-[#9EB0C4]">
      {rank}
    </span>
  );
}

/** 중원 패권 명예의 전당 모달 (군주 패권 · 연맹 순위 · 보스/성채 현황) */
export function SeasonRankingModal({
  season,
  players,
  alliances,
  tiles,
  cities,
  bosses,
  myPlayerId,
  onFocusCoord,
  onClose,
}: SeasonRankingModalProps) {
  const [tab, setTab] = useState<RankingTab>("LORDS");

  const allianceById = useMemo(
    () => new Map(alliances.map((a) => [a.id, a])),
    [alliances]
  );
  const playerById = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const myAllianceId = myPlayerId ? playerById.get(myPlayerId)?.allianceId ?? null : null;

  const lordRows = useMemo(() => {
    const tileCounts = new Map<string, number>();
    for (const t of tiles) {
      if (t.ownerPlayerId) {
        tileCounts.set(t.ownerPlayerId, (tileCounts.get(t.ownerPlayerId) ?? 0) + 1);
      }
    }
    const cityCounts = new Map<string, number>();
    for (const c of cities) {
      if (c.ownerPlayerId) {
        cityCounts.set(c.ownerPlayerId, (cityCounts.get(c.ownerPlayerId) ?? 0) + 1);
      }
    }

    return players
      .map((p) => {
        const ownedTiles = tileCounts.get(p.id) ?? 0;
        const ownedCities = cityCounts.get(p.id) ?? 0;
        const hallLevel = p.buildings.hall ?? 1;
        const powerScore = ownedCities * 120 + ownedTiles * 10 + hallLevel * 15;
        return {
          player: p,
          ownedTiles,
          ownedCities,
          hallLevel,
          powerScore,
          alliance: p.allianceId ? allianceById.get(p.allianceId) ?? null : null,
        };
      })
      .sort((a, b) => b.powerScore - a.powerScore || b.ownedTiles - a.ownedTiles);
  }, [players, tiles, cities, allianceById]);

  const allianceRows = useMemo(() => {
    const tileCounts = new Map<string, number>();
    for (const t of tiles) {
      if (t.ownerAllianceId) {
        tileCounts.set(t.ownerAllianceId, (tileCounts.get(t.ownerAllianceId) ?? 0) + 1);
      }
    }
    const cityCounts = new Map<string, number>();
    for (const c of cities) {
      if (c.ownerAllianceId) {
        cityCounts.set(c.ownerAllianceId, (cityCounts.get(c.ownerAllianceId) ?? 0) + 1);
      }
    }

    return alliances
      .map((a) => {
        const ownedTiles = tileCounts.get(a.id) ?? 0;
        const ownedCities = cityCounts.get(a.id) ?? 0;
        const leader = a.leaderPlayerId ? playerById.get(a.leaderPlayerId) ?? null : null;
        return {
          alliance: a,
          ownedTiles,
          ownedCities,
          leader,
          rankScore: ownedCities * 200 + ownedTiles * 10 + a.totalDonatedKrw / 1000,
        };
      })
      .sort((a, b) => b.rankScore - a.rankScore || b.ownedTiles - a.ownedTiles);
  }, [alliances, tiles, cities, playerById]);

  const jumpTo = (q: number, r: number) => {
    soundEngine.playClick();
    onFocusCoord(q, r);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 헤더 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-[#F0D395]" />
              <h2 className="text-sm font-bold text-[#EFE7D6]">
                중원 패권 명예의 전당 · {season.name}
              </h2>
            </div>
            <div className="flex border border-[#4A5B6E]/65 bg-[#141A22] text-xs">
              {(
                [
                  { id: "LORDS", label: "군주 패권" },
                  { id: "ALLIANCES", label: "연맹 순위" },
                  { id: "WORLD", label: "보스·성채 현황" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab(t.id);
                  }}
                  className={`px-3 py-1 font-bold transition ${
                    tab === t.id ? "tactics-btn-gold" : "text-[#AEBBC9] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {/* 탭 1: 군주 패권 */}
          {tab === "LORDS" && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-[#9EB0C4]">
                군주 행을 클릭하면 해당 본성 좌표로 즉시 카메라가 활공 이동합니다.
              </p>
              {lordRows.map((row, idx) => {
                const isMine = row.player.id === myPlayerId;
                return (
                  <button
                    key={row.player.id}
                    type="button"
                    onClick={() => jumpTo(row.player.homeQ, row.player.homeR)}
                    className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-left transition ${
                      isMine
                        ? "border-[#E8CFA0] bg-gradient-to-r from-[#2D2618] via-[#222B37] to-[#18202A]"
                        : "border-[#3E4C5C]/70 bg-[#151C24] hover:border-[#BDA06E]/75 hover:bg-[#1C2530]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <RankBadge rank={idx + 1} />
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                        style={{ backgroundColor: row.player.colorHex }}
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          {row.alliance && (
                            <span className="rounded-[2px] border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-px text-[10px] font-bold text-emerald-300">
                              [{row.alliance.tag}]
                            </span>
                          )}
                          <span className="text-xs font-bold text-[#FFF7E2]">
                            {row.player.nickname}
                          </span>
                          {isMine && (
                            <span className="rounded-[2px] bg-[#DFC186]/25 px-1.5 py-px text-[9px] font-bold text-[#F0D395]">
                              내 세력
                            </span>
                          )}
                          {row.player.factionType === "AI" && (
                            <span className="rounded-[2px] bg-[#2D3846] px-1.5 py-px text-[9px] text-[#9EB0C4]">
                              군웅 AI
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-[#9EB0C4]">
                          본성 군왕전 Lv.{row.hallLevel} · 좌표 ({row.player.homeQ}, {row.player.homeR})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="text-[#C8D4E0]">
                        영토 <strong className="text-[#FFF7E2]">{row.ownedTiles}</strong>칸
                      </span>
                      <span className="text-[#DFC186]">
                        성채 <strong>{row.ownedCities}</strong>
                      </span>
                      <span className="flex items-center gap-0.5 text-[10px] text-[#9EB0C4]">
                        <MapPin className="h-3 w-3 text-[#DFC186]" />
                        이동
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* 탭 2: 연맹 순위 */}
          {tab === "ALLIANCES" && (
            <div className="space-y-2">
              {allianceRows.length === 0 ? (
                <div className="rounded-[2px] border border-[#435263]/60 bg-[#151C24] p-8 text-center text-xs text-[#9EB0C4]">
                  아직 창설된 연맹이 없습니다. [연맹] 메뉴에서 첫 중원 연맹을 창설해 보세요.
                </div>
              ) : (
                allianceRows.map((row, idx) => {
                  const isMine = row.alliance.id === myAllianceId;
                  return (
                    <div
                      key={row.alliance.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2.5 ${
                        isMine
                          ? "border-[#E8CFA0] bg-[#262E3A]"
                          : "border-[#3E4C5C]/70 bg-[#151C24]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <RankBadge rank={idx + 1} />
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-white/25 text-[10px] font-black text-white"
                          style={{ backgroundColor: row.alliance.bannerColor }}
                        >
                          {row.alliance.tag}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#FFF7E2]">
                              {row.alliance.name}
                            </span>
                            {isMine && (
                              <span className="rounded-[2px] bg-[#DFC186]/25 px-1.5 py-px text-[9px] font-bold text-[#F0D395]">
                                소속 연맹
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 flex items-center gap-2 text-[10px] text-[#9EB0C4]">
                            <span className="flex items-center gap-0.5">
                              <Users className="h-3 w-3" />
                              {row.alliance.memberCount}명
                            </span>
                            <span>맹주: {row.leader?.nickname ?? "공석"}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                        <span className="text-[#C8D4E0]">
                          영토 <strong className="text-[#FFF7E2]">{row.ownedTiles}</strong>칸
                        </span>
                        <span className="text-[#DFC186]">
                          성채 <strong>{row.ownedCities}</strong>
                        </span>
                        <span className="text-emerald-300">
                          기부 {row.alliance.totalDonatedKrw.toLocaleString()}원
                        </span>
                        {row.leader && (
                          <button
                            type="button"
                            onClick={() => jumpTo(row.leader!.homeQ, row.leader!.homeR)}
                            className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1B232D] px-2 py-1 text-[10px] text-[#DFC186] hover:border-[#F0D395]"
                          >
                            <MapPin className="h-3 w-3" />
                            본거지
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 탭 3: 보스 · 성채 명예 현황 */}
          {tab === "WORLD" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* 5대 성채 현황 */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <Castle className="h-4 w-4" />
                  5대 중원 성채 패권 현황
                </div>
                {cities.map((city) => {
                  const ownerPlayer = city.ownerPlayerId
                    ? playerById.get(city.ownerPlayerId) ?? null
                    : null;
                  const ownerAlliance = city.ownerAllianceId
                    ? allianceById.get(city.ownerAllianceId) ?? null
                    : null;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => jumpTo(city.centerQ, city.centerR)}
                      className="flex w-full items-center justify-between gap-2 rounded-[2px] border border-[#435263]/70 bg-[#151C24] p-2.5 text-left transition hover:border-[#E8CFA0]"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Crown className="h-3.5 w-3.5 text-[#DFC186]" />
                          <span className="text-xs font-bold text-[#FFF7E2]">
                            {city.name} ({city.regionName})
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-[#AEB9C6]">
                          지배:{" "}
                          <strong className="text-[#F0D395]">
                            {ownerAlliance ? `[${ownerAlliance.tag}] ` : ""}
                            {ownerPlayer?.nickname ?? "중립 수비군"}
                          </strong>
                        </p>
                      </div>
                      <div className="text-right">
                        <span
                          className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${
                            city.status === "DONATED"
                              ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-300"
                              : city.status === "HOLDING"
                                ? "border-[#DFC186]/60 bg-[#2D2518] text-[#F0D395]"
                                : "border-[#4E5E70] bg-[#1C242F] text-[#B6C3D1]"
                          }`}
                        >
                          {city.status === "DONATED"
                            ? "기부 확정"
                            : city.status === "HOLDING"
                              ? "수성 중"
                              : "공성 개방"}
                        </span>
                        <p className="mt-1 font-mono text-[10px] text-[#9EB0C4]">
                          ({city.centerQ}, {city.centerR})
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 4대 중원 보스 명예 기록 */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                  <Skull className="h-4 w-4" />
                  4대 중원 보스 토벌 명예 기록
                </div>
                {bosses.map((boss) => {
                  const rewardSpec = getEquipmentByCode(boss.rewardItemCode);
                  return (
                    <button
                      key={boss.id}
                      type="button"
                      onClick={() => jumpTo(boss.q, boss.r)}
                      className="flex w-full items-center justify-between gap-2 rounded-[2px] border border-[#5A343A]/75 bg-[#1B161A] p-2.5 text-left transition hover:border-rose-400/80"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Medal className="h-3.5 w-3.5 text-[#DFC186]" />
                          <span className="text-xs font-bold text-[#FFF7E2]">
                            Lv.{boss.level} {boss.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-[#C8B8BC]">
                          최근 처치:{" "}
                          <strong className="text-[#F0D395]">
                            {boss.lastKillerName ?? "미격파 (최초 토벌 대기)"}
                          </strong>
                        </p>
                        {rewardSpec && (
                          <p className="mt-0.5 text-[10px] text-[#9EB0C4]">
                            전설 드랍: [{rewardSpec.rarity}★] {rewardSpec.name}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <span
                          className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${
                            boss.status === "ALIVE"
                              ? "border-rose-400/60 bg-rose-950/65 text-rose-200"
                              : "border-emerald-400/50 bg-emerald-950/60 text-emerald-300"
                          }`}
                        >
                          {boss.status === "ALIVE" ? "출현 중" : "토벌 완료"}
                        </span>
                        <p className="mt-1 flex items-center justify-end gap-0.5 font-mono text-[10px] text-[#DFC186]">
                          <Flag className="h-2.5 w-2.5" />({boss.q}, {boss.r})
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
