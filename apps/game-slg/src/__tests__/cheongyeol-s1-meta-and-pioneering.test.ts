import {
  CASTLE_UPGRADE_PRIORITY,
  recommendCoexistingS1Decks,
  S1_META_DECKS,
  S1_PIONEERING_TIMELINE,
  S1_TOP_GENERALS_USAGE,
  S1_TOP_TACTICS_USAGE,
} from "@/domain/services/cheongyeol-s1-meta-and-pioneering";

describe("cheongyeol-s1-meta-and-pioneering (S1 공존덱 · 1~4일차 개척 · 내정 우선순위)", () => {
  it("공식 S1 메타 데이터 카탈로그 무결성 확인", () => {
    expect(S1_META_DECKS).toHaveLength(5);
    expect(S1_PIONEERING_TIMELINE).toHaveLength(4);
    expect(CASTLE_UPGRADE_PRIORITY).toHaveLength(9);
    expect(S1_TOP_GENERALS_USAGE[0]?.name).toBe("조조");
    expect(S1_TOP_TACTICS_USAGE[0]?.name).toBe("허점공략");
  });

  it("보유 무장 기반 비중복 S1 공존덱 추천 검증", () => {
    const recs = recommendCoexistingS1Decks(["유비", "관우", "장비", "조조", "곽가", "순욱"]);
    expect(recs.length).toBeGreaterThanOrEqual(2);
    expect(recs[0]?.ownedCount).toBe(3);
    expect(recs[1]?.ownedCount).toBe(3);
    // 모든 추천 덱 사이에 중복 무장이 없어야 함
    const allGenerals = recs.flatMap((r) => [...r.deck.generals]);
    expect(new Set(allGenerals).size).toBe(allGenerals.length);
  });
});
