import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LOUNGE_ECONOMY_POLICY,
  buildDefaultLoungeNickname,
  canChangeLeague,
  computeChaseGap,
  computeWeeklyScore,
  formatWeekRemainingLabel,
  getKstLogicalDateISO,
  getKstPacemakerWeekKey,
  getWeekRemainingMs,
  validatePledgeMessage,
} from "../ranking-policy";

describe("lounge ranking-policy 도메인 규칙", () => {
  it("주간 페이스메이커 점수를 가중치(O/X +3, 회독 +5, 스캔 +4, 다짐 +2)대로 계산한다", () => {
    const score = computeWeeklyScore({
      oxGraduatedCount: 4, // 12
      roundsCompletedCount: 2, // 10
      scansCount: 3, // 12
      pledgeDaysCount: 5, // 10
    });
    assert.equal(score, 44);

    // 음수/소수 입력은 안전하게 0 이상 정수로 정규화
    const clamped = computeWeeklyScore({
      oxGraduatedCount: -2,
      roundsCompletedCount: 1.9,
      scansCount: 0,
      pledgeDaysCount: 1,
    });
    assert.equal(clamped, 7);
  });

  it("앞 순위와의 점수 차이를 약점 O/X 개수로 환산한다", () => {
    const gap1 = computeChaseGap({ myRank: 5, myScore: 20, aheadScore: 27 });
    assert.equal(gap1.isLeader, false);
    assert.equal(gap1.pointsGap, 7);
    assert.equal(gap1.oxNeeded, 3); // ceil(7 / 3) = 3
    assert.equal(gap1.label, "앞 순위까지 약점 O/X 3개");

    const tied = computeChaseGap({ myRank: 3, myScore: 30, aheadScore: 30 });
    assert.equal(tied.oxNeeded, 1);
    assert.equal(tied.label, "앞 순위까지 약점 O/X 1개");

    const leader = computeChaseGap({ myRank: 1, myScore: 50, aheadScore: null });
    assert.equal(leader.isLeader, true);
    assert.equal(leader.oxNeeded, 0);
  });

  it("KST 04:00 경계 기준으로 논리 일자와 월요일 04:00 주차 키를 정확히 계산한다", () => {
    // 2026-12-21(월) 03:59 KST = 2026-12-20T18:59:00Z -> 아직 일요일(이전 주)
    const beforeReset = new Date("2026-12-20T18:59:00.000Z");
    assert.equal(getKstLogicalDateISO(beforeReset), "2026-12-20");
    assert.equal(getKstPacemakerWeekKey(beforeReset), "2026-W51");

    // 2026-12-21(월) 04:00 KST = 2026-12-20T19:00:00Z -> 새 주 시작(월요일)
    const atReset = new Date("2026-12-20T19:00:00.000Z");
    assert.equal(getKstLogicalDateISO(atReset), "2026-12-21");
    assert.equal(getKstPacemakerWeekKey(atReset), "2026-W52");

    // 월요일 04:00 정각에는 정확히 7일(604,800,000ms) 남아야 한다
    const remMs = getWeekRemainingMs(atReset);
    assert.equal(remMs, 7 * 24 * 60 * 60 * 1000);
    assert.equal(formatWeekRemainingLabel(remMs), "7일 00:00:00");

    // 직전 1분(03:59 KST)에는 정확히 1분 남아야 한다
    const remBefore = getWeekRemainingMs(beforeReset);
    assert.equal(remBefore, 60 * 1000);
    assert.equal(formatWeekRemainingLabel(remBefore), "00:01:00");
  });

  it("리그 변경 주 1회(7일) 제한을 검증한다", () => {
    const now = new Date("2026-12-22T00:00:00.000Z");
    assert.equal(canChangeLeague(null, now).allowed, true);

    const threeDaysAgo = new Date("2026-12-19T00:00:00.000Z").toISOString();
    const blocked = canChangeLeague(threeDaysAgo, now);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remainingDays, 4);

    const eightDaysAgo = new Date("2026-12-14T00:00:00.000Z").toISOString();
    assert.equal(canChangeLeague(eightDaysAgo, now).allowed, true);
  });

  it("오늘의 한 줄 다짐에서 길이·URL·오픈채팅·반복문자 스팸을 차단한다", () => {
    assert.equal(validatePledgeMessage("민법 채권법 약점 5개만 끝내고 잡니다").valid, true);
    assert.equal(validatePledgeMessage("아").valid, false);
    assert.equal(validatePledgeMessage("a".repeat(61)).valid, false);
    assert.equal(validatePledgeMessage("같이 공부해요 https://open.kakao.com/o/test").valid, false);
    assert.equal(validatePledgeMessage("open.kakao 로 오세요").valid, false);
    assert.equal(validatePledgeMessage("ㅋㅋㅋㅋㅋㅋ 오늘 파이팅").valid, false);
  });

  it("경제 불변식(일일 300 PMP 상한 · PMC 직접 지급 금지) 및 기본 닉네임을 보장한다", () => {
    assert.equal(LOUNGE_ECONOMY_POLICY.DAILY_PMP_CAP, 300);
    assert.equal(LOUNGE_ECONOMY_POLICY.ALLOW_DIRECT_PMC, false);
    assert.equal(buildDefaultLoungeNickname("a9f1-82bc-1234"), "수험생_A9F1");
  });
});
