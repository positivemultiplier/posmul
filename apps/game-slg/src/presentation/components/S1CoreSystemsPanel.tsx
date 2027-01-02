"use client";

import { useEffect, useState, useTransition } from "react";
import { Clock, Flame, FlaskConical, Handshake, MapPinned, RefreshCw, ShieldAlert, Zap } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  changeS1ProfessionAction,
  engageDongZhuoForceAction,
  executeAllianceFederationAction,
  executeFastConscriptAction,
} from "@/app/actions/cheonha-mod45.actions";
import {
  brewOmizaPillAction,
  createSeasonWarbandAction,
  finalizePendingLandDevelopmentsAction,
  lockWarbandStartRegionAction,
  recordOuterFoodTileRaidAction,
} from "@/app/actions/cheonha-mod46.actions";
import {
  DAILY_OMIZA_BREW_LIMIT,
  hydrateS1FinishingState,
  OUTER_FOOD_RAID_PENALTY_PCT,
  RELOCATION_CLEAR_RADIUS_TILES,
  WARBAND_CREATE_GOLD_COST,
  WARBAND_CROSS_ZONE_MAX_MEMBERS,
  WARBAND_MAX_MEMBERS,
  type S1FinishingServerState,
} from "@/domain/services/cheonha-s1-finishing-policy";
import {
  DONGZHUO_TARGETS,
  evaluateCityLinkIronCost,
  hydrateS1CoreSystemsState,
  S1_MAX_PROFESSION_CHANGES,
  S1_PROFESSION_CATALOG,
  WEEKLY_DONGZHUO_MERIT_CAP,
  type DongZhuoTargetKind,
  type FastConscriptMethod,
  type S1CoreSystemsServerState,
  type S1ProfessionId,
} from "@/domain/services/cheonha-s1-core-systems-policy";
import { soundEngine } from "../assets/sound-engine";

interface S1CoreSystemsPanelProps {
  readonly player: PlayerEntity;
  readonly isAllianceLeader: boolean;
}

/**
 * MOD-45: S1 · 신규 S1 6대 핵심 시스템 실서버 패널
 * - 동맹 연합(48h 쿨 · 8h 전출) · 직업 변경(S1 최대 2회) · 빠른 징병 3종 · 신규 S1 동탁 부대(체력 0 · 주간 무훈 40k) · 성지 연결 정철
 */
export function S1CoreSystemsPanel({ player, isAllianceLeader }: S1CoreSystemsPanelProps) {
  const [state, setState] = useState<S1CoreSystemsServerState>(() =>
    hydrateS1CoreSystemsState(player.s1CoreSystems)
  );
  const [finishing, setFinishing] = useState<S1FinishingServerState>(() =>
    hydrateS1FinishingState(player.s1Finishing)
  );
  const [partnerName, setPartnerName] = useState<string>("관동 연합");
  const [transferName, setTransferName] = useState<string>("");
  const [selectedProf, setSelectedProf] = useState<S1ProfessionId>("QINGNANG");
  const [neutralHops, setNeutralHops] = useState<number>(1);
  const [raidTileKey, setRaidTileKey] = useState<string>("32,48");
  const [warbandName, setWarbandName] = useState<string>("천하결전 제1군단");
  const [startRegion, setStartRegion] = useState<string>("허창 · 중원");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (player.s1CoreSystems) {
      setState(hydrateS1CoreSystemsState(player.s1CoreSystems));
    }
  }, [player.s1CoreSystems]);

  useEffect(() => {
    if (player.s1Finishing) {
      setFinishing(hydrateS1FinishingState(player.s1Finishing));
    }
  }, [player.s1Finishing]);

  const linkPreview = evaluateCityLinkIronCost(neutralHops, false);

  const handleFederation = () => {
    startTransition(async () => {
      const res = await executeAllianceFederationAction({
        partnerAllianceName: partnerName,
        transferMemberName: transferName || undefined,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleChangeProfession = () => {
    startTransition(async () => {
      const res = await changeS1ProfessionAction({ targetProfessionId: selectedProf });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleFastConscript = (method: FastConscriptMethod) => {
    startTransition(async () => {
      const res = await executeFastConscriptAction({ method });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleDongZhuo = (targetKind: DongZhuoTargetKind) => {
    startTransition(async () => {
      const res = await engageDongZhuoForceAction({ targetKind });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleFinalizeLandDevs = () => {
    startTransition(async () => {
      const res = await finalizePendingLandDevelopmentsAction();
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setFinishing(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleBrewOmiza = () => {
    startTransition(async () => {
      const res = await brewOmizaPillAction();
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setFinishing(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleRecordOuterRaid = () => {
    startTransition(async () => {
      const res = await recordOuterFoodTileRaidAction({ tileKey: raidTileKey });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setFinishing(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleCreateWarband = () => {
    startTransition(async () => {
      const res = await createSeasonWarbandAction({ warbandName });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playFanfare(false);
      setFinishing(res.data.state);
      setFeedback(res.data.note);
    });
  };

  const handleLockRegion = () => {
    startTransition(async () => {
      const res = await lockWarbandStartRegionAction({ regionName: startRegion });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      soundEngine.playClick();
      setFinishing(res.data.state);
      setFeedback(res.data.note);
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-rose-400/40 bg-[#121721]/95 p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-400/20 pb-2">
        <span className="flex items-center gap-1.5 text-xs font-black text-[#F0D395]">
          <Flame className="h-4 w-4 text-rose-400" />
          S1 · 신규 S1 핵심 작전 (동탁 부대 · 동맹 연합 · 직업 변경 · 빠른 징병 · 성지 연결)
        </span>
        <span className="rounded bg-rose-950/50 px-2 py-0.5 text-[10px] font-bold text-rose-200">
          동탁 주간 무훈 {state.weeklyDongZhuoMerit.toLocaleString()}/{WEEKLY_DONGZHUO_MERIT_CAP.toLocaleString()}
        </span>
      </div>

      {feedback && (
        <div className="rounded border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1.5 text-[10.5px] text-emerald-200">
          {feedback}
        </div>
      )}

      {/* 1) 신규 S1 동탁 부대 (체력 0 · 주간 무훈 40,000 상한) */}
      <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="font-black text-rose-300">⚔️ 신규 S1 제3세력 동탁 부대 토벌 (체력 소모 0)</span>
          <span className="text-[10px] text-slate-300">누적 격파 {state.dongZhuoBattlesWon}회</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {DONGZHUO_TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={isPending}
              onClick={() => handleDongZhuo(t.id)}
              className="rounded border border-rose-400/40 bg-[#101621] p-1.5 text-left hover:border-rose-300 disabled:opacity-45"
            >
              <div className="font-bold text-[#FFF7E2]">{t.name}</div>
              <div className="text-[9.5px] text-amber-300">무훈 +{t.meritReward.toLocaleString()}</div>
              <div className="text-[9px] text-slate-400">{t.behaviorRule}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 2) 빠른 징병 3대 방식 */}
      <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 font-black text-emerald-300">
            <Zap className="h-3.5 w-3.5" /> 빠른 징병 3대 방식 (누적 충원 {state.fastConscriptTotalTroops.toLocaleString()}명)
          </span>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {(
            [
              { id: "INNER_BARRACKS", label: "내성 징병소 (군량 -18,000)", gain: "+1,200명" },
              { id: "ALLIANCE_CITY", label: "동맹 성지 보급 + 예비병", gain: "+1,500명" },
              { id: "ALLIANCE_CAMP_TENT", label: "동맹 주둔지 막사(공급 범위)", gain: "+1,500명" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={isPending}
              onClick={() => handleFastConscript(m.id)}
              className="rounded border border-emerald-400/45 bg-emerald-950/30 p-2 text-left hover:bg-emerald-900/45 disabled:opacity-45"
            >
              <div className="font-bold text-emerald-100">{m.label}</div>
              <div className="text-[10px] text-amber-200">{m.gain} 즉시 충원</div>
            </button>
          ))}
        </div>
      </div>

      {/* 3) 동맹 연합 & 직업 변경(S1 최대 2회) & 성지 연결 */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-amber-200">
              <Handshake className="h-3.5 w-3.5" /> 동맹 연합 (맹주 전용 · 48h 쿨 · 손실 0%)
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            <input
              type="text"
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="연합 대상 동맹"
              className="w-28 rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            />
            <input
              type="text"
              value={transferName}
              onChange={(e) => setTransferName(e.target.value)}
              placeholder="전출 멤버(8h 후)"
              className="w-28 rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            />
            <button
              type="button"
              disabled={isPending || !isAllianceLeader}
              onClick={handleFederation}
              className="tactics-btn-gold rounded-[2px] px-2.5 py-1 text-[10px] font-black disabled:opacity-40"
            >
              연합 체결
            </button>
          </div>
          <p className="text-[9.5px] text-slate-400">
            현재 연합: <strong className="text-amber-200">{state.federationPartnerName ?? "없음"}</strong> ·
            탈퇴 시 동맹 점수 50% 차감(원 동맹 재가입 시 복구 · 최대 3동맹 기록)
          </p>
        </div>

        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-sky-200">
              <RefreshCw className="h-3.5 w-3.5" /> 직업 변경 ({state.professionChangesUsed}/{S1_MAX_PROFESSION_CHANGES}회)
            </span>
            <span className="text-[10px] text-slate-300">현재: {player.professionId ?? "미선택"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={selectedProf}
              onChange={(e) => setSelectedProf(e.target.value as S1ProfessionId)}
              className="rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            >
              {S1_PROFESSION_CATALOG.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isPending || state.professionChangesUsed >= S1_MAX_PROFESSION_CHANGES}
              onClick={handleChangeProfession}
              className="rounded border border-sky-400/60 bg-sky-950/50 px-2.5 py-1 text-[10px] font-black text-sky-100 hover:bg-sky-900/60 disabled:opacity-40"
            >
              직업 변경 실행
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#465567]/40 pt-1.5 text-[9.5px] text-slate-300">
            <span className="shrink-0 whitespace-nowrap">성지 연결 경유 중립성지:</span>
            <select
              value={neutralHops}
              onChange={(e) => setNeutralHops(Number(e.target.value))}
              className="shrink-0 rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[9.5px] text-white"
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}곳 경유
                </option>
              ))}
            </select>
            <span className="text-amber-300">{linkPreview.note}</span>
          </div>
        </div>
      </div>

      {/* 4) MOD-46 S1 마무리 4대 디테일 (토지 5분 타이머 · 오미자 등급 · 성 밖 군량지 약탈 · S1→S2 이전/매칭) */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5 rounded border border-emerald-400/40 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-emerald-300">
              <Clock className="h-3.5 w-3.5" /> 토지 개발 5분 대기열 ({finishing.pendingLandDevs.length}건)
            </span>
            <button
              type="button"
              disabled={isPending || finishing.pendingLandDevs.length === 0}
              onClick={handleFinalizeLandDevs}
              className="rounded border border-emerald-400/60 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-black text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
            >
              완료 건 일괄 승급
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#465567]/40 pt-1.5">
            <span className="flex items-center gap-1 font-bold text-teal-200">
              <FlaskConical className="h-3.5 w-3.5" /> 오미자 조제 ({finishing.dailyOmizaBrewed}/{DAILY_OMIZA_BREW_LIMIT})
            </span>
            <span className="text-[9.5px] text-slate-300">
              일반(+30): <strong className="text-white">{finishing.normalOmizaStock}</strong> · 정품(+60):{" "}
              <strong className="text-amber-300">{finishing.fineOmizaStock}</strong>
            </span>
            <button
              type="button"
              disabled={isPending || finishing.dailyOmizaBrewed >= DAILY_OMIZA_BREW_LIMIT}
              onClick={handleBrewOmiza}
              className="rounded border border-teal-400/60 bg-teal-950/50 px-2 py-0.5 text-[10px] font-black text-teal-100 hover:bg-teal-900/60 disabled:opacity-40"
            >
              오미자 조제
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#465567]/40 pt-1.5">
            <span className="flex items-center gap-1 font-bold text-rose-200">
              <ShieldAlert className="h-3.5 w-3.5" /> 성 밖 군량지 약탈 ({finishing.raidedFoodTiles.length}곳 -{OUTER_FOOD_RAID_PENALTY_PCT}%·60분)
            </span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={raidTileKey}
                onChange={(e) => setRaidTileKey(e.target.value)}
                placeholder="q,r"
                className="w-16 rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[9.5px] text-white"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={handleRecordOuterRaid}
                className="rounded border border-rose-400/50 bg-rose-950/40 px-2 py-0.5 text-[9.5px] font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-40"
              >
                약탈 기록
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-1.5 rounded border border-indigo-400/40 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-indigo-200">
              <MapPinned className="h-3.5 w-3.5" /> S1→S2 이전 · 경기 구역 매칭
            </span>
            <span className="text-[9.5px] text-slate-300">
              이전 조건: 동맹 성지 · 반경 {RELOCATION_CLEAR_RADIUS_TILES}칸 · 30분
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <input
              type="text"
              value={warbandName}
              onChange={(e) => setWarbandName(e.target.value)}
              placeholder="전투부대명"
              className="w-28 rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            />
            <button
              type="button"
              disabled={isPending || Boolean(finishing.warband.warbandId)}
              onClick={handleCreateWarband}
              className="tactics-btn-gold rounded-[2px] px-2 py-1 text-[10px] font-black disabled:opacity-40"
            >
              부대 창설 ({WARBAND_CREATE_GOLD_COST}황금)
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <select
              value={startRegion}
              onChange={(e) => setStartRegion(e.target.value)}
              className="rounded border border-[#465567] bg-[#101722] px-2 py-1 text-[10px] text-white"
            >
              {["허창 · 중원", "낙양 · 사례", "건업 · 강동", "성도 · 파촉", "업성 · 하북"].map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isPending || !finishing.warband.isCaptain}
              onClick={handleLockRegion}
              className="rounded border border-indigo-400/60 bg-indigo-950/50 px-2 py-1 text-[10px] font-black text-indigo-100 hover:bg-indigo-900/60 disabled:opacity-40"
            >
              대장 지역 선점
            </button>
          </div>
          <p className="text-[9.5px] text-slate-400">
            전투부대: <strong className="text-amber-200">{finishing.warband.warbandName ?? "미소속"}</strong> (정원{" "}
            {finishing.warband.memberCount}/{WARBAND_MAX_MEMBERS} · 기타구역 {finishing.warband.crossZoneMemberCount}/
            {WARBAND_CROSS_ZONE_MAX_MEMBERS}) · 선점 지역:{" "}
            <strong className="text-indigo-200">{finishing.warband.lockedRegionName ?? "미정"}</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
