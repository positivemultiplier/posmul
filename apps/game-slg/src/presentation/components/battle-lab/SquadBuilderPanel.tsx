"use client";

import { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Flame,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
} from "lucide-react";
import {
  PROTAGONIST_KEYSTONES,
  SYNERGY_ITEM_CATALOG,
  type ProtagonistKeystoneCode,
} from "@/domain/services/equipment-catalog";
import { evaluateSquadCompositionV3 } from "@/domain/services/synergy-and-formation";
import {
  createProtagonistV3Spec,
  getGeneralV3ByCode,
  ROSTER_30_GENERALS_V3,
  type AwakeningBranch,
  type Phase1DeckPreset,
} from "@/domain/services/tactics-catalog";
import type { TroopType } from "@/domain/value-objects/troop-type";
import {
  createBuilderStateFromPreset,
  LANE_OPTIONS,
  PRESET_BUTTON_LIST,
  SQUAD_SET_LABELS,
  TROOP_OPTIONS,
  type BuilderSlotState,
  type BuilderSquadState,
} from "./battle-lab-types";
import { SlotCommonTacticsPicker } from "./SlotCommonTacticsPicker";

interface SquadBuilderPanelProps {
  readonly sideLabel: string;
  readonly accentTone: "blue" | "red";
  readonly state: BuilderSquadState;
  readonly onChange: (next: BuilderSquadState) => void;
}

const KEYSTONE_LIST = Object.values(PROTAGONIST_KEYSTONES);
const AWAKENING_BRANCHES: readonly AwakeningBranch[] = ["A", "B", "C"];

const ITEM_CATEGORY_LABEL: Readonly<Record<string, string>> = {
  ELEMENTAL_CATALYST: "① 표식촉매",
  POE_CONVERT_TRIGGER: "② 주인공코어",
  COUNTER_SWAP: "③ 카운터",
  SQUAD_SET: "④ 부대세트",
};

export function SquadBuilderPanel({
  sideLabel,
  accentTone,
  state,
  onChange,
}: SquadBuilderPanelProps) {
  const composition = useMemo(
    () =>
      evaluateSquadCompositionV3({
        members: state.slots.map((s) => ({
          generalCode: s.isProtagonist ? "PROTAGONIST" : s.generalCode,
          awakening: s.awakening,
          itemCodes: s.itemCodes,
          commonTacticIds: s.commonTacticIds.filter(Boolean),
          isProtagonist: s.isProtagonist,
          keystone: s.isProtagonist ? s.keystone : null,
        })),
        lanePosition: state.lanePosition,
      }),
    [state.slots, state.lanePosition]
  );

  const updateSlot = (idx: 0 | 1 | 2, patch: Partial<BuilderSlotState>) => {
    const nextSlots: [BuilderSlotState, BuilderSlotState, BuilderSlotState] = [
      state.slots[0],
      state.slots[1],
      state.slots[2],
    ];
    nextSlots[idx] = { ...nextSlots[idx], ...patch };
    onChange({ ...state, slots: nextSlots });
  };

  const toggleSlotItem = (idx: 0 | 1 | 2, itemCode: string) => {
    const slot = state.slots[idx];
    const maxSlots = slot.isProtagonist ? 6 : 2;
    if (slot.itemCodes.includes(itemCode)) {
      updateSlot(idx, { itemCodes: slot.itemCodes.filter((c) => c !== itemCode) });
      return;
    }
    if (slot.itemCodes.length >= maxSlots) {
      updateSlot(idx, { itemCodes: [...slot.itemCodes.slice(1), itemCode] });
      return;
    }
    updateSlot(idx, { itemCodes: [...slot.itemCodes, itemCode] });
  };

  const applyPreset = (presetId: Phase1DeckPreset["id"]) => {
    onChange(createBuilderStateFromPreset(presetId, state.initialStreakCount, state.troops));
  };

  const borderCls =
    accentTone === "blue"
      ? "border-sky-500/40 bg-gradient-to-b from-slate-900/95 via-[#0f172a]/95 to-slate-950/95"
      : "border-rose-500/40 bg-gradient-to-b from-stone-900/95 via-[#1c1215]/95 to-stone-950/95";
  const badgeCls =
    accentTone === "blue"
      ? "bg-sky-500/20 text-sky-200 border-sky-400/40"
      : "bg-rose-500/20 text-rose-200 border-rose-400/40";

  return (
    <section className={`rounded-2xl border p-4 shadow-xl ${borderCls}`}>
      {/* 헤더 + 18코스트 실시간 배지 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-black ${badgeCls}`}>
            {accentTone === "blue" ? <Swords className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
            {sideLabel}
          </span>
          <h2 className="text-sm font-black text-white">{state.name}</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
              composition.costCheck.valid
                ? "border-emerald-400/50 bg-emerald-950/70 text-emerald-200"
                : "border-red-400/70 bg-red-950/80 text-red-200"
            }`}
          >
            {composition.costCheck.valid ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            코스트 {composition.costCheck.totalCost}/{composition.costCheck.maxCostCap}
          </span>
          {state.initialStreakCount >= 5 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-200">
              <Flame className="h-3 w-3" /> 천하무쌍 ({state.initialStreakCount}연참)
            </span>
          )}
        </div>
      </div>

      {/* Phase 1 4대 정석 프리셋 1클릭 로드 */}
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-bold text-slate-400">Phase 1 정석 4대 프리셋 1클릭 로드</p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {PRESET_BUTTON_LIST.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`rounded-lg border px-2 py-1.5 text-left transition ${p.accentCls}`}
            >
              <div className="text-[11px] font-black leading-tight">{p.shortLabel}</div>
              <div className="mt-0.5 text-[10px] opacity-80">{p.roleHint}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 전장 라인 · 병종 · 병력 · 연참 설정 */}
      <div className="mt-3 grid gap-2 rounded-xl border border-white/10 bg-black/35 p-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] font-bold text-slate-400">전장 라인:</span>
          {LANE_OPTIONS.map((lane) => (
            <button
              key={lane.code}
              type="button"
              title={lane.description}
              onClick={() => onChange({ ...state, lanePosition: lane.code })}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                state.lanePosition === lane.code
                  ? "border-amber-400 bg-amber-500/25 text-amber-200"
                  : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200"
              }`}
            >
              {lane.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-400">병종:</span>
            <select
              value={state.troopType}
              onChange={(e) => onChange({ ...state, troopType: e.target.value as TroopType })}
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-slate-100"
            >
              {TROOP_OPTIONS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
            <span className="ml-1 font-bold text-slate-400">병력:</span>
            {[6000, 9000, 12000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => onChange({ ...state, troops: v })}
                className={`rounded border px-1.5 py-0.5 font-bold ${
                  state.troops === v
                    ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                {(v / 1000).toFixed(0)}k
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <span className="font-bold text-slate-400">연참:</span>
            {[
              { v: 0, label: "0연참" },
              { v: 3, label: "3연전" },
              { v: 5, label: "5천하무쌍" },
            ].map((s) => (
              <button
                key={s.v}
                type="button"
                onClick={() => onChange({ ...state, initialStreakCount: s.v })}
                className={`rounded border px-2 py-0.5 font-bold ${
                  state.initialStreakCount === s.v
                    ? s.v >= 5
                      ? "border-amber-400 bg-amber-500/30 text-amber-100"
                      : "border-sky-400 bg-sky-500/25 text-sky-100"
                    : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        {composition.laneBuff && (
          <p className="text-[11px] text-amber-200/80">{composition.laneBuff.description}</p>
        )}
      </div>

      {/* 3인 무장 슬롯 */}
      <div className="mt-3 space-y-2.5">
        {([0, 1, 2] as const).map((idx) => {
          const slot = state.slots[idx];
          const spec = slot.isProtagonist
            ? createProtagonistV3Spec(slot.keystone, state.troopType)
            : getGeneralV3ByCode(slot.generalCode);
          const roleLabel = idx === 0 ? "주장" : `부장${idx}`;
          const maxItems = slot.isProtagonist ? 6 : 2;

          return (
            <div key={idx} className="rounded-xl border border-white/10 bg-slate-950/75 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                    {idx === 0 && <Crown className="h-3 w-3" />}
                    {roleLabel}
                  </span>

                  {!slot.isProtagonist ? (
                    <select
                      value={slot.generalCode}
                      onChange={(e) => updateSlot(idx, { generalCode: e.target.value })}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-white"
                    >
                      <optgroup label="Part A · 메인 에이스 (12인)">
                        {ROSTER_30_GENERALS_V3.filter((g) => g.tier === "ACE").map((g) => (
                          <option key={g.code} value={g.code}>
                            {g.name} ({g.cost}코 · 무{g.stats.might}/지{g.stats.intellect}/선{g.stats.speed})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Part B · 시너지 전용 (12인)">
                        {ROSTER_30_GENERALS_V3.filter((g) => g.tier === "SYNERGY").map((g) => (
                          <option key={g.code} value={g.code}>
                            {g.name} ({g.cost}코 · 무{g.stats.might}/지{g.stats.intellect}/선{g.stats.speed})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Part C · 36속성 보충 (6인)">
                        {ROSTER_30_GENERALS_V3.filter((g) => g.tier === "FLEX").map((g) => (
                          <option key={g.code} value={g.code}>
                            {g.name} ({g.cost}코 · 무{g.stats.might}/지{g.stats.intellect}/선{g.stats.speed})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/60 bg-fuchsia-950/70 px-2 py-1 text-xs font-black text-fuchsia-200">
                      <Sparkles className="h-3.5 w-3.5" /> 주인공 조커 (5코 · 6슬롯)
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateSlot(idx, {
                      isProtagonist: !slot.isProtagonist,
                      itemCodes: !slot.isProtagonist ? slot.itemCodes : slot.itemCodes.slice(0, 2),
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
                    slot.isProtagonist
                      ? "border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-100"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-fuchsia-400/60"
                  }`}
                >
                  <UserCheck className="h-3 w-3" />
                  {slot.isProtagonist ? "일반 무장으로" : "주인공(5코) 투입"}
                </button>
              </div>

              {/* 주인공 키스톤 OR 일반 무장 A/B/C 각성 도략 */}
              {slot.isProtagonist ? (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {KEYSTONE_LIST.map((ks) => (
                    <button
                      key={ks.code}
                      type="button"
                      title={`${ks.benefitDesc} / 대가: ${ks.tradeoffDesc}`}
                      onClick={() => updateSlot(idx, { keystone: ks.code as ProtagonistKeystoneCode })}
                      className={`rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                        slot.keystone === ks.code
                          ? "border-fuchsia-400 bg-fuchsia-950/80 text-fuchsia-100"
                          : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <div className="font-black">{ks.name}</div>
                      <div className="truncate text-[10px] opacity-80">대가: {ks.tradeoffDesc}</div>
                    </button>
                  ))}
                </div>
              ) : (
                spec && (
                  <div className="mt-2">
                    <div className="grid grid-cols-3 gap-1">
                      {AWAKENING_BRANCHES.map((branch) => {
                        const doc = spec.awakenings[branch];
                        return (
                          <button
                            key={branch}
                            type="button"
                            title={doc.summary}
                            onClick={() => updateSlot(idx, { awakening: branch })}
                            className={`rounded-md border px-2 py-1 text-left transition ${
                              slot.awakening === branch
                                ? "border-amber-400/80 bg-amber-500/20 text-amber-100"
                                : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            <div className="text-[10px] font-black">
                              {branch} · {doc.name}
                            </div>
                            <div className="truncate text-[9px] opacity-80">{doc.styleLabel}</div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      <span className="font-bold text-amber-300">[{spec.uniqueSkill.name}]</span>{" "}
                      {spec.awakenings[slot.awakening].summary}
                    </p>
                  </div>
                )
              )}

              {/* 공용 일반전법 2슬롯 선택 (3무장 × 3전법 = 9전법, 부대 내 중복 불가) */}
              <SlotCommonTacticsPicker
                selectedIds={slot.commonTacticIds}
                usedByOtherMembers={
                  new Set(
                    state.slots
                      .filter((_, otherIdx) => otherIdx !== idx)
                      .flatMap((other) => other.commonTacticIds)
                      .filter(Boolean)
                  )
                }
                onChange={(nextIds) => updateSlot(idx, { commonTacticIds: nextIds })}
              />

              {/* 시너지 아이템 18선 선택 */}
              <div className="mt-2 border-t border-white/5 pt-2">
                <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                  <span>
                    시너지 아이템 ({slot.itemCodes.length}/{maxItems}슬롯)
                  </span>
                  {slot.itemCodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateSlot(idx, { itemCodes: [] })}
                      className="text-rose-300 hover:underline"
                    >
                      초기화
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {SYNERGY_ITEM_CATALOG.map((item) => {
                    const selected = slot.itemCodes.includes(item.code);
                    return (
                      <button
                        key={item.code}
                        type="button"
                        title={`${ITEM_CATEGORY_LABEL[item.category]} · ${item.ruleTransformDesc} (대가: ${item.tradeoffDesc})`}
                        onClick={() => toggleSlotItem(idx, item.code)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                          selected
                            ? item.protagonistOnly
                              ? "border-fuchsia-400 bg-fuchsia-600/35 text-fuchsia-100"
                              : "border-amber-400 bg-amber-500/30 text-amber-100"
                            : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                        }`}
                      >
                        {item.protagonistOnly ? "★" : ""}
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 실시간 공명 · 역사 인연 · 부대 세트 · 이원화 검증 결과 */}
      <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-black/40 p-3">
        <div className="flex flex-wrap gap-1.5">
          {composition.tagResonances.map((r) => (
            <span
              key={r.code}
              title={r.description}
              className="rounded-full border border-emerald-400/60 bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200"
            >
              ✦ {r.title}
            </span>
          ))}
          {composition.historicalBonds.map((b) => (
            <span
              key={b.code}
              title={b.description}
              className="rounded-full border border-amber-400/70 bg-amber-950/75 px-2.5 py-0.5 text-[11px] font-bold text-amber-200"
            >
              ⚔ 인연: {b.title}
            </span>
          ))}
          {composition.activeSquadSets.map((setCode) => (
            <span
              key={setCode}
              className="rounded-full border border-purple-400/60 bg-purple-950/75 px-2.5 py-0.5 text-[11px] font-bold text-purple-200"
            >
              ◆ 2세트: {SQUAD_SET_LABELS[setCode] ?? setCode}
            </span>
          ))}
          {composition.tagResonances.length === 0 &&
            composition.historicalBonds.length === 0 &&
            composition.activeSquadSets.length === 0 && (
              <span className="text-[11px] text-slate-500">
                활성화된 태그 공명 / 역사 인연 / 부대 세트 없음
              </span>
            )}
        </div>

        {!composition.costCheck.valid && (
          <p className="text-[11px] font-bold text-red-300">⚠ {composition.costCheck.reason}</p>
        )}
        {!composition.commonTacticsCheck.valid && (
          <p className="text-[11px] font-bold text-red-300">
            ⚠ 9전법 중복 오류: {composition.commonTacticsCheck.errors[0]}
          </p>
        )}
        {!composition.equipmentCheck.valid && (
          <p className="text-[11px] text-amber-300/90">
            ℹ 장비 이원화 알림: {composition.equipmentCheck.errors[0]} (프리셋 시뮬레이션은 허용됨)
          </p>
        )}
      </div>
    </section>
  );
}
