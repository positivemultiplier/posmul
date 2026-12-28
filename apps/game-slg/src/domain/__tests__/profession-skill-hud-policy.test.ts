import { getFieldSkillsForProfession } from "../services/profession-field-skills";
import { summarizeProfessionFieldSkillHud } from "../services/profession-skill-hud-policy";

describe("profession-skill-hud-policy (6대 직업 전장 스킬 실시간 쿨타임·배지)", () => {
  const skills = getFieldSkillsForProfession("STRATEGIST");
  const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);

  test("모든 직업 스킬이 준비 완료면 준비 개수(N/N)를 표시하고 쿨타임이 없다", () => {
    const summary = summarizeProfessionFieldSkillHud({
      fieldSkills: skills,
      cooldowns: {},
      nowMs,
    });

    expect(summary.totalCount).toBe(skills.length);
    expect(summary.readyCount).toBe(skills.length);
    expect(summary.hasAnyCooldown).toBe(false);
    expect(summary.pillBadgeText).toBe(`${skills.length}/${skills.length}`);
  });

  test("모든 스킬이 쿨타임 중이면 가장 빨리 풀리는 잔여 시간을 알약 배지로 표시한다", () => {
    const cooldowns: Record<string, number> = {};
    skills.forEach((sk, idx) => {
      // 첫 번째 스킬은 25초 남게, 나머지는 50초 남게 설정
      const remain = idx === 0 ? 25 : 50;
      cooldowns[sk.id] = nowMs - (sk.cooldownSec - remain) * 1000;
    });

    const summary = summarizeProfessionFieldSkillHud({
      fieldSkills: skills,
      cooldowns,
      nowMs,
    });

    expect(summary.readyCount).toBe(0);
    expect(summary.hasAnyCooldown).toBe(true);
    expect(summary.shortestCooldownSec).toBe(25);
    expect(summary.pillBadgeText).toBe("25초");
  });

  test("직업 미선택(빈 목록)이면 배지를 노출하지 않는다", () => {
    const summary = summarizeProfessionFieldSkillHud({
      fieldSkills: [],
      cooldowns: {},
      nowMs,
    });

    expect(summary.pillBadgeText).toBeNull();
    expect(summary.hasAnyCooldown).toBe(false);
  });
});
