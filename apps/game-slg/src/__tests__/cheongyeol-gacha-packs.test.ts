import {
  OFFICIAL_FIVE_STAR_PITY,
  rollOfficialHegemonyPack,
  S1_HEGEMONY_CARD_PACKS,
} from "@/domain/services/cheongyeol-gacha-packs";

describe("cheongyeol-gacha-packs (Sprint 15: 패업 한정 카드팩 6종 · 20회 천장)", () => {
  it("S1 패업 한정 카드팩 6종 및 20회 5성 천장 확정 검증", () => {
    expect(S1_HEGEMONY_CARD_PACKS).toHaveLength(6);
    expect(OFFICIAL_FIVE_STAR_PITY).toBe(20);

    // 19스택 상태에서 1회 모집 시 반드시 20회 천장 5성 확정 + 스택 0 초기화
    const res = rollOfficialHegemonyPack({
      packId: "PACK_4_CHIBI",
      currentPityCounter: 19,
      rollCount: 1,
      seed: "pity-test",
    });
    expect(res).toHaveLength(1);
    expect(res[0]?.rarity).toBe(5);
    expect(res[0]?.wasPityTriggered).toBe(true);
    expect(res[0]?.nextPityCounter).toBe(0);
  });
});
