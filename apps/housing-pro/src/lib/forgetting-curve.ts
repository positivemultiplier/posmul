import {
  diffDaysISO,
  type MatrixCellLog,
  type StudySubjectNode,
  type StudyTopicNode,
  type TopicRoundRecord,
} from "@/data/study-textbooks";

export type ForgettingUrgency = "OVERDUE" | "DUE_TODAY" | "SOON" | "STABLE";

export interface ForgettingRemindItem {
  topicId: string;
  subject: StudySubjectNode;
  unitTitle: string;
  topic: StudyTopicNode;
  doneRounds: number;
  lastDoneISO: string;
  daysSinceLast: number;
  recommendedIntervalDays: number;
  /** 에빙하우스 추정 현재 기억 잔존율 (0~100%) */
  retentionPct: number;
  urgency: ForgettingUrgency;
  urgencyLabel: string;
  alreadyPlannedToday: boolean;
}

/** 회독 횟수별 에빙하우스 복습 골든타임 (1일 · 3일 · 7일 · 14일 · 30일) */
export function getEbbinghausIntervalDays(doneRounds: number): number {
  if (doneRounds <= 1) return 1;
  if (doneRounds === 2) return 3;
  if (doneRounds === 3) return 7;
  if (doneRounds === 4) return 14;
  return 30;
}

/** 회독 횟수별 기억 안정도 S (일 단위) -> R(t) = exp(-t / S) */
function getMemoryStabilityDays(doneRounds: number): number {
  if (doneRounds <= 1) return 2.0;
  if (doneRounds === 2) return 5.2;
  if (doneRounds === 3) return 11.5;
  if (doneRounds === 4) return 22.0;
  return 45.0;
}

/** 현재 기억 잔존율 추정 (0~100%) */
export function estimateRetentionPct(daysSinceLast: number, doneRounds: number): number {
  if (daysSinceLast <= 0) return 98;
  const stability = getMemoryStabilityDays(doneRounds);
  const raw = Math.exp(-daysSinceLast / stability) * 100;
  return Math.max(8, Math.min(98, Math.round(raw)));
}

/**
 * 사용자의 실제 회독 기록(roundsByTopic 단일 진실 원천)에서 에빙하우스 망각곡선 기반 오늘의 복습 리마인드 목록을 산출합니다.
 * - roundsByTopic이 전달되면 데모 시드 matrixLogs의 가짜 회독을 무시하고 실제 회독만 추적합니다.
 * - matrixLogs는 오늘 계획 등록 여부(alreadyPlannedToday) 보조 판정에만 사용됩니다.
 */
export function computeForgettingCurveReminders(params: {
  todayISO: string;
  subjects: StudySubjectNode[];
  roundsByTopic?: Record<string, TopicRoundRecord[]>;
  matrixLogs?: Record<string, MatrixCellLog>;
  maxItems?: number;
}): {
  urgentItems: ForgettingRemindItem[];
  allTrackedCount: number;
  overdueCount: number;
  dueTodayCount: number;
} {
  const { todayISO, subjects, roundsByTopic, matrixLogs = {}, maxItems = 5 } = params;
  const tracked: ForgettingRemindItem[] = [];

  for (const subject of subjects) {
    for (const unit of subject.units) {
      for (const topic of unit.topics) {
        const prefix = `${topic.id}::`;
        let doneRounds = 0;
        let lastDoneISO = "";
        let alreadyPlannedToday = false;

        const todayCell = matrixLogs[`${topic.id}::${todayISO}`];
        if (todayCell && (todayCell.status === "plan" || todayCell.status === "partial")) {
          alreadyPlannedToday = true;
        }

        if (roundsByTopic) {
          const rounds = (roundsByTopic[topic.id] ?? []).filter(
            (r) => r.status === "done" || r.status === "review"
          );
          doneRounds = rounds.length;
          for (const r of rounds) {
            const iso = (r.dateISO || "").slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && (!lastDoneISO || iso > lastDoneISO)) {
              lastDoneISO = iso;
            }
          }
          if (doneRounds > 0 && !lastDoneISO) {
            lastDoneISO = todayISO;
          }
        } else {
          for (const [key, cell] of Object.entries(matrixLogs)) {
            if (!key.startsWith(prefix)) continue;
            const dateISO = key.slice(prefix.length);
            if (cell.status === "done" || cell.status === "partial") {
              doneRounds += 1;
              if (!lastDoneISO || dateISO > lastDoneISO) {
                lastDoneISO = dateISO;
              }
            }
          }
        }

        if (doneRounds === 0 || !lastDoneISO) continue;

        const daysSinceLast = Math.max(0, diffDaysISO(lastDoneISO, todayISO));
        const recommendedIntervalDays = getEbbinghausIntervalDays(doneRounds);
        const retentionPct = estimateRetentionPct(daysSinceLast, doneRounds);

        let urgency: ForgettingUrgency = "STABLE";
        let urgencyLabel = `${recommendedIntervalDays - daysSinceLast}일 뒤 복습`;

        if (daysSinceLast > recommendedIntervalDays) {
          urgency = "OVERDUE";
          urgencyLabel = `골든타임 +${daysSinceLast - recommendedIntervalDays}일 초과`;
        } else if (daysSinceLast === recommendedIntervalDays) {
          urgency = "DUE_TODAY";
          urgencyLabel = `오늘 딱 ${recommendedIntervalDays}일차 복습!`;
        } else if (recommendedIntervalDays - daysSinceLast === 1) {
          urgency = "SOON";
          urgencyLabel = `내일(${recommendedIntervalDays}일차) 복습 예정`;
        }

        tracked.push({
          topicId: topic.id,
          subject,
          unitTitle: unit.title,
          topic,
          doneRounds,
          lastDoneISO,
          daysSinceLast,
          recommendedIntervalDays,
          retentionPct,
          urgency,
          urgencyLabel,
          alreadyPlannedToday,
        });
      }
    }
  }

  // 정렬: OVERDUE -> DUE_TODAY -> SOON -> STABLE, 동일 등급 내에서는 잔존율 낮은 순
  const rankMap: Record<ForgettingUrgency, number> = {
    OVERDUE: 0,
    DUE_TODAY: 1,
    SOON: 2,
    STABLE: 3,
  };

  tracked.sort((a, b) => {
    if (rankMap[a.urgency] !== rankMap[b.urgency]) {
      return rankMap[a.urgency] - rankMap[b.urgency];
    }
    return a.retentionPct - b.retentionPct;
  });

  const overdueCount = tracked.filter((i) => i.urgency === "OVERDUE").length;
  const dueTodayCount = tracked.filter((i) => i.urgency === "DUE_TODAY").length;
  const urgentItems = tracked
    .filter((i) => i.urgency === "OVERDUE" || i.urgency === "DUE_TODAY" || i.urgency === "SOON")
    .slice(0, maxItems);

  return {
    urgentItems,
    allTrackedCount: tracked.length,
    overdueCount,
    dueTodayCount,
  };
}
