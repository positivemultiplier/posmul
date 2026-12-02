/**
 * pro.posmul.com 순수 도메인 규칙 단위 검증 스크립트
 * 실행: pnpm -F @posmul/housing-pro exec tsx scripts/verify-pro-garden-domain.ts
 */

import assert from "node:assert/strict";
import {
  applyFertilizerToTree,
  applyPlotCarryover,
  applyPlotHarvest,
  computeCompletedBingoLines,
  computeTreeStage,
  evaluateSelfCalibration,
} from "../src/domain/garden/garden-rules";
import { createStarterGardenSeed } from "../src/domain/planner/presets";
import { buildGardenerPrompt, parseByoLlmResponse } from "../src/domain/ai-gardener/protocol";
import { exportGardenArchiveToMarkdown } from "../src/domain/archive/exporter";
import { resolveStudyConeProgress } from "../src/domain/study-room/study-cone-evolution";
import {
  buildMergedRoomCompanions,
  computeStudyRoomLeaderboard,
} from "../src/domain/study-room/room-companions";

const nowIso = "2026-11-30T15:00:00.000Z";
const seed = createStarterGardenSeed({
  userId: "user-test",
  todayISO: "2026-11-30",
  nowIso,
});

// 1. 빙고 라인(0,1,2 가로 1줄) 수확 + 1.5배 보너스 + 거목 성장 검증
let field = seed.dailyField;
let tree = seed.trees[0];

const h0 = applyPlotHarvest({ field, tree, cellIndex: 0, nowIso });
field = h0.nextField;
tree = h0.nextTree;
assert.equal(h0.earnedNutrients, 20, "일반 1칸 수확은 20 양분이어야 함");
assert.equal(h0.newBingoCount, 0);

// 1번 칸은 잡초 복습(WEED_REVIEW) -> 황금 수확(35 양분)
const h1 = applyPlotHarvest({ field, tree, cellIndex: 1, nowIso });
field = h1.nextField;
tree = h1.nextTree;
assert.equal(h1.isGolden, true, "잡초 복습 수확은 황금 열매여야 함");
assert.equal(h1.earnedNutrients, 35);

// 2번 칸 수확 -> 첫 가로 빙고 완성(1.5배 = 30 양분)
const h2 = applyPlotHarvest({ field, tree, cellIndex: 2, nowIso });
field = h2.nextField;
tree = h2.nextTree;
assert.equal(h2.newBingoCount, 1, "0-1-2 가로 1줄 빙고가 완성되어야 함");
assert.equal(h2.earnedNutrients, 30, "빙고 보너스 1.5배(20*1.5=30)가 적용되어야 함");
assert.equal(computeCompletedBingoLines(field).count, 1);

// 2. 이월 시 가뭄 상태 + 다음 수확 시 즉시 회복 검증
const carried = applyPlotCarryover({ field, tree, cellIndex: 3 });
assert.equal(carried.nextTree.isWilting, true, "이월 시 나무가 가뭄(isWilting) 상태여야 함");
const recovered = applyPlotHarvest({
  field: carried.nextField,
  tree: carried.nextTree,
  cellIndex: 4,
  exceededGoal: true,
  nowIso,
});
assert.equal(recovered.nextTree.isWilting, false, "수확 시 가뭄이 즉시 회복되어야 함");
assert.equal(recovered.isGolden, true, "초과 달성 시 황금 수확이어야 함");

// 3. 거목 4단계 진화 임계치 검증
assert.equal(computeTreeStage(0), 1);
assert.equal(computeTreeStage(120), 2);
assert.equal(computeTreeStage(380), 3);
assert.equal(computeTreeStage(900), 4);

const boosted = applyFertilizerToTree({ tree: recovered.nextTree, focusMinutes: 45 });
assert.equal(boosted.totalFocusMinutes, recovered.nextTree.totalFocusMinutes + 45);

// 4. 아침 자기 예측(Self-Calibration) 일치 검증
const predictedField = { ...recovered.nextField, selfPredictedCount: 4 };
const cal = evaluateSelfCalibration(predictedField);
assert.equal(cal.isMatched, true, "예측 4칸 = 수확 4칸 일치해야 함");
assert.equal(cal.canClaimBonus, true);

// 5. BYO-LLM v1.0 JSON 파싱 성공 및 실패 시 재요청 프롬프트 검증
const goodResp = parseByoLlmResponse(`여기에 결과야!\n\`\`\`json
{
  "protocolVersion": "1.0",
  "action": "SYNC_DAILY_PROGRESS",
  "payload": {
    "completedUnitIds": ["u1"],
    "carryoverUnitIds": [],
    "exceededGoal": true,
    "masteryUpdates": [{ "unitId": "u1", "mark": "STAR" }],
    "gardenerMessage": "잘했어!"
  }
}
\`\`\``);
assert.equal(goodResp.ok, true, "유효한 BYO-LLM v1.0 JSON은 통과해야 함");

const badResp = parseByoLlmResponse(`{ "protocolVersion": "0.9", "action": "UNKNOWN" }`);
assert.equal(badResp.ok, false, "잘못된 버전/액션은 실패해야 함");
if (!badResp.ok) {
  assert.ok(badResp.retryPrompt.includes("1.0"), "실패 시 v1.0 재요청 프롬프트를 제공해야 함");
}

// 6. Markdown Export 검증
const md = exportGardenArchiveToMarkdown({
  exportedAtIso: nowIso,
  projects: seed.projects,
  units: seed.units,
  trees: [boosted],
  memories: [],
});
assert.ok(md.includes("pro.posmul.com 성장 아카이브"), "Markdown 헤더가 포함되어야 함");

// 7. 실제 스터디 맥락(순공·회독·망각곡선)이 정원사 프롬프트에 자동 주입되는지 검증
const promptWithStudy = buildGardenerPrompt({
  preset: "MORNING_FIELD",
  todayISO: "2026-11-30",
  projects: seed.projects,
  units: seed.units,
  dailyField: field,
  recentMemories: [],
  studyContext: {
    todayFocusMinutes: 85,
    totalReviewRounds: 14,
    todayTodos: [{ title: "장기수선충당금 요율 정리", completed: false, subjectTitle: "관계법규" }],
    forgettingAlerts: [{ title: "시설개론 · 승강기 안전점검", urgencyLabel: "오늘 복습!", retentionPct: 38 }],
  },
});
assert.ok(promptWithStudy.includes("85분"), "오늘 순공시간이 프롬프트에 주입되어야 함");
assert.ok(promptWithStudy.includes("14회독"), "누적 회독수가 프롬프트에 주입되어야 함");
assert.ok(promptWithStudy.includes("승강기 안전점검"), "망각곡선 경보가 프롬프트에 주입되어야 함");

// 8. 시간 경과 실시간 진화 스터디콘 4단계 검증
assert.equal(resolveStudyConeProgress(0).current.level, 1);
assert.equal(resolveStudyConeProgress(15 * 60).current.level, 2);
assert.equal(resolveStudyConeProgress(45 * 60).current.level, 3);
assert.equal(resolveStudyConeProgress(90 * 60).current.level, 4);
assert.equal(resolveStudyConeProgress(0, 4).current.level, 4, "미리보기 레벨 오버라이드 동작");

// 9. 스터디룸 실시간 순공·회독 랭킹 및 앞 순위 추격 계산 검증
const companions = buildMergedRoomCompanions({
  roomType: "SAME_TREE",
  realtimePeers: [],
  myCompanion: {
    id: "me",
    nickname: "나",
    handle: "me",
    regionLabel: "나의 동네",
    status: "focusing",
    subjectLabel: "관계법규",
    baseFocusSeconds: 25 * 60,
    todayRounds: 2,
    coneLevel: 2,
    isLiveRealtime: true,
    isMe: true,
  },
});
const board = computeStudyRoomLeaderboard({
  companions,
  tickOffsetSeconds: 10,
  sortBy: "focus",
});
assert.equal(board.ranked[0].rank, 1, "1위가 최상단에 정렬되어야 함");
assert.ok(board.myRank > 1 && board.nextTarget !== null, "앞 순위 추격 대상이 계산되어야 함");

console.log("ALL PRO-GARDEN DOMAIN ASSERTIONS PASSED (9/9)");
