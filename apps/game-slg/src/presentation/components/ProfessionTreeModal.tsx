"use client";

import { useEffect, useState } from "react";
import { Award, Briefcase, CheckCircle2, Clock, Lock, ShieldCheck, Sparkles, X } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  getRoleChangeRemainingSeconds,
  MAX_PROFESSION_TIER,
  PROFESSION_OVERLAP_RULES,
  PROFESSION_ROLE_TREES,
  ROLE_CHANGE_COOLDOWN_SECONDS,
  type ProfessionTierLevels,
} from "@/domain/services/profession-tree-policy";
import {
  getSeasonFactionSpec,
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import { soundEngine } from "../assets/sound-engine";

interface ProfessionTreeModalProps {
  readonly player: PlayerEntity | null;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly professionTiers: ProfessionTierLevels;
  readonly roleLastChangedAtMs: number | null;
  readonly onChangeRole: (roleId: SeasonRoleId) => void;
  readonly onUpgradeTier: (roleId: SeasonRoleId) => void;
  readonly onOpenLounge?: () => void;
  readonly onOpenRanking?: () => void;
  readonly onClose: () => void;
}

/**
 * C-9 · C-10 · C-11: 직업 화면 (라운지 역할 4종의 전문화 트리 · 새 직업 6종 생성 금지)
 * - 주력 · 공병 · 운송 · 수비 4종 전문화 3단계 수치 명시
 * - 무과금 역할 우대(공병·운송 ×1.5)와 구독 혜택 겹침 규칙 명시
 * - 쿨다운 적용 역할 변경 → 라운지·랭킹·직업 화면 단일 출처 동기화
 */
export function ProfessionTreeModal({
  player,
  loungeSelection,
  professionTiers,
  roleLastChangedAtMs,
  onChangeRole,
  onUpgradeTier,
  onOpenLounge,
  onOpenRanking,
  onClose,
}: ProfessionTreeModalProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentRoleId: SeasonRoleId = loungeSelection?.roleId ?? "VANGUARD";
  const currentRoleSpec = getSeasonRoleSpec(currentRoleId);
  const currentFactionSpec = loungeSelection ? getSeasonFactionSpec(loungeSelection.factionId) : null;
  const cooldownRemSec = getRoleChangeRemainingSeconds(roleLastChangedAtMs, nowMs);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 헤더 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#F0D395]" />
            <div>
              <h2 className="text-sm font-black tracking-wide text-[#FFF7E2]">
                직업 전문화 트리 · 시즌 역할 4종 (주력 · 공병 · 운송 · 수비)
              </h2>
              <p className="text-[11px] text-[#AEB9C6]">
                라운지 선택 역할과 100% 연동 · 역할 변경 시 라운지·랭킹·직업 화면이 동시에 갱신됩니다
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenRanking && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenRanking();
                }}
                className="rounded border border-amber-400/45 bg-amber-950/50 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/60"
              >
                랭킹 반영 확인
              </button>
            )}
            {onOpenLounge && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenLounge();
                }}
                className="rounded border border-sky-400/45 bg-sky-950/50 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/60"
              >
                라운지 보기
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
          {/* 현재 활성 역할 + 변경 쿨다운 상태바 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-[#DFC186]/50 bg-[#141A24] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#DFC186] px-2 py-0.5 text-[10.5px] font-black text-ink-950">
                현재 라운지 역할
              </span>
              <strong className="text-sm text-[#FFF7E2]">
                {currentFactionSpec ? `${currentFactionSpec.shortName} · ` : ""}
                {currentRoleSpec.name} (전문화 {professionTiers[currentRoleId] ?? 1}단계)
              </strong>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-black ${
                  currentRoleSpec.f2pBoosted
                    ? "border-emerald-400/60 bg-emerald-950/65 text-emerald-200"
                    : "border-amber-400/50 bg-amber-950/55 text-amber-200"
                }`}
              >
                {currentRoleSpec.badgeLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <Clock className="h-3.5 w-3.5 text-sky-300" />
              {cooldownRemSec > 0 ? (
                <span className="font-mono font-bold text-amber-300">
                  역할 변경 쿨다운 {cooldownRemSec}초 남음
                </span>
              ) : (
                <span className="font-bold text-emerald-300">
                  역할 변경 가능 (변경 후 {ROLE_CHANGE_COOLDOWN_SECONDS}초 쿨다운)
                </span>
              )}
            </div>
          </div>

          {/* 4종 역할 전문화 트리 그리드 */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {PROFESSION_ROLE_TREES.map((tree) => {
              const isActive = tree.roleId === currentRoleId;
              const curTier = professionTiers[tree.roleId] ?? 1;
              const nextNode =
                curTier < MAX_PROFESSION_TIER
                  ? tree.nodes.find((n) => n.tier === curTier + 1) ?? null
                  : null;
              const canAffordNext =
                !nextNode ||
                !player ||
                (player.resources.wood >= nextNode.upgradeWoodCost &&
                  player.resources.iron >= nextNode.upgradeIronCost);

              return (
                <div
                  key={tree.roleId}
                  className={`flex flex-col justify-between rounded-[3px] border p-3.5 transition ${
                    isActive
                      ? "border-[#FACC15] bg-[#1D2430] shadow-[0_0_20px_rgba(250,204,21,0.16)]"
                      : "border-[#3C4B5E]/70 bg-[#131922]"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Award
                          className={`h-4 w-4 ${isActive ? "text-[#FACC15]" : "text-slate-400"}`}
                        />
                        <h3 className="text-sm font-black text-[#FFF7E2]">{tree.name} 전문화</h3>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${
                            tree.f2pBoosted
                              ? "border-emerald-400/60 bg-emerald-950/70 text-emerald-200"
                              : "border-slate-500/50 bg-slate-900 text-slate-200"
                          }`}
                        >
                          {tree.rankingBadge}
                        </span>
                      </div>
                      <span className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#DFC186]">
                        {!isActive && (
                          <span className="inline-flex items-center gap-0.5 rounded border border-slate-600 bg-slate-900 px-1.5 py-px font-sans text-[9.5px] text-slate-300">
                            <Lock className="h-2.5 w-2.5" /> 비활성 유지
                          </span>
                        )}
                        {curTier} / {MAX_PROFESSION_TIER}단계
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#AEB9C6]">{tree.headline}</p>

                    {/* 1~3단계 전문화 트리 노드 */}
                    <div className="mt-2.5 space-y-1.5">
                      {tree.nodes.map((node) => {
                        const unlocked = node.tier <= curTier;
                        return (
                          <div
                            key={node.tier}
                            className={`rounded border px-2.5 py-1.5 text-[11px] ${
                              unlocked
                                ? "border-emerald-400/50 bg-emerald-950/35 text-emerald-100"
                                : "border-slate-700/70 bg-slate-900/55 text-slate-400"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1 font-bold">
                                {unlocked ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 text-slate-500" />
                                )}
                                {node.title}
                              </span>
                              {!unlocked && (
                                <span className="font-mono text-[10px] text-amber-200">
                                  목 {node.upgradeWoodCost} · 철 {node.upgradeIronCost}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[10.5px] leading-snug">{node.effectLabel}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 하단 액션 버튼 */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#324052]/60 pt-2.5">
                    <button
                      type="button"
                      disabled={isActive || cooldownRemSec > 0}
                      onClick={() => {
                        soundEngine.playClick();
                        onChangeRole(tree.roleId);
                      }}
                      className={`rounded px-3 py-1.5 text-[11px] font-black transition disabled:opacity-45 ${
                        isActive
                          ? "border border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
                          : "tactics-btn-gold"
                      }`}
                    >
                      {isActive
                        ? "현재 적용 중"
                        : cooldownRemSec > 0
                          ? `변경 대기 (${cooldownRemSec}초)`
                          : `[${tree.name}] 역할로 변경`}
                    </button>

                    {nextNode ? (
                      <button
                        type="button"
                        disabled={!isActive || !canAffordNext}
                        onClick={() => {
                          if (!isActive) return;
                          soundEngine.playClick();
                          onUpgradeTier(tree.roleId);
                        }}
                        className="rounded border border-sky-400/55 bg-sky-950/65 px-3 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-900/75 disabled:opacity-45"
                      >
                        {!isActive ? (
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3" /> 역할 변경 후 승급 가능
                          </span>
                        ) : (
                          `${nextNode.tier}단계 승급 (목 ${nextNode.upgradeWoodCost} · 철 ${nextNode.upgradeIronCost})`
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-300">
                        {isActive ? "최고 단계 완료" : "최고 단계 보유 (비활성)"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* C-10: 무과금 역할 우대(×1.5)와 구독 혜택 겹침 규칙 명시 */}
          <div className="rounded-[3px] border border-emerald-400/40 bg-emerald-950/25 p-3 text-[11px] text-emerald-100">
            <div className="flex items-center gap-1.5 font-black text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              무과금 역할 우대(공병·운송 ×1.5) × 구독 혜택 겹침 규칙 (공정 상한 정본)
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[10.5px] text-emerald-100/90">
              {PROFESSION_OVERLAP_RULES.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
