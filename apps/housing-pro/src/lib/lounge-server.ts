import { supabaseAdmin } from "@/lib/supabase";
import {
  buildDefaultLoungeNickname,
  getKstLogicalDateISO,
  getKstPacemakerWeekKey,
  type LoungeActivityType,
  type LoungeLeague,
} from "@/domain/lounge/ranking-policy";

export function normalizeLoungeLeague(value: unknown): LoungeLeague {
  return value === "FULLTIME" ? "FULLTIME" : "WORKER";
}

export async function fetchLoungeProfileMap(
  userIds: string[]
): Promise<Map<string, { nickname: string; streakDays: number }>> {
  const map = new Map<string, { nickname: string; streakDays: number }>();
  if (userIds.length === 0) return map;

  const { data } = await supabaseAdmin
    .schema("vertical_housing")
    .from("lounge_profiles")
    .select("user_id, nickname, streak_days")
    .in("user_id", userIds);

  for (const p of data ?? []) {
    map.set(p.user_id, {
      nickname: p.nickname,
      streakDays: Number(p.streak_days ?? 0),
    });
  }
  return map;
}

export interface RecordLoungeActivityResult {
  recorded: boolean;
  totalScore: number;
  streakDays: number;
  grantedPmp: number;
}

/**
 * 서버 내부 전용: 로그인 유저의 학습 활동(O/X 졸업 · 회독 완료 · AI 스캔)을
 * vertical_housing.rpc_record_lounge_activity로 원자 기록한다.
 * 본 학습 흐름을 방해하지 않도록 실패 시 예외를 삼키고 false를 반환한다.
 */
export async function recordLoungeActivityForUser(params: {
  userId: string;
  activityType: LoungeActivityType;
  count?: number;
  summaryText: string;
  defaultNickname?: string;
}): Promise<RecordLoungeActivityResult> {
  const { userId, activityType, count = 1, summaryText, defaultNickname } = params;
  const now = new Date();
  const weekKey = getKstPacemakerWeekKey(now);
  const logicalDate = getKstLogicalDateISO(now);
  const nickname = (defaultNickname?.trim() || buildDefaultLoungeNickname(userId)).slice(0, 12);

  try {
    const { data, error } = await supabaseAdmin
      .schema("vertical_housing")
      .rpc("rpc_record_lounge_activity", {
        p_user_id: userId,
        p_activity_type: activityType,
        p_count: Math.max(1, Math.min(50, Math.floor(count))),
        p_summary_text: summaryText.trim().slice(0, 120),
        p_week_key: weekKey,
        p_logical_date: logicalDate,
        p_default_nickname: nickname,
      });

    if (error) {
      console.error("[recordLoungeActivityForUser RPC Error]:", error.message);
      return { recorded: false, totalScore: 0, streakDays: 0, grantedPmp: 0 };
    }

    const row = Array.isArray(data) ? data[0] : data;
    return {
      recorded: true,
      totalScore: Number(row?.total_score ?? 0),
      streakDays: Number(row?.streak_days ?? 0),
      grantedPmp: Number(row?.granted_pmp ?? 0),
    };
  } catch (err) {
    console.error("[recordLoungeActivityForUser Unexpected Error]:", err);
    return { recorded: false, totalScore: 0, streakDays: 0, grantedPmp: 0 };
  }
}
