/**
 * 스터디룸 동행 이웃 모델 및 실시간 순공·회독 랭킹 경쟁 엔진
 * - 실제 Supabase Realtime Presence 접속자를 최우선으로 병합
 * - 순공시간/회독수 기준 실시간 랭킹, 1~3위 포디움, 내 순위 및 앞 순위 추격 계산
 * - posmul-ranking 풀뿌리 동네 태그 연동
 */

import type { StudyRoomType } from "@/domain/garden/types";
import type { StudyConeStageLevel } from "@/domain/study-room/study-cone-evolution";

export type StudyRankingSortBy = "focus" | "rounds";

export interface StudyRoomCompanion {
  id: string;
  nickname: string;
  handle: string;
  regionLabel: string;
  status: "focusing" | "resting" | "achieved";
  subjectLabel: string;
  baseFocusSeconds: number;
  todayRounds: number;
  coneLevel: StudyConeStageLevel;
  isLiveRealtime: boolean;
  isMe?: boolean;
}

export interface RankedStudyCompanion extends StudyRoomCompanion {
  rank: number;
  liveFocusSeconds: number;
}

export interface StudyLeaderboardResult {
  ranked: RankedStudyCompanion[];
  myRank: number;
  totalCount: number;
  nextTarget: {
    nickname: string;
    gapFocusSeconds: number;
    gapRounds: number;
  } | null;
}

const ROOM_AMBIENT_COMPANIONS: Record<
  Exclude<StudyRoomType, "SOLO">,
  Array<Omit<StudyRoomCompanion, "isLiveRealtime">>
> = {
  SAME_TREE: [
    {
      id: "amb-housing-1",
      nickname: "소나무소장",
      handle: "pine-manager",
      regionLabel: "분당구 정자동",
      status: "focusing",
      subjectLabel: "공동주택관리법 · 3회독",
      baseFocusSeconds: 2 * 3600 + 18 * 60 + 14,
      todayRounds: 6,
      coneLevel: 4,
    },
    {
      id: "amb-housing-2",
      nickname: "새벽사과",
      handle: "dawn-apple",
      regionLabel: "강남구 역삼동",
      status: "focusing",
      subjectLabel: "장기수선충당금 · O/X",
      baseFocusSeconds: 52 * 60 + 40,
      todayRounds: 4,
      coneLevel: 3,
    },
    {
      id: "amb-housing-3",
      nickname: "민법정복",
      handle: "civil-law-pro",
      regionLabel: "마포구 합정동",
      status: "resting",
      subjectLabel: "민법 물권편 · 잠시 휴식",
      baseFocusSeconds: 34 * 60 + 12,
      todayRounds: 3,
      coneLevel: 2,
    },
    {
      id: "amb-housing-4",
      nickname: "29회합격",
      handle: "pass-29th",
      regionLabel: "수원시 영통동",
      status: "achieved",
      subjectLabel: "시설개론 배관 · 목표 달성",
      baseFocusSeconds: 1 * 3600 + 46 * 60 + 5,
      todayRounds: 5,
      coneLevel: 4,
    },
    {
      id: "amb-housing-5",
      nickname: "도토리회계",
      handle: "acorn-acct",
      regionLabel: "송파구 잠실동",
      status: "focusing",
      subjectLabel: "회계원리 원가계산",
      baseFocusSeconds: 19 * 60 + 22,
      todayRounds: 2,
      coneLevel: 2,
    },
    {
      id: "amb-housing-6",
      nickname: "차분한기록",
      handle: "calm-notes",
      regionLabel: "해운대구 우동",
      status: "focusing",
      subjectLabel: "관리실무 기출 20제",
      baseFocusSeconds: 11 * 60 + 8,
      todayRounds: 1,
      coneLevel: 1,
    },
  ],
  NIGHT_OWL: [
    {
      id: "amb-night-1",
      nickname: "별빛올빼미",
      handle: "star-owl",
      regionLabel: "서초구 반포동",
      status: "focusing",
      subjectLabel: "관계법규 심야 회독",
      baseFocusSeconds: 1 * 3600 + 38 * 60 + 11,
      todayRounds: 5,
      coneLevel: 4,
    },
    {
      id: "amb-night-2",
      nickname: "새벽두시",
      handle: "two-am-desk",
      regionLabel: "관악구 봉천동",
      status: "focusing",
      subjectLabel: "독서 · 사유의 문장 정리",
      baseFocusSeconds: 49 * 60 + 33,
      todayRounds: 3,
      coneLevel: 3,
    },
    {
      id: "amb-night-3",
      nickname: "따뜻한홍차",
      handle: "warm-tea",
      regionLabel: "용인시 수지구",
      status: "resting",
      subjectLabel: "잠시 기지개 & 차 한 잔",
      baseFocusSeconds: 26 * 60 + 5,
      todayRounds: 2,
      coneLevel: 2,
    },
    {
      id: "amb-night-4",
      nickname: "고요한창가",
      handle: "quiet-window",
      regionLabel: "대전 유성구",
      status: "focusing",
      subjectLabel: "자격증 오답 가지치기",
      baseFocusSeconds: 58 * 60 + 19,
      todayRounds: 4,
      coneLevel: 3,
    },
  ],
  CAMPFIRE_CRAM: [
    {
      id: "amb-camp-1",
      nickname: "모닥불전사",
      handle: "campfire-pro",
      regionLabel: "노원구 중계동",
      status: "focusing",
      subjectLabel: "모의고사 실전 100분",
      baseFocusSeconds: 2 * 3600 + 5 * 60 + 44,
      todayRounds: 7,
      coneLevel: 4,
    },
    {
      id: "amb-camp-2",
      nickname: "불꽃회독",
      handle: "flame-review",
      regionLabel: "인천 연수구",
      status: "focusing",
      subjectLabel: "기출 취약선지 집중",
      baseFocusSeconds: 1 * 3600 + 12 * 60 + 9,
      todayRounds: 4,
      coneLevel: 3,
    },
    {
      id: "amb-camp-3",
      nickname: "마감돌파",
      handle: "deadline-run",
      regionLabel: "대구 수성구",
      status: "achieved",
      subjectLabel: "오늘 3×3 밭 1빙고 달성!",
      baseFocusSeconds: 1 * 3600 + 55 * 60 + 20,
      todayRounds: 6,
      coneLevel: 4,
    },
    {
      id: "amb-camp-4",
      nickname: "밤샘사과",
      handle: "night-apple",
      regionLabel: "성남시 판교동",
      status: "focusing",
      subjectLabel: "법령 숫자 암기 총정리",
      baseFocusSeconds: 28 * 60 + 51,
      todayRounds: 2,
      coneLevel: 2,
    },
  ],
  OPEN_QUIET: [
    {
      id: "amb-open-1",
      nickname: "온실독서가",
      handle: "greenhouse-read",
      regionLabel: "종로구 부암동",
      status: "focusing",
      subjectLabel: "하루 10페이지 깊은 독서",
      baseFocusSeconds: 41 * 60 + 15,
      todayRounds: 3,
      coneLevel: 2,
    },
    {
      id: "amb-open-2",
      nickname: "라벤더루틴",
      handle: "lavender-100",
      regionLabel: "광진구 자양동",
      status: "focusing",
      subjectLabel: "100일 글쓰기 · 34일차",
      baseFocusSeconds: 23 * 60 + 48,
      todayRounds: 2,
      coneLevel: 2,
    },
    {
      id: "amb-open-3",
      nickname: "해바라기개발",
      handle: "sunflower-dev",
      regionLabel: "성동구 성수동",
      status: "achieved",
      subjectLabel: "기술서적 3장 정리 완료",
      baseFocusSeconds: 1 * 3600 + 32 * 60 + 7,
      todayRounds: 5,
      coneLevel: 4,
    },
    {
      id: "amb-open-4",
      nickname: "빗소리공부",
      handle: "rain-study",
      regionLabel: "제주 애월읍",
      status: "resting",
      subjectLabel: "창밖 빗소리 감상 중",
      baseFocusSeconds: 14 * 60 + 30,
      todayRounds: 1,
      coneLevel: 1,
    },
  ],
};

/** 실제 Realtime 접속자 + 룸별 동행 이웃을 자연스럽게 병합 (SOLO 모드에서는 본인만) */
export function buildMergedRoomCompanions(params: {
  roomType: StudyRoomType;
  realtimePeers: StudyRoomCompanion[];
  myCompanion: StudyRoomCompanion;
}): StudyRoomCompanion[] {
  if (params.roomType === "SOLO") {
    return [params.myCompanion];
  }

  const othersLive = params.realtimePeers.filter((p) => !p.isMe);
  const ambientSeeds = ROOM_AMBIENT_COMPANIONS[params.roomType].map((seed) => ({
    ...seed,
    isLiveRealtime: false,
  }));

  const existingIds = new Set([params.myCompanion.id, ...othersLive.map((p) => p.id)]);
  const mergedOthers = [
    ...othersLive,
    ...ambientSeeds.filter((s) => !existingIds.has(s.id)),
  ].slice(0, 8);

  return [params.myCompanion, ...mergedOthers];
}

/** 실시간 순공시간 또는 회독수 기준 랭킹 보드 & 내 앞 순위 추격 계산 */
export function computeStudyRoomLeaderboard(params: {
  companions: StudyRoomCompanion[];
  tickOffsetSeconds: number;
  sortBy: StudyRankingSortBy;
}): StudyLeaderboardResult {
  const withLive = params.companions.map((c) => ({
    ...c,
    liveFocusSeconds:
      c.baseFocusSeconds + (c.status === "focusing" && !c.isMe ? params.tickOffsetSeconds : 0),
  }));

  withLive.sort((a, b) => {
    if (params.sortBy === "rounds") {
      if (b.todayRounds !== a.todayRounds) return b.todayRounds - a.todayRounds;
      return b.liveFocusSeconds - a.liveFocusSeconds;
    }
    if (b.liveFocusSeconds !== a.liveFocusSeconds) {
      return b.liveFocusSeconds - a.liveFocusSeconds;
    }
    return b.todayRounds - a.todayRounds;
  });

  const ranked: RankedStudyCompanion[] = withLive.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const myIndex = ranked.findIndex((r) => r.isMe);
  const myRank = myIndex >= 0 ? ranked[myIndex].rank : ranked.length;
  const above = myIndex > 0 ? ranked[myIndex - 1] : null;
  const me = myIndex >= 0 ? ranked[myIndex] : null;

  const nextTarget =
    above && me
      ? {
          nickname: above.nickname,
          gapFocusSeconds: Math.max(0, above.liveFocusSeconds - me.liveFocusSeconds),
          gapRounds: Math.max(0, above.todayRounds - me.todayRounds),
        }
      : null;

  return {
    ranked,
    myRank,
    totalCount: ranked.length,
    nextTarget,
  };
}
