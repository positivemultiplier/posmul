"use client";

import { useMemo, useState } from "react";
import { BookOpen, Search, Sparkles, Swords, X } from "lucide-react";
import type { PlayerGeneralEntity } from "@/domain/entities/game-models";
import { getSeasonHookBadgesForTacticName } from "@/domain/services/cheonha-season-tactic-hooks";
import {
  TACTIC_CATEGORY_META,
  TACTIC_SCALING_META,
  TACTICS_CATALOG,
  type TacticCatalogItem,
  type TacticCategory,
  type TacticScaling,
} from "@/domain/services/tactics-catalog";
import { soundEngine } from "../assets/sound-engine";
import { StatusEffectsCodexPanel } from "./StatusEffectsCodexPanel";

interface TacticsCodexModalProps {
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly tacticPoints: number;
  readonly onGoEquipOnGenerals: () => void;
  readonly onClose: () => void;
}

const CATEGORIES: ReadonlyArray<"ALL" | TacticCategory> = ["ALL", "지휘", "추격", "액티브", "패시브"];
const SCALINGS: ReadonlyArray<"ALL" | TacticScaling> = ["ALL", "MIGHT", "INTELLECT", "SUPPORT"];

/** 전법(스킬) 전용 관리 창고 모달: 지휘·추격·액티브·패시브 × 무력·지력·보조 필터 & 상세 설명 */
export function TacticsCodexModal({
  myGenerals,
  tacticPoints,
  onGoEquipOnGenerals,
  onClose,
}: TacticsCodexModalProps) {
  const [catFilter, setCatFilter] = useState<"ALL" | TacticCategory>("ALL");
  const [scaleFilter, setScaleFilter] = useState<"ALL" | TacticScaling>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [equippedOnly, setEquippedOnly] = useState(false);
  const [selected, setSelected] = useState<TacticCatalogItem>(TACTICS_CATALOG[0]!);

  const holdersByTactic = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const pg of myGenerals) {
      for (const name of [pg.equippedTactic1, pg.equippedTactic2]) {
        if (!name) continue;
        const list = map.get(name) ?? [];
        list.push(pg.general.name);
        map.set(name, list);
      }
    }
    return map;
  }, [myGenerals]);

  const equippedTacticCount = useMemo(
    () => TACTICS_CATALOG.filter((t) => (holdersByTactic.get(t.name)?.length ?? 0) > 0).length,
    [holdersByTactic]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TACTICS_CATALOG.filter((t) => {
      if (catFilter !== "ALL" && t.category !== catFilter) return false;
      if (scaleFilter !== "ALL" && t.scaling !== scaleFilter) return false;
      if (equippedOnly && (holdersByTactic.get(t.name)?.length ?? 0) === 0) return false;
      if (q) {
        const hay = `${t.name} ${t.description} ${t.bestForHint} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catFilter, scaleFilter, equippedOnly, searchQuery, holdersByTactic]);

  const selCatMeta = TACTIC_CATEGORY_META[selected.category];
  const selScaleMeta = TACTIC_SCALING_META[selected.scaling];
  const selHolders = holdersByTactic.get(selected.name) ?? [];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 수묵 병법서고 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/tactics-library-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 35%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/76 via-[#121926]/38 to-[#1B1510]/68" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <h2 className="text-sm font-black tracking-wide text-[#FFF7E2] drop-shadow">
                일반·키 전법 창고 · 유형/계열 백과
              </h2>
              <span className="rounded-[2px] border border-[#DFC186]/60 bg-[#2C2518]/90 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F0D395]">
                전법점 {tacticPoints.toLocaleString()}
              </span>
              <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/80 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200">
                장착중 {equippedTacticCount}/{TACTICS_CATALOG.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {/* 4대 유형 해설 + 검색 + 2단 필터 */}
          <div className="space-y-2 rounded-[2px] border border-[#4A5B6E]/60 bg-[#141A22] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8DA0B5]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="전법명·효과·추천 무장 검색..."
                  className="w-full rounded-[2px] border border-[#4A5B6E] bg-[#0F151D] py-1.5 pl-8 pr-2.5 text-[11.5px] text-[#EFF4FA] placeholder-[#7B8FA4] focus:border-[#DFC186] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setEquippedOnly((v) => !v);
                }}
                className={`rounded-[2px] border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  equippedOnly
                    ? "border-emerald-400 bg-emerald-950/80 text-emerald-200"
                    : "border-[#4A5B6E] bg-[#1A222C] text-[#C4D0DC] hover:border-[#BDA06E]"
                }`}
              >
                {equippedOnly ? "✓ 장착중만 표시" : `장착중만 (${equippedTacticCount})`}
              </button>
              <span className="font-mono text-[10.5px] text-[#9EB0C4]">
                표시 {filtered.length}/{TACTICS_CATALOG.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-bold text-[#9EB0C4]">유형:</span>
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setCatFilter(c);
                    }}
                    className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                      catFilter === c
                        ? "tactics-btn-gold border-[#F0D395]"
                        : "border-[#4A5B6E] bg-[#1A222C] text-[#C4D0DC] hover:border-[#BDA06E]"
                    }`}
                  >
                    {c === "ALL" ? `전체 (${TACTICS_CATALOG.length})` : c}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-bold text-[#9EB0C4]">계열:</span>
                {SCALINGS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setScaleFilter(s);
                    }}
                    className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                      scaleFilter === s
                        ? "border-emerald-400 bg-emerald-950/70 text-emerald-200"
                        : "border-[#4A5B6E] bg-[#1A222C] text-[#C4D0DC] hover:border-[#BDA06E]"
                    }`}
                  >
                    {s === "ALL" ? "전체 계열" : TACTIC_SCALING_META[s].label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[#AEB9C6]">
              {catFilter === "ALL"
                ? "지휘(개시 100%) · 추격(평타 후 발동) · 액티브(라운드 확률 폭딜) · 패시브(상시 적용) — 무장의 무력/지력 계열에 맞춰 2개를 조합하면 S+ 시너지!"
                : `[${catFilter}] ${TACTIC_CATEGORY_META[catFilter].summary}`}
            </p>
          </div>

          {/* 선택된 전법 상세 정보 패널 */}
          <div className="flex flex-col gap-3 rounded-[2px] border border-[#DFC186]/55 bg-gradient-to-r from-[#222B37] to-[#151C24] p-3.5 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.artUrl}
              alt={selected.name}
              className="h-24 w-20 shrink-0 rounded-[2px] border border-[#DFC186]/60 object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-serif text-sm italic font-bold text-[#F0D395]">{selected.grade}</span>
                <span className="text-base font-bold text-[#FFF7E2]">{selected.name}</span>
                <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${selCatMeta.badgeCls}`}>
                  {selCatMeta.label}
                </span>
                <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${selScaleMeta.badgeCls}`}>
                  {selScaleMeta.label}
                </span>
                <span className="rounded-[2px] border border-[#536478] bg-[#1A222C] px-1.5 py-0.5 font-mono text-[10px] text-[#DCE6F0]">
                  발동 {selected.triggerRate}% · 계수 {selected.powerPct}%
                </span>
                {getSeasonHookBadgesForTacticName(selected.name).map((badge) => (
                  <span
                    key={badge}
                    className="rounded-[2px] border border-amber-400/60 bg-amber-950/65 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                  >
                    ⚡ 시즌 훅: {badge}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-[#E4ECF4]">{selected.description}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <span className="text-[#F0D395]">
                  <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                  추천 정답 무장: <strong>{selected.bestForHint}</strong>
                  {selHolders.length > 0 && (
                    <span className="ml-2 text-emerald-300">(장착 중: {selHolders.join(", ")})</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onGoEquipOnGenerals();
                  }}
                  className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-3 py-1 text-xs font-bold"
                >
                  <Swords className="h-3.5 w-3.5" />
                  무장에 장착하러 가기
                </button>
              </div>
            </div>
          </div>

          {/* 전법 목록 카드 그리드 */}
          <div className="grid max-h-[55vh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3">
            {filtered.map((t) => {
              const cMeta = TACTIC_CATEGORY_META[t.category];
              const sMeta = TACTIC_SCALING_META[t.scaling];
              const holders = holdersByTactic.get(t.name) ?? [];
              const isSel = selected.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelected(t);
                  }}
                  className={`flex gap-2.5 rounded-[2px] border p-2.5 text-left transition ${
                    isSel
                      ? "border-[#F0D395] bg-[#282319]"
                      : "border-[#4A5B6E]/60 bg-[#151C24] hover:border-[#BDA06E]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={t.artUrl}
                    alt={t.name}
                    className="h-16 w-12 shrink-0 rounded-[2px] border border-[#BDA06E]/45 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-[#FFF7E2]">
                        <span className="mr-1 font-serif italic text-[#F0D395]">{t.grade}</span>
                        {t.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#DFC186]">{t.triggerRate}%</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-bold ${cMeta.badgeCls}`}>
                        {cMeta.label}
                      </span>
                      <span className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-bold ${sMeta.badgeCls}`}>
                        {sMeta.label}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#AEB9C6]">{t.description}</p>
                    {holders.length > 0 && (
                      <p className="mt-0.5 truncate text-[9px] font-bold text-emerald-300">
                        장착: {holders.join(", ")}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 천하결전 공식 전법 발동 우선순위 5단계 · 제어/디버프 11종 · 버프 9종 인터랙티브 백과 */}
          <StatusEffectsCodexPanel />
        </div>
      </div>
    </div>
  );
}
