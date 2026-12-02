/**
 * Power J 10분 타임라인 자동 배치 & 현재 시각 계획 탐지 순수 도메인 엔진
 * - 미완료 할 일을 현재 시각 이후 비어 있는 10분 슬롯에 자동 배치
 * - 현재 시각(또는 30분 이내) 계획 블록을 감지해 홈/플래너에서 0.5초 스톱워치 시작 지원
 */

import {
  STUDY_DAY_RESET_HOUR,
  getHoursFromReset,
  getTimetableSlotPlan,
  setTimetableSlotLayer,
  type StudySubjectNode,
  type StudyTodoItem,
  type TimetableSlotLog,
} from "@/data/study-textbooks";
import { getMutedSubjectColor } from "@/lib/study-theme";
import { formatTimelineBlockLabel } from "@/domain/planner/toc-heading-format";

export interface CurrentSlotPlanInfo {
  slotKey: string;
  hour: number;
  minute: number;
  label: string;
  color: string;
  topicId?: string;
  isRightNow: boolean;
  minutesUntilStart: number;
}

const SLOTS_PER_HOUR = [0, 1, 2, 3, 4, 5] as const;

function buildOrderedSlotKeys(): string[] {
  const hours = getHoursFromReset(STUDY_DAY_RESET_HOUR);
  const keys: string[] = [];
  for (const h of hours) {
    for (const s of SLOTS_PER_HOUR) {
      keys.push(`${h}-${s}`);
    }
  }
  return keys;
}

/** 현재 시각의 10분 타임라인 슬롯 키 반환 (예: 14:27 -> "14-2") */
export function getCurrentTenMinuteSlotKey(now: Date = new Date()): {
  slotKey: string;
  hour: number;
  slotIndex: number;
} {
  const hour = now.getHours();
  const slotIndex = Math.floor(now.getMinutes() / 10);
  return { slotKey: `${hour}-${slotIndex}`, hour, slotIndex };
}

/** 현재 시각 또는 직후 60분 이내의 10분 계획 블록 탐색 */
export function findCurrentOrUpcomingSlotPlan(
  daySlots: Record<string, TimetableSlotLog>,
  now: Date = new Date()
): CurrentSlotPlanInfo | null {
  const ordered = buildOrderedSlotKeys();
  const { slotKey } = getCurrentTenMinuteSlotKey(now);
  const startIdx = ordered.indexOf(slotKey);
  if (startIdx < 0) return null;

  // 현재 슬롯부터 향후 6칸(60분) 이내 스캔
  const maxLookAhead = Math.min(ordered.length - 1, startIdx + 6);
  for (let i = startIdx; i <= maxLookAhead; i += 1) {
    const key = ordered[i];
    const plan = getTimetableSlotPlan(daySlots[key]);
    if (!plan) continue;
    const [hStr, sStr] = key.split("-");
    const h = Number(hStr);
    const s = Number(sStr);
    return {
      slotKey: key,
      hour: h,
      minute: s * 10,
      label: plan.label,
      color: plan.color,
      topicId: plan.topicId,
      isRightNow: i === startIdx,
      minutesUntilStart: (i - startIdx) * 10,
    };
  }

  return null;
}

/** 할 일에 연결된 단원의 예상 소요 시간(분) 추론 (기본 30분, 20~60분 범위) */
function inferTodoDurationMinutes(todo: StudyTodoItem, subjects: StudySubjectNode[]): number {
  if (todo.topicId) {
    for (const subj of subjects) {
      for (const unit of subj.units) {
        const found = unit.topics.find((t) => t.id === todo.topicId);
        if (found?.estimatedMinutes) {
          return Math.min(60, Math.max(20, Math.round(found.estimatedMinutes / 10) * 10));
        }
      }
    }
  }
  return 30;
}

/**
 * 미완료 할 일 목록을 현재 시각 이후 비어 있는 10분 타임라인 슬롯에 자동 배치
 */
export function autoScheduleTodosToTimeline(params: {
  daySlots: Record<string, TimetableSlotLog>;
  todos: StudyTodoItem[];
  subjects: StudySubjectNode[];
  now?: Date;
}): {
  nextSlots: Record<string, TimetableSlotLog>;
  placedTodosCount: number;
  placedBlocksCount: number;
  firstPlacedTimeLabel: string | null;
} {
  const { daySlots, todos, subjects, now = new Date() } = params;
  const pending = todos.filter((t) => !t.completed);
  if (pending.length === 0) {
    return { nextSlots: daySlots, placedTodosCount: 0, placedBlocksCount: 0, firstPlacedTimeLabel: null };
  }

  const ordered = buildOrderedSlotKeys();
  const { slotKey } = getCurrentTenMinuteSlotKey(now);
  const nowIdx = ordered.indexOf(slotKey);
  // 오늘 06:00~23:50 사이에서 현재 시각(최소 08:00) 이후부터 탐색
  const startSearchIdx = Math.max(nowIdx >= 0 ? nowIdx : 18, 18);

  const nextSlots: Record<string, TimetableSlotLog> = { ...daySlots };
  let cursor = startSearchIdx;
  let placedTodosCount = 0;
  let placedBlocksCount = 0;
  let firstPlacedTimeLabel: string | null = null;

  for (const todo of pending) {
    // 이미 같은 제목/topicId가 계획 블록에 올라가 있으면 중복 배치 방지
    const cleanTodoTitle = formatTimelineBlockLabel(todo.title);
    const alreadyPlanned = Object.values(nextSlots).some((sl) => {
      const p = getTimetableSlotPlan(sl);
      if (!p) return false;
      if (todo.topicId && p.topicId === todo.topicId) return true;
      return p.label === todo.title || p.label === cleanTodoTitle;
    });
    if (alreadyPlanned) continue;

    const durationMin = inferTodoDurationMinutes(todo, subjects);
    const neededBlocks = Math.max(2, Math.round(durationMin / 10));
    const color = getMutedSubjectColor(todo.subjectTitle, todo.subjectColor);

    // 연속 빈 칸 찾기
    let foundStart = -1;
    for (let i = cursor; i <= ordered.length - neededBlocks; i += 1) {
      let allFree = true;
      for (let k = 0; k < neededBlocks; k += 1) {
        if (getTimetableSlotPlan(nextSlots[ordered[i + k]])) {
          allFree = false;
          break;
        }
      }
      if (allFree) {
        foundStart = i;
        break;
      }
    }

    if (foundStart < 0) break;

    const cleanLabel = formatTimelineBlockLabel(todo.title);
    for (let k = 0; k < neededBlocks; k += 1) {
      const key = ordered[foundStart + k];
      const updated = setTimetableSlotLayer(nextSlots[key], "plan", {
        color,
        label: cleanLabel,
        ...(todo.topicId ? { topicId: todo.topicId } : {}),
      });
      if (updated) nextSlots[key] = updated;
    }

    if (!firstPlacedTimeLabel) {
      const [hStr, sStr] = ordered[foundStart].split("-");
      firstPlacedTimeLabel = `${String(Number(hStr)).padStart(2, "0")}:${String(Number(sStr) * 10).padStart(2, "0")}`;
    }

    placedTodosCount += 1;
    placedBlocksCount += neededBlocks;
    // 다음 할 일 사이에 10분 휴식(1블록) 자동 버퍼
    cursor = foundStart + neededBlocks + 1;
  }

  return { nextSlots, placedTodosCount, placedBlocksCount, firstPlacedTimeLabel };
}

function formatSlotIndexToHHMM(slotKey: string, addMinutes = 0): string {
  const [hStr, sStr] = slotKey.split("-");
  const totalMin = Number(hStr) * 60 + Number(sStr) * 10 + addMinutes;
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * 오늘 할 일 중 이미 10분 타임라인에 계획 배치된 항목의 시간 구간 맵 반환
 * 예: todoId -> "14:20~14:50"
 */
export function findTodoScheduledTimeMap(
  daySlots: Record<string, TimetableSlotLog>,
  todos: StudyTodoItem[]
): Map<string, string> {
  const result = new Map<string, string>();
  if (todos.length === 0) return result;
  const ordered = buildOrderedSlotKeys();

  for (const todo of todos) {
    let firstIdx = -1;
    let lastIdx = -1;
    const cleanTodoTitle = formatTimelineBlockLabel(todo.title);
    for (let i = 0; i < ordered.length; i += 1) {
      const plan = getTimetableSlotPlan(daySlots[ordered[i]]);
      if (!plan) continue;
      const isMatch =
        (todo.topicId && plan.topicId === todo.topicId) ||
        plan.label === todo.title ||
        plan.label === cleanTodoTitle;
      if (isMatch) {
        if (firstIdx < 0) firstIdx = i;
        lastIdx = i;
      }
    }
    if (firstIdx >= 0 && lastIdx >= firstIdx) {
      const startLabel = formatSlotIndexToHHMM(ordered[firstIdx], 0);
      const endLabel = formatSlotIndexToHHMM(ordered[lastIdx], 10);
      result.set(todo.id, `${startLabel}~${endLabel}`);
    }
  }

  return result;
}
