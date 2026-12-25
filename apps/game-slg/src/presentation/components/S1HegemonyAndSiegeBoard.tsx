"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Crown, Shield, Swords } from "lucide-react";
import {
  evaluateSeasonHegemonyOutcome,
  OFFICIAL_S1_CITY_REWARDS,
  OFFICIAL_SIEGE_RULES,
} from "@/domain/services/cheongyeol-siege-hegemony";
import { soundEngine } from "../assets/sound-engine";

interface S1HegemonyAndSiegeBoardProps {
  readonly allianceServerRank?: number;
  readonly capturedCapitalQuota?: number;
  readonly playerRankInAlliance?: number;
}

/**
 * 《삼국지: 천하결전》 공식 S1 성지 15종 패업표 · 2단계 공성 규칙 · 패업 vs 축록 실시간 결산 보드
 */
export function S1HegemonyAndSiegeBoard({
  allianceServerRank = 1,
  capturedCapitalQuota = 10,
  playerRankInAlliance = 1,
}: S1HegemonyAndSiegeBoardProps) {
  const [showTable, setShowTable] = useState(false);
  const settlement = evaluateSeasonHegemonyOutcome({
    allianceServerRank,
    capturedCapitalQuota,
    playerRankInAlliance,
  });

  return (
    <div className="space-y-2 rounded-[3px] border border-[#BDA06E]/55 bg-[#141B24]/95 p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Crown className="h-4 w-4 text-amber-300" />
          <span className="font-black text-[#FFF2CF]">
            예상 시즌 결산: {settlement.tierLabel}
          </span>
          <span className="rounded bg-amber-950/85 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
            팩 {settlement.freePackPulls}회 · 명망 {settlement.fameReward.toLocaleString()} · 황금{" "}
            {settlement.goldReward.toLocaleString()}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowTable((v) => !v);
          }}
          className="flex items-center gap-1 rounded border border-[#BDA06E]/55 bg-[#231D13] px-2 py-0.5 text-[10px] font-bold text-[#F3D89A] hover:bg-[#312819]"
        >
          <span>S1 성지 15종 패업표</span>
          {showTable ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      <p className="text-[10.5px] text-slate-300">{settlement.reason}</p>

      {/* 공식 동맹 공성 2단계 핵심 규칙 요약 */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <div className="flex items-start gap-1.5 rounded border border-sky-400/35 bg-sky-950/35 px-2 py-1.5 text-[10px] text-sky-100">
          <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>
            <strong>주력 → 철거 2단계 공성:</strong> 주력 부대가 수비군 소멸 후 철거 부대·천공(내구 +
            {OFFICIAL_SIEGE_RULES.engineerSiegeDurabilityBonusPct}%) 일제 타격
          </span>
        </div>
        <div className="flex items-start gap-1.5 rounded border border-amber-400/35 bg-amber-950/35 px-2 py-1.5 text-[10px] text-amber-100">
          <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>
            <strong>공성 주둔지 최대 {OFFICIAL_SIEGE_RULES.maxActiveSiegeCampsPerAlliance}개:</strong> 예약
            공성 ≥{OFFICIAL_SIEGE_RULES.minScheduledSiegeCountdownMinutes}분 · 실패 시{" "}
            {OFFICIAL_SIEGE_RULES.failedSiegeDurabilityRecoveryMinutes}분 후 내구도 복구
          </span>
        </div>
      </div>

      {showTable && (
        <div className="max-h-56 overflow-y-auto rounded border border-white/10 bg-[#0F141B]">
          <table className="w-full text-left text-[10px]">
            <thead className="sticky top-0 bg-[#1B2430] text-[#E8CFA0]">
              <tr>
                <th className="px-2 py-1">단계</th>
                <th className="px-2 py-1">성지</th>
                <th className="px-2 py-1 text-right">패업점수</th>
                <th className="px-2 py-1 text-right">정원</th>
                <th className="px-2 py-1 text-right">동맹상한</th>
                <th className="px-2 py-1 text-right">첫 점령 동전/책자</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {OFFICIAL_S1_CITY_REWARDS.map((c) => (
                <tr key={c.id} className={c.level === 20 ? "bg-amber-950/40 font-bold text-amber-200" : ""}>
                  <td className="px-2 py-1 text-slate-400">{c.stageLabel}</td>
                  <td className="px-2 py-1">
                    {c.cityType} Lv.{c.level}
                  </td>
                  <td className="px-2 py-1 text-right font-mono">
                    {c.hegemonyScore > 0 ? `+${c.hegemonyScore}` : "-"}
                  </td>
                  <td className="px-2 py-1 text-right font-mono">
                    {c.hegemonyQuota > 0 ? `+${c.hegemonyQuota}` : "-"}
                  </td>
                  <td className="px-2 py-1 text-right font-mono">+{c.allianceMemberCapBonus}</td>
                  <td className="px-2 py-1 text-right font-mono">
                    {(c.firstCaptureCopper / 10_000).toFixed(1)}만 / {c.firstCaptureBooks}권
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
