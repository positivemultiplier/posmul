import {
  evaluateSquadHudReadiness,
  getTroopHudBadgeMeta,
  MIN_MARCH_STAMINA,
} from "../services/squad-hud-badge-policy";

describe("squad-hud-badge-policy (우측 부대 퀵 HUD 병종 배지 & 저체력 경고)", () => {
  test("5대 병종(기/방/궁/창/공) 1글자 배지와 풀네임을 정확히 매핑한다", () => {
    expect(getTroopHudBadgeMeta("CAVALRY").shortChar).toBe("기");
    expect(getTroopHudBadgeMeta("SHIELD").shortChar).toBe("방");
    expect(getTroopHudBadgeMeta("ARCHER").shortChar).toBe("궁");
    expect(getTroopHudBadgeMeta("SPEAR").shortChar).toBe("창");
    expect(getTroopHudBadgeMeta("SIEGE").shortChar).toBe("공");
    expect(getTroopHudBadgeMeta(undefined).shortChar).toBe("창");
  });

  test("체력이 20 미만이면 저체력 경고와 출진 불가로 판정한다", () => {
    const res = evaluateSquadHudReadiness({
      hasCommander: true,
      troopsCount: 2500,
      maxTroops: 3000,
      stamina: MIN_MARCH_STAMINA - 5,
      isIdle: true,
    });

    expect(res.isLowStamina).toBe(true);
    expect(res.isWounded).toBe(false);
    expect(res.canMarchNow).toBe(false);
    expect(res.tooltipWarning).toContain("출진 불가");
  });

  test("병력이 50% 미만이면 중상 경고를 반환하고 정상 부대는 출진 가능으로 판정한다", () => {
    const wounded = evaluateSquadHudReadiness({
      hasCommander: true,
      troopsCount: 1000,
      maxTroops: 3000,
      stamina: 80,
      isIdle: true,
    });
    expect(wounded.isWounded).toBe(true);
    expect(wounded.tooltipWarning).toContain("중상");

    const ready = evaluateSquadHudReadiness({
      hasCommander: true,
      troopsCount: 3000,
      maxTroops: 3000,
      stamina: 100,
      isIdle: true,
    });
    expect(ready.canMarchNow).toBe(true);
    expect(ready.tooltipWarning).toBeNull();
  });
});
