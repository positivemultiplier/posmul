"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Filter, Search, X } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

type FactionFilter = "WEI" | "SHU" | "WU" | "QUN";
type TroopFilter = "SHIELD" | "ARCHER" | "SPEAR" | "CAVALRY";
type RarityFilter = 5 | 4 | 3;

const FACTION_META: ReadonlyArray<{ id: FactionFilter; label: string; color: string }> = [
  { id: "WEI", label: "위", color: "bg-sky-800/90 text-sky-100" },
  { id: "SHU", label: "촉", color: "bg-emerald-800/90 text-emerald-100" },
  { id: "WU", label: "오", color: "bg-rose-800/90 text-rose-100" },
  { id: "QUN", label: "군", color: "bg-amber-800/90 text-amber-100" },
];

const TROOP_META: ReadonlyArray<{ id: TroopFilter; label: string }> = [
  { id: "SHIELD", label: "방패" },
  { id: "ARCHER", label: "궁" },
  { id: "SPEAR", label: "창" },
  { id: "CAVALRY", label: "기마" },
];

const RARITY_META: ReadonlyArray<{ id: RarityFilter; label: string }> = [
  { id: 5, label: "전설" },
  { id: 4, label: "영웅" },
  { id: 3, label: "희귀" },
];

interface SquadGeneralPickerTrayProps {
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly currentSquadIds: ReadonlySet<string>;
  readonly otherSquadOwnerByPgId: ReadonlyMap<string, string>;
  readonly activeTroopType: TroopType;
  readonly pickingSlotLabel: string;
  readonly onPickGeneral: (pgId: string) => void;
  readonly onSwitchToTroopDistribute: () => void;
}

/**
 * MOD-02: 하단 보유 무장 가로 선택 트레이 + 4축 필터 팝오버(등급·병종·진영·이름)
 * - 우측 세로 [병력 분배 >] 탭으로 언제든 병력 슬라이더 모드로 복귀 가능
 */
export function SquadGeneralPickerTray({
  generals,
  currentSquadIds,
  otherSquadOwnerByPgId,
  activeTroopType,
  pickingSlotLabel,
  onPickGeneral,
  onSwitchToTroopDistribute,
}: SquadGeneralPickerTrayProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [rarities, setRarities] = useState<Set<RarityFilter>>(new Set());
  const [troops, setTroops] = useState<Set<TroopFilter>>(new Set());
  const [factions, setFactions] = useState<Set<FactionFilter>>(new Set());
  const [searchText, setSearchText] = useState("");

  const activeFilterCount =
    rarities.size + troops.size + factions.size + (searchText.trim().length > 0 ? 1 : 0);

  const toggleSet = <T,>(setter: React.Dispatch<React.SetStateAction<Set<T>>>, value: T) => {
    soundEngine.playClick();
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const filteredGenerals = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return [...generals]
      .filter((pg) => {
        if (currentSquadIds.has(pg.id)) return false;
        if (rarities.size > 0 && !rarities.has((pg.general.rarity >= 5 ? 5 : pg.general.rarity === 4 ? 4 : 3) as RarityFilter)) {
          return false;
        }
        if (factions.size > 0 && !factions.has(pg.general.faction)) return false;
        if (troops.size > 0) {
          const matchesTroop = Array.from(troops).some(
            (t) => pg.general.aptitudes[t] === "S" || pg.general.aptitudes[t] === "A"
          );
          if (!matchesTroop) return false;
        }
        if (q && !pg.general.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const aBusy = otherSquadOwnerByPgId.has(a.id) ? 1 : 0;
        const bBusy = otherSquadOwnerByPgId.has(b.id) ? 1 : 0;
        if (aBusy !== bBusy) return aBusy - bBusy;
        return b.level - a.level || b.general.rarity - a.general.rarity;
      });
  }, [generals, currentSquadIds, otherSquadOwnerByPgId, rarities, troops, factions, searchText]);

  const clearAllFilters = () => {
    soundEngine.playClick();
    setRarities(new Set());
    setTroops(new Set());
    setFactions(new Set());
    setSearchText("");
  };

  return (
    <div className="relative flex h-[142px] items-stretch gap-2 rounded-[4px] border border-[#C9A86A]/45 bg-[#12171F]/95 p-2">
      {/* 4축 필터 팝오버 */}
      {filterOpen && (
        <div className="absolute bottom-[148px] left-0 z-30 w-80 rounded-[6px] border border-[#C9A86A]/75 bg-[#141A24]/98 p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-xs font-black text-[#F3DFA8]">무장 필터 ({pickingSlotLabel} 배치)</span>
            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 text-[11px]">
            <div>
              <div className="mb-1 text-[10px] font-bold text-[#9FB0C4]">등급</div>
              <div className="flex gap-1.5">
                {RARITY_META.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleSet(setRarities, r.id)}
                    className={`rounded border px-2 py-0.5 font-bold ${
                      rarities.has(r.id)
                        ? "border-[#E6C47E] bg-[#3A2D15] text-[#F9E3A6]"
                        : "border-slate-700 bg-[#1A222E] text-slate-300"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10px] font-bold text-[#9FB0C4]">병종 (S/A 적성)</div>
              <div className="flex flex-wrap gap-1.5">
                {TROOP_META.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleSet(setTroops, t.id)}
                    className={`rounded border px-2 py-0.5 font-bold ${
                      troops.has(t.id)
                        ? "border-[#E6C47E] bg-[#3A2D15] text-[#F9E3A6]"
                        : "border-slate-700 bg-[#1A222E] text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10px] font-bold text-[#9FB0C4]">진영</div>
              <div className="flex gap-1.5">
                {FACTION_META.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleSet(setFactions, f.id)}
                    className={`rounded border px-2.5 py-0.5 font-bold ${
                      factions.has(f.id)
                        ? "border-[#E6C47E] bg-[#3A2D15] text-[#F9E3A6]"
                        : "border-slate-700 bg-[#1A222E] text-slate-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="무장 이름을 입력하세요"
                className="w-full rounded border border-slate-700 bg-[#0E131B] py-1 pl-7 pr-2 text-[11px] text-white outline-none focus:border-[#E6C47E]"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded border border-slate-600 bg-slate-800/80 px-3 py-1 text-[10.5px] font-bold text-slate-200 hover:bg-slate-700"
              >
                {activeFilterCount > 0 ? "전부 취소" : "초기화"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 좌측 세로 필터 버튼 */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setFilterOpen((v) => !v);
        }}
        className={`flex w-10 shrink-0 flex-col items-center justify-center gap-1 rounded-[3px] border text-[10px] font-black transition ${
          filterOpen || activeFilterCount > 0
            ? "border-[#E6C47E] bg-[#2F2413] text-[#F7DDA0]"
            : "border-[#3B485A] bg-[#18202C] text-[#C8D4E3] hover:border-[#C9A86A]"
        }`}
      >
        <Filter className="h-3.5 w-3.5" />
        <span>필터</span>
        {activeFilterCount > 0 && (
          <span className="rounded-full bg-[#E6C47E] px-1 text-[9px] text-[#1A1308]">
            {activeFilterCount}
          </span>
        )}
      </button>

      {/* 중앙 보유 무장 가로 스크롤 리스트 */}
      <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-0.5">
        {filteredGenerals.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
            조건에 맞는 배치 가능 무장이 없습니다.
          </div>
        ) : (
          filteredGenerals.map((pg) => {
            const portrait = resolveGeneralPortraitUrl(pg.general);
            const otherSquadName = otherSquadOwnerByPgId.get(pg.id);
            const factionInfo = FACTION_META.find((f) => f.id === pg.general.faction);
            const apt = pg.general.aptitudes[activeTroopType] ?? "B";

            return (
              <button
                key={pg.id}
                type="button"
                disabled={Boolean(otherSquadName)}
                draggable={!otherSquadName}
                onDragStart={(e) => {
                  if (otherSquadName) return;
                  e.dataTransfer.setData("text/posmul-pg-id", pg.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onClick={() => {
                  soundEngine.playClick();
                  onPickGeneral(pg.id);
                }}
                className={`group relative h-[122px] w-[88px] shrink-0 overflow-hidden rounded-[4px] border text-left transition ${
                  otherSquadName
                    ? "cursor-not-allowed border-slate-700/70 opacity-50"
                    : "cursor-grab border-[#C9A86A]/65 hover:-translate-y-0.5 hover:border-[#FFE19E] active:cursor-grabbing"
                }`}
              >
                <div
                  className="absolute inset-0 bg-[#1B2430] bg-cover bg-top"
                  style={portrait ? { backgroundImage: `url("${portrait}")` } : undefined}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-black/35" />

                {/* 진영 + 적성 */}
                <span
                  className={`absolute left-1 top-1 rounded px-1 py-px text-[9px] font-black ${
                    factionInfo?.color ?? "bg-slate-700 text-white"
                  }`}
                >
                  {factionInfo?.label ?? pg.general.faction}
                </span>
                <span className="absolute right-1 top-1 rounded bg-black/80 px-1 py-px font-mono text-[9px] font-black text-amber-300">
                  {apt}
                </span>

                {otherSquadName && (
                  <span className="absolute inset-x-1 top-1/2 -translate-y-1/2 rounded bg-black/85 py-0.5 text-center text-[9px] font-bold text-amber-300">
                    {otherSquadName} 배치
                  </span>
                )}

                <div className="absolute inset-x-1 bottom-1">
                  <div className="truncate text-[11px] font-black text-[#FFF5DC]">
                    <span className="mr-1 font-mono text-[10px] text-amber-300">{pg.level}</span>
                    {pg.general.name}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* 우측 세로 [병력 분배 >] 전환 탭 */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          onSwitchToTroopDistribute();
        }}
        className="flex w-10 shrink-0 flex-col items-center justify-center gap-1 rounded-[3px] border border-[#C9A86A]/70 bg-gradient-to-b from-[#3A2E1A] to-[#231B0F] text-[10px] font-black text-[#F5DFA4] transition hover:brightness-110"
      >
        <span className="leading-tight [writing-mode:vertical-rl]">병력 분배</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
