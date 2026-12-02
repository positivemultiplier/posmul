"use server";

import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth-provision";
import { supabaseAdmin } from "@/lib/supabase";
import type { StudyRoomDewNote, StudyRoomType } from "@/domain/garden/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val: string | null | undefined): val is string {
  return typeof val === "string" && UUID_RE.test(val);
}

const FocusSessionInputSchema = z.object({
  roomId: z.string().min(1).max(80),
  roomType: z.enum(["SAME_TREE", "NIGHT_OWL", "CAMPFIRE_CRAM", "OPEN_QUIET", "SOLO"]),
  studyUnitId: z.string().nullable().optional(),
  targetCellIndex: z.number().int().min(0).max(15).nullable().optional(),
  durationSeconds: z.number().int().min(1).max(43200),
  bgmTrackId: z.string().max(60).default("none"),
  firefliesSent: z.number().int().min(0).max(999).default(0),
});

/** 스터디룸 집중 세션 기록 (인증 필수) */
export async function recordStudyRoomSessionAction(
  rawInput: z.infer<typeof FocusSessionInputSchema>
): Promise<{ success: boolean; sessionId?: string }> {
  const parsed = FocusSessionInputSchema.safeParse(rawInput);
  if (!parsed.success) return { success: false };

  const user = await resolveAuthenticatedUser();
  if (!user) return { success: false };

  const endedAt = new Date();
  const startedAt = new Date(endedAt.getTime() - parsed.data.durationSeconds * 1000);

  const { data, error } = await supabaseAdmin
    .schema("vertical_housing")
    .from("focus_sessions")
    .insert({
      user_id: user.id,
      room_id: parsed.data.roomId,
      room_type: parsed.data.roomType as StudyRoomType,
      study_unit_id: isUuid(parsed.data.studyUnitId) ? parsed.data.studyUnitId : null,
      target_cell_index: parsed.data.targetCellIndex ?? null,
      bgm_source: { type: "DEFAULT", trackId: parsed.data.bgmTrackId },
      started_at: startedAt.toISOString(),
      ended_at: endedAt.toISOString(),
      duration_seconds: parsed.data.durationSeconds,
      fireflies_sent: parsed.data.firefliesSent,
    })
    .select("id")
    .maybeSingle();

  if (error) return { success: false };
  return { success: true, sessionId: data?.id ? String(data.id) : undefined };
}

/** 스터디룸 이슬 방명록(오늘 논리 일자 기준 — 아침 자동 초기화) 조회 */
export async function listStudyRoomDewNotesAction(
  roomId: string,
  logicalDate: string
): Promise<StudyRoomDewNote[]> {
  const { data } = await supabaseAdmin
    .schema("vertical_housing")
    .from("study_room_dew_notes")
    .select("id, room_id, logical_date, author_nickname, message, created_at")
    .eq("room_id", roomId)
    .eq("logical_date", logicalDate)
    .order("created_at", { ascending: false })
    .limit(20);

  return (data ?? []).map((row) => ({
    id: String(row.id),
    roomId: String(row.room_id),
    logicalDate: String(row.logical_date),
    authorNickname: String(row.author_nickname),
    message: String(row.message),
    createdAt: String(row.created_at),
  }));
}

const DewNoteSchema = z.object({
  roomId: z.string().min(1).max(80),
  logicalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  authorNickname: z.string().min(1).max(32),
  message: z.string().trim().min(1).max(80),
});

/** 스터디룸 이슬 방명록 한 줄 작성 (인증 필수) */
export async function postStudyRoomDewNoteAction(
  rawInput: z.infer<typeof DewNoteSchema>
): Promise<{ success: boolean; note?: StudyRoomDewNote; error?: string }> {
  const parsed = DewNoteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: "1~80자 응원 문구를 입력해 주세요." };
  }

  const user = await resolveAuthenticatedUser();
  if (!user) {
    return { success: false, error: "로그인 후 이슬 방명록을 남길 수 있습니다." };
  }

  const { data, error } = await supabaseAdmin
    .schema("vertical_housing")
    .from("study_room_dew_notes")
    .insert({
      user_id: user.id,
      room_id: parsed.data.roomId,
      logical_date: parsed.data.logicalDate,
      author_nickname: parsed.data.authorNickname,
      message: parsed.data.message,
    })
    .select("id, room_id, logical_date, author_nickname, message, created_at")
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? "방명록 저장 실패" };
  }

  return {
    success: true,
    note: {
      id: String(data.id),
      roomId: String(data.room_id),
      logicalDate: String(data.logical_date),
      authorNickname: String(data.author_nickname),
      message: String(data.message),
      createdAt: String(data.created_at),
    },
  };
}
