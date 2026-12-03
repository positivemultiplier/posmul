"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  RefreshCw,
  Sparkles,
  Sprout,
  Target,
  Trees,
  Wand2,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import {
  IsometricGardenStage,
  type HarvestBurstEvent,
} from "@/components/garden/IsometricGardenStage";
import { useProGarden } from "@/lib/pro-garden-store";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { computeForgettingCurveReminders } from "@/lib/forgetting-curve";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { getSavedPersonaMode } from "@/lib/pro-workspace-store";
import { getHealingRoomUrl, getPredictionMarketUrl } from "@/lib/posmul-urls";
import {
  computeCompletedBingoLines,
  computeTreeStageProgress,
  evaluateSelfCalibration,
  isCellHarvested,
} from "@/domain/garden/garden-rules";
import { CROP_META_MAP } from "@/domain/garden/types";

export function GardenHomeView() {
  const router = useRouter();
  const { profile } = useStudyAuth();
  const {
    activeTree,
    archivedTrees,
    activeProject,
    units,
    dailyField,
    lastNotice,
    clearNotice,
    harvestCell,
    carryoverCell,
    plantUnitInCell,
    autoFillFieldWithWeeds,
    syncFieldFromStudyPlan,
    setSelfPrediction,
    claimSelfCalibrationBonus,
    archiveActiveTreeToForest,
  } = useProGarden();
  const { todayISO, subjects, todos, roundsByTopic, matrixLogs } = useStudyCurriculum();

  const [selectedCellIdx, setSelectedCellIdx] = useState<number | null>(0);
  const [isBusy, setIsBusy] = useState(false);
  const [harvestBurst, setHarvestBurst] = useState<HarvestBurstEvent | null>(null);

  // 기존 현직 소장 모드 저장 유저는 /pro 자동 진입 유지
  useEffect(() => {
    if (getSavedPersonaMode() === "pro") {
      router.replace("/pro");
    }
  }, [router]);

  const stageProgress = useMemo(
    () => computeTreeStageProgress(activeTree.totalNutrients),
    [activeTree.totalNutrients]
  );
  const bingoStats = useMemo(() => computeCompletedBingoLines(dailyField), [dailyField]);
  const calibration = useMemo(() => evaluateSelfCalibration(dailyField), [dailyField]);
  const selectedCell =
    selectedCellIdx !== null ? dailyField.cells[selectedCellIdx] ?? null : null;

  const unplantedUnits = useMemo(() => {
    const plantedIds = new Set(
      dailyField.cells.map((c) => c.studyUnitId).filter(Boolean)
    );
    return units.filter((u) => !plantedIds.has(u.id));
  }, [dailyField.cells, units]);

  const cropMeta = CROP_META_MAP[activeTree.species];

  const handleHarvest = async (exceededGoal: boolean) => {
    if (selectedCellIdx === null || isBusy) return;
    setIsBusy(true);
    try {
      await harvestCell(selectedCellIdx, { exceededGoal });
      setHarvestBurst({
        cellIndex: selectedCellIdx,
        label: exceededGoal ? "황금 사과 수확! +35 양분" : "사과 수확! +20 양분",
        isGolden: exceededGoal,
        key: Date.now(),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncFromRealPlanner = () => {
    const todayItems = todos
      .filter((t) => t.dueDate === todayISO)
      .slice(0, 6)
      .map((t) => ({
        title: t.subjectTitle ? `[${t.subjectTitle}] ${t.title}` : t.title,
        isWeed: false,
        completed: t.completed,
      }));
    const forgetting = computeForgettingCurveReminders({
      todayISO,
      subjects,
      roundsByTopic,
      matrixLogs,
      maxItems: 3,
    });
    const weedItems = forgetting.urgentItems.map((item) => ({
      title: `${item.subject.shortTitle} · ${item.topic.title}`,
      isWeed: true,
      completed: false,
    }));
    const merged = [...weedItems, ...todayItems].slice(0, 9);
    if (merged.length > 0) {
      syncFieldFromStudyPlan(merged);
    } else {
      autoFillFieldWithWeeds();
    }
  };

  return (
    <MobileAppShell>
      <div className="px-3.5 pt-3 pb-6 space-y-3.5">
        {/* 슬로건 & 거목 진화 요약 헤더 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-emerald-400 font-medium">
                내일 AI로 지구가 멸망해도, 오늘 나는 나의 사과나무를 심는다
              </p>
              <h1 className="text-[15px] font-bold tracking-tight truncate mt-0.5">
                {activeTree.title}
              </h1>
              <p className="text-[11px] text-[var(--hp-text-2)] mt-0.5">
                {cropMeta.categoryLabel} · {stageProgress.stageLabel} (누적 양분{" "}
                {activeTree.totalNutrients})
              </p>
            </div>
            <a
              href={getPredictionMarketUrl()}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-semibold flex items-center gap-1 hover:bg-amber-500/25 transition"
            >
              <span>{profile.pmpBalance.toLocaleString()} PMP</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--hp-text-2)]">
              <span>
                가지 {activeTree.branchCount} · 열매 {activeTree.fruitCount} (황금{" "}
                {activeTree.goldenFruitCount})
              </span>
              <span>
                {stageProgress.nextThreshold
                  ? `다음 진화까지 ${Math.max(0, stageProgress.nextThreshold - activeTree.totalNutrients)} 양분`
                  : "최종 거목 달성"}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--hp-bg)] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-500"
                style={{ width: `${stageProgress.progressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* 액션 알림 배너 */}
        {lastNotice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-emerald-300">{lastNotice.message}</p>
              {lastNotice.pmpMessage && (
                <p className="text-[11px] text-[var(--hp-text-2)]">{lastNotice.pmpMessage}</p>
              )}
            </div>
            <button
              type="button"
              onClick={clearNotice}
              className="text-[11px] text-[var(--hp-text-3)] hover:text-[var(--hp-text)] shrink-0"
            >
              닫기
            </button>
          </div>
        )}

        {/* 2.5D 아이소메트릭 정원 캔버스 (근경 3x3 밭 + 중경 거목 + 원경 힐링룸 오두막) */}
        <IsometricGardenStage
          tree={activeTree}
          field={dailyField}
          selectedCellIndex={selectedCellIdx}
          onlineNeighborsCount={12}
          harvestBurst={harvestBurst}
          onSelectCell={(idx) => setSelectedCellIdx(idx)}
          onClickHealingCabin={() => {
            window.open(getHealingRoomUrl(), "_blank", "noopener,noreferrer");
          }}
          onClickMailbox={() => {
            window.open(getPredictionMarketUrl(), "_blank", "noopener,noreferrer");
          }}
        />

        {/* 오늘 실전 플래너 투두 & 망각곡선 잡초 밭 원클릭 동기화 바 */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[11px]">
          <span className="text-[var(--hp-text-2)] truncate">
            실제 플래너 오늘 할 일·망각 잡초를 3×3 밭에 바로 심을 수 있어요
          </span>
          <button
            type="button"
            onClick={handleSyncFromRealPlanner}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-semibold flex items-center gap-1 hover:bg-emerald-500/25 transition"
          >
            <RefreshCw className="w-3 h-3" />
            <span>플래너 동기화</span>
          </button>
        </div>

        {/* 선택된 밭 타일 인터랙션 카드 */}
        {selectedCell && (
          <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] font-bold flex items-center justify-center shrink-0">
                  {selectedCell.index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {selectedCell.status === "EMPTY"
                      ? "비어 있는 새 흙 타일"
                      : selectedCell.title}
                  </p>
                  <p className="text-[11px] text-[var(--hp-text-2)]">
                    {selectedCell.cellType === "WEED_REVIEW"
                      ? "취약(★/X) · 망각곡선 잡초 복습 (황금 열매 보너스)"
                      : selectedCell.cellType === "CARRYOVER"
                        ? "어제 이월된 작물 (오늘 수확 시 가뭄 회복)"
                        : "오늘의 밭 작물"}
                  </p>
                </div>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[var(--hp-text-2)] shrink-0">
                빙고 {bingoStats.count}줄 · {bingoStats.harvestedCount}/{dailyField.cells.length}
              </span>
            </div>

            {selectedCell.status === "EMPTY" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--hp-text-2)]">
                    심을 단원을 선택하거나 잡초를 자동 배치하세요
                  </span>
                  <button
                    type="button"
                    onClick={autoFillFieldWithWeeds}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" />
                    잡초 우선 자동 배치
                  </button>
                </div>
                {unplantedUnits.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {unplantedUnits.slice(0, 4).map((unit) => (
                      <button
                        key={unit.id}
                        type="button"
                        onClick={() => plantUnitInCell(selectedCell.index, unit.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-emerald-400/50 text-[11px] text-left truncate max-w-full transition"
                      >
                        + {unit.title}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Link
                    href="/planner"
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium"
                  >
                    <Sprout className="w-3.5 h-3.5" />
                    플래너에서 새 목차/씨앗 추가하기
                  </Link>
                )}
              </div>
            ) : isCellHarvested(selectedCell) ? (
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  {selectedCell.status === "GOLDEN_HARVESTED"
                    ? "황금 열매 수확 완료!"
                    : "오늘 수확을 완료했습니다."}
                </span>
                <Link href="/ai-gardener" className="text-[11px] underline text-amber-300">
                  고급 거름 회고 ↗
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleHarvest(false)}
                  className="py-2 px-3 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-400 transition disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  1회독 완료 · 수확
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleHarvest(true)}
                  className="py-2 px-3 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-amber-300 transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  초과달성 · 황금수확
                </button>
                <Link
                  href={`/study-room?cell=${selectedCell.index}`}
                  className="py-2 px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-medium flex items-center justify-center gap-1.5 hover:border-sky-400/50 transition"
                >
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  스터디룸 집중 시작
                </Link>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => carryoverCell(selectedCell.index)}
                    className="flex-1 py-2 px-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] text-[var(--hp-text-2)] flex items-center justify-center gap-1 hover:text-[var(--hp-text)] transition"
                  >
                    <Droplets className="w-3.5 h-3.5 text-sky-400" />
                    내일 이월
                  </button>
                  {selectedCell.cellType === "WEED_REVIEW" &&
                    activeProject.category === "EXAM_REVIEW" && (
                      <Link
                        href="/study/ox"
                        className="px-2.5 py-2 rounded-xl bg-orange-500/15 border border-orange-400/35 text-orange-300 text-[11px] font-semibold flex items-center justify-center"
                      >
                        O/X
                      </Link>
                    )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 아침 자기 예측(Self-Calibration) 메타인지 카드 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Target className="w-4 h-4 text-amber-400" />
              <h2 className="text-xs font-bold">오늘의 자기 예측 (Self-Calibration)</h2>
            </div>
            <span className="text-[11px] text-[var(--hp-text-2)]">
              예측과 수확이 일치하면 +25 PMP
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
              const active = dailyField.selfPredictedCount === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelfPrediction(num)}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold transition border ${
                    active
                      ? "bg-amber-400 text-slate-950 border-amber-300"
                      : "bg-[var(--hp-bg)] text-[var(--hp-text-2)] border-[var(--hp-border)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  {num}
                </button>
              );
            })}
            {calibration.canClaimBonus && (
              <button
                type="button"
                onClick={() => void claimSelfCalibrationBonus()}
                className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1"
              >
                <Flame className="w-3.5 h-3.5" />
                적중 보상 받기
              </button>
            )}
          </div>
        </section>

        {/* 나의 숲(거목 명예의 전당) 이관 & 1호 버티컬 빠른 연결 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Trees className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                나의 숲 (완주 거목 {archivedTrees.length}그루)
              </p>
              <p className="text-[11px] text-[var(--hp-text-2)] truncate">
                Stage 4 거목 달성 또는 완주 시 영구 이관 가능
              </p>
            </div>
          </div>
          {activeTree.stage === 4 ? (
            <button
              type="button"
              onClick={archiveActiveTreeToForest}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold shrink-0 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              숲에 이관
            </button>
          ) : (
            <Link
              href="/planner"
              className="px-3 py-1.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-medium shrink-0"
            >
              밭 관리 →
            </Link>
          )}
        </section>
      </div>
    </MobileAppShell>
  );
}
