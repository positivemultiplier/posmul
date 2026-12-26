"use client";

import { useMemo, useState } from "react";
import { Crown, History, Swords } from "lucide-react";
import type {
  AllianceEntity,
  CityEntity,
  MarchEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface WorldAtlasDominanceBarProps {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

/**
 * Sprint 62: 《삼국지: 천하결전》 대지도(大地图) 천하 판도 점유율 바 + 사반 회방(沙盘回放) 스트립
 */
export function WorldAtlasDominanceBar({
  cities,
  alliances,
  players,
  activeMarches,
  onJumpToCoord,
  onClose,
}: WorldAtlasDominanceBarProps) {
  const [replayOpen, setReplayOpen] = useState(false);

  const dominance = useMemo(() => {
    const alliancesById = new Map(alliances.map((a) => [a.id, a]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const counts = new Map<string, { name: string; color: string; cities: number }>();

    for (const c of cities) {
      let key = "NEUTRAL";
      let name = "중립 성채";
      let color = "#475569";
      if (c.ownerAllianceId) {
        const ally = alliancesById.get(c.ownerAllianceId);
        key = `ally:${c.ownerAllianceId}`;
        const lowerId = c.ownerAllianceId.toLowerCase();
        if (ally) {
          name = ally.name;
          color = ally.bannerColor ?? "#38BDF8";
        } else if (lowerId.includes("blue") || lowerId.includes("청")) {
          name = "청진영 연맹";
          color = "#38BDF8";
        } else if (lowerId.includes("red") || lowerId.includes("홍")) {
          name = "홍진영 연맹";
          color = "#F43F5E";
        } else {
          name = `연맹 (${c.ownerAllianceId.slice(0, 6)})`;
          color = "#A78BFA";
        }
      } else if (c.ownerPlayerId) {
        const p = playersById.get(c.ownerPlayerId);
        key = p?.factionType === "USER" ? "user" : `ai:${c.ownerPlayerId}`;
        name = p?.factionType === "USER" ? `${p.nickname} (아군)` : p?.nickname ?? "군웅 세력";
        color = p?.factionType === "USER" ? "#3B82F6" : p?.colorHex ?? "#F59E0B";
      }
      const prev = counts.get(key);
      if (prev) prev.cities += 1;
      else counts.set(key, { name, color, cities: 1 });
    }

    const total = Math.max(1, cities.length);
    return Array.from(counts.values())
      .sort((a, b) => b.cities - a.cities)
      .slice(0, 4)
      .map((entry) => ({
        ...entry,
        pct: Math.round((entry.cities / total) * 100),
      }));
  }, [cities, alliances, players]);

  const chronicleEvents = useMemo(() => {
    const list: Array<{ label: string; detail: string; q: number; r: number }> = [];
    const occupied = cities.filter((c) => c.ownerAllianceId || c.ownerPlayerId).slice(0, 3);
    for (const c of occupied) {
      list.push({
        label: `성채 점령 · ${c.name}`,
        detail: `Lv.${c.tier === 1 ? 10 : c.tier === 2 ? 7 : 5} (${c.centerQ}, ${c.centerR})`,
        q: c.centerQ,
        r: c.centerR,
      });
    }
    for (const m of activeMarches.slice(0, 2)) {
      list.push({
        label: `실시간 행군 · 교전`,
        detail: `(${m.originQ},${m.originR}) → (${m.targetQ},${m.targetR})`,
        q: m.targetQ,
        r: m.targetR,
      });
    }
    return list;
  }, [cities, activeMarches]);

  return (
    <div className="mb-2 space-y-1.5 rounded border border-[#BDA06E]/35 bg-[#0F1621]/90 px-2.5 py-1.5 text-[10.5px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-black text-[#F3D185]">
            <Crown className="h-3 w-3 text-amber-300" />
            천하 성채 판도
          </span>
          {dominance.map((d) => (
            <span key={d.name} className="inline-flex items-center gap-1 text-[10px] text-slate-200">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="max-w-[84px] truncate font-bold">{d.name}</span>
              <span className="font-mono text-amber-200">{d.cities}성({d.pct}%)</span>
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setReplayOpen((prev) => !prev);
          }}
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-black transition ${
            replayOpen
              ? "border-amber-300 bg-amber-900/75 text-amber-100"
              : "border-slate-600/80 bg-slate-900/80 text-slate-200 hover:border-amber-400/60"
          }`}
        >
          <History className="h-3 w-3 text-amber-300" />
          사반 회방 ({chronicleEvents.length})
        </button>
      </div>

      {/* 점유 비율 스택 바 */}
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        {dominance.map((d) => (
          <div
            key={d.name}
            style={{ width: `${Math.max(4, d.pct)}%`, backgroundColor: d.color }}
            title={`${d.name}: ${d.cities}성 (${d.pct}%)`}
          />
        ))}
      </div>

      {/* 원작 사반 회방(沙盘回放) 주요 사건 퀵 점프 */}
      {replayOpen && (
        <div className="grid grid-cols-1 gap-1 border-t border-slate-700/70 pt-1.5 sm:grid-cols-2">
          {chronicleEvents.length === 0 ? (
            <span className="text-[10px] text-slate-400">
              아직 기록된 주요 성채 점령·행군 이벤트가 없습니다.
            </span>
          ) : (
            chronicleEvents.map((ev, idx) => (
              <button
                key={`${ev.label}-${idx}`}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onJumpToCoord(ev.q, ev.r);
                  onClose();
                }}
                className="flex items-center justify-between gap-2 rounded border border-slate-700/75 bg-slate-950/80 px-2 py-1 text-left text-[10px] hover:border-amber-400/60"
              >
                <span className="inline-flex items-center gap-1 truncate font-bold text-amber-100">
                  <Swords className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                  {ev.label}
                </span>
                <span className="shrink-0 font-mono text-[9.5px] text-sky-300">{ev.detail}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
