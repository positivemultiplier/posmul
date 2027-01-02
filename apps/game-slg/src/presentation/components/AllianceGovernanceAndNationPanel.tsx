"use client";

import { useEffect, useState, useTransition } from "react";
import { Building2, Crown, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { CityEntity, PlayerEntity } from "@/domain/entities/game-models";
import {
  appointCityGovernorAction,
  castAllianceProfessionSupportAction,
  claimNationFestivalRewardAction,
  executeCityLegionCommandAction,
  relocateNationCapitalAction,
  upgradeThousandFiefAction,
} from "@/app/actions/cheonha-mod43.actions";
import {
  CAPITAL_CITY_BONUS_PCT,
  hydrateAllianceGovernanceState,
  MAX_SERVER_NATIONS,
  NATION_FESTIVAL_REWARDS,
  NORMAL_CITY_BONUS_PCT,
  QINGNANG_GIFT_MIN_ALLIANCE_HOURS,
  THOUSAND_FIEF_BONUS_PCT,
  THOUSAND_FIEF_UPGRADE_GOLD_COST,
  type AllianceGovernanceServerState,
  type AllianceProfessionSupportType,
  type CityLegionCommandType,
} from "@/domain/services/cheonha-nation-and-governance-policy";
import { soundEngine } from "../assets/sound-engine";

interface AllianceGovernanceAndNationPanelProps {
  readonly player: PlayerEntity;
  readonly allianceCities: ReadonlyArray<CityEntity>;
  readonly nationFounded: boolean;
}

/**
 * MOD-43: 동맹 건국 완전화(국도 천도 48h · S1 건국 축제 · 9국 상한) · 성주 임명 & 성지 군단 컨트롤 · 천호 봉읍 · 동맹원 직업 지원 3종
 */
export function AllianceGovernanceAndNationPanel({
  player,
  allianceCities,
  nationFounded,
}: AllianceGovernanceAndNationPanelProps) {
  const [govState, setGovState] = useState<AllianceGovernanceServerState>(() =>
    hydrateAllianceGovernanceState(player.allianceGovernance)
  );
  const [selectedCityId, setSelectedCityId] = useState<string>(() => allianceCities[0]?.id ?? "");
  const [governorInput, setGovernorInput] = useState<string>(() => player.nickname || "태수");
  const [squadInput, setSquadInput] = useState<string>("정예 1군단");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (player.allianceGovernance) {
      setGovState(hydrateAllianceGovernanceState(player.allianceGovernance));
    }
  }, [player.allianceGovernance]);

  useEffect(() => {
    if (!selectedCityId && allianceCities[0]?.id) {
      setSelectedCityId(allianceCities[0].id);
    }
  }, [allianceCities, selectedCityId]);

  const capitalEligibleCities = allianceCities.filter((c) => c.tier <= 2);
  const activeGovRecord = selectedCityId ? govState.governors[selectedCityId] ?? null : null;

  const handleRelocateCapital = (cityId: string) => {
    startTransition(async () => {
      const res = await relocateNationCapitalAction({ cityId });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleClaimFestival = () => {
    startTransition(async () => {
      const res = await claimNationFestivalRewardAction();
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleAppointGovernor = () => {
    if (!selectedCityId) return;
    startTransition(async () => {
      const res = await appointCityGovernorAction({
        cityId: selectedCityId,
        governorName: governorInput,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleLegionCommand = (command: CityLegionCommandType) => {
    if (!selectedCityId) return;
    startTransition(async () => {
      const res = await executeCityLegionCommandAction({
        cityId: selectedCityId,
        command,
        squadLabel: squadInput,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleUpgradeFief = () => {
    startTransition(async () => {
      const res = await upgradeThousandFiefAction();
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleProfessionSupport = (supportType: AllianceProfessionSupportType) => {
    startTransition(async () => {
      const res = await castAllianceProfessionSupportAction({ supportType });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setGovState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-amber-400/45 bg-[#121822]/95 p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 pb-2">
        <span className="flex items-center gap-1.5 text-xs font-black text-[#F0D395]">
          <Crown className="h-4 w-4 text-amber-300" />
          국도 천도 · S1 건국 축제 · 성주 군단 지휘 · 천호 봉읍 · 동맹원 직업 지원
        </span>
        <span className="rounded bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
          서버 건국 상한 {MAX_SERVER_NATIONS}국 · 국도 +{CAPITAL_CITY_BONUS_PCT}% (일반 +{NORMAL_CITY_BONUS_PCT}%)
        </span>
      </div>

      {feedback && (
        <div className="rounded border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1.5 text-[10.5px] text-emerald-200">
          {feedback}
        </div>
      )}

      {/* 1) 국도 천도(48h) & S1 건국 축제 & 천호 봉읍 */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-black text-amber-200">🏛️ 국도 지정·천도 (10레벨+ · 쿨 48h)</span>
            <span className="text-[10px] text-emerald-300">
              현재 국도: {govState.capitalCityName ?? "미지정"}
            </span>
          </div>
          {capitalEligibleCities.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {capitalEligibleCities.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={isPending || !nationFounded || govState.capitalCityId === c.id}
                  onClick={() => handleRelocateCapital(c.id)}
                  className="rounded border border-amber-400/50 bg-amber-950/40 px-2 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-900/55 disabled:opacity-40"
                >
                  {c.name} (T{c.tier}) 천도
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-slate-400">주부급(T1·T2) 성지를 점령하고 건국하면 천도할 수 있습니다.</p>
          )}
          <div className="flex items-center justify-between border-t border-[#465567]/40 pt-1.5">
            <span className="text-[10px] text-slate-300">
              🎉 S1 건국 축제: 동전 +{NATION_FESTIVAL_REWARDS.gold.toLocaleString()} · 구현령 +{NATION_FESTIVAL_REWARDS.tacticPoints}
            </span>
            <button
              type="button"
              disabled={isPending || !nationFounded || govState.nationFestivalClaimed}
              onClick={handleClaimFestival}
              className="tactics-btn-gold rounded-[2px] px-2.5 py-1 text-[10px] font-black disabled:opacity-40"
            >
              {govState.nationFestivalClaimed ? "수령 완료" : "축제 보상 수령"}
            </button>
          </div>
        </div>

        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-sky-200">
              <Building2 className="h-3.5 w-3.5" />
              천호 봉읍 (千戶 封邑) · 동맹원 직업 지원
            </span>
            <button
              type="button"
              disabled={isPending || govState.fiefTier === "THOUSAND_HOUSEHOLD"}
              onClick={handleUpgradeFief}
              className="rounded border border-sky-400/60 bg-sky-950/50 px-2 py-0.5 text-[10px] font-black text-sky-100 hover:bg-sky-900/60 disabled:opacity-45"
            >
              {govState.fiefTier === "THOUSAND_HOUSEHOLD"
                ? `천호 봉읍 활성 (+${THOUSAND_FIEF_BONUS_PCT}%)`
                : `천호 승격 (${THOUSAND_FIEF_UPGRADE_GOLD_COST.toLocaleString()}금)`}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                {
                  id: "QINGNANG_PILL",
                  label: "💊 청낭 단약",
                  sub: `가입 ${QINGNANG_GIFT_MIN_ALLIANCE_HOURS}h+`,
                },
                { id: "SIKONG_MINE", label: "⛏️ 병참 군둔", sub: "군량 +8,000" },
                { id: "SHENXING_STEALTH", label: "🥷 신행 은신", sub: "행군 은신" },
              ] as const
            ).map((s) => {
              const used = govState.dailySupportUsed.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={isPending || used}
                  onClick={() => handleProfessionSupport(s.id)}
                  className="rounded border border-[#465567]/60 bg-[#101722] p-1.5 text-left hover:border-emerald-400/60 disabled:opacity-45"
                >
                  <div className="font-bold text-[#FFF7E2]">{s.label}</div>
                  <div className="text-[9.5px] text-slate-400">{used ? "오늘 완료" : s.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2) 성주 임명 & 성지 군단 컨트롤 (편입/추방/해산/파견) */}
      <div className="space-y-2 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1 font-black text-emerald-300">
            <Users className="h-3.5 w-3.5" />
            성주 임명 & 성지 군단 컨트롤 (편입 · 추방 · 해산 · 파견)
          </span>
          {allianceCities.length > 0 && (
            <select
              value={selectedCityId}
              onChange={(e) => setSelectedCityId(e.target.value)}
              className="rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            >
              {allianceCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (T{c.tier})
                </option>
              ))}
            </select>
          )}
        </div>

        {allianceCities.length === 0 ? (
          <p className="text-[10px] text-slate-400">동맹이 성지를 점령하면 성주를 임명하고 위탁 군단을 지휘할 수 있습니다.</p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={governorInput}
                onChange={(e) => setGovernorInput(e.target.value)}
                placeholder="성주 이름"
                className="w-32 rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
              />
              <button
                type="button"
                disabled={isPending || !selectedCityId}
                onClick={handleAppointGovernor}
                className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-950/50 px-2.5 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-900/60 disabled:opacity-45"
              >
                <ShieldCheck className="h-3 w-3" /> 성주 임명
              </button>
              <span className="text-[10px] text-slate-300">
                현재 성주: <strong className="text-amber-200">{activeGovRecord?.governorName ?? "미임명"}</strong> ·
                편입 군단: <strong className="text-emerald-300">{activeGovRecord?.legionSquads.length ?? 0}/10부대</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={squadInput}
                onChange={(e) => setSquadInput(e.target.value)}
                placeholder="편입/추방 부대명"
                className="w-32 rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
              />
              {(
                [
                  { id: "ENLIST", label: "편입" },
                  { id: "DISMISS", label: "추방" },
                  { id: "DISBAND", label: "해산" },
                  { id: "DISPATCH", label: "전선 파견" },
                ] as const
              ).map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  disabled={isPending || !activeGovRecord}
                  onClick={() => handleLegionCommand(cmd.id)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-950/45 px-2.5 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" /> {cmd.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
