"use client";

import { useEffect, useMemo, useState } from "react";
import { Megaphone } from "lucide-react";
import { subscribeSharedClock } from "../hooks/useSharedClock";
import type { CityEntity, PlayerEntity } from "@/domain/entities/game-models";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";

interface WorldTickerBarProps {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
}

/** 실시간 천하 전황 속보 티커 (기부 성채 공방전 · AI 군웅 동향 · 전략 팁) */
export function WorldTickerBar({ cities, players }: WorldTickerBarProps) {
  const messages = useMemo(() => {
    const list: string[] = [];
    for (const c of cities) {
      const don = resolveCityDonationInfo(c);
      if (c.status === "HOLDING") {
        list.push(
          `【긴급 공방】 ${c.name} 수성 카운트다운 진행 중! 물품 '${don.itemLabel}' · 기부처 '${don.recipientLabel}'`
        );
      } else if (c.status === "DONATED" && c.bounty?.winnerLabel) {
        list.push(
          `【기부 확정】 ${c.bounty.winnerLabel} 명의로 ${c.name} '${don.itemLabel}' → 기부처 '${don.recipientLabel}' 전달 확정!`
        );
      } else if (c.bounty) {
        list.push(
          `【기부 성채 개방】 ${c.name} 점령·수성 시 '${don.itemLabel}'(${don.valueKrw.toLocaleString()}원) → 기부처 '${don.recipientLabel}' 전달!`
        );
      }
    }
    const aiCount = players.filter((p) => p.factionType === "AI").length;
    const userCount = players.filter((p) => p.factionType === "USER").length;
    list.push(`【천하 대세】 현재 군주 ${userCount}명 · AI 군웅 ${aiCount}세력이 중원 패권을 두고 격돌 중입니다.`);
    list.push("【병법 팁】 동일 국가 3장수 편성 시 국가 시너지 +10%, 도원결의·오호대장군 조합 시 강력 인연이 발동합니다!");
    return list;
  }, [cities, players]);

  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (messages.length <= 1) return;
    return subscribeSharedClock(() => setIdx((p) => (p + 1) % messages.length), 5200);
  }, [messages.length]);

  const current = messages[idx % Math.max(1, messages.length)] ?? "";

  return (
    <div className="pointer-events-none flex items-center justify-center bg-gradient-to-r from-transparent via-ink-950/85 to-transparent px-4 py-1 text-[11px] text-amber-200/90 backdrop-blur-sm">
      <Megaphone className="mr-1.5 h-3.5 w-3.5 shrink-0 text-imperial-gold" />
      <span className="truncate font-medium tracking-tight">{current}</span>
    </div>
  );
}
