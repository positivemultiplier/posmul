"use client";

import { useMemo, useState } from "react";
import { CalendarCheck2, Gift, Mail, ShieldCheck, ShoppingBag, Sparkles, X } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  DAILY_CHECKIN_REWARDS,
  getPeaceShieldRemainingSeconds,
  MERIT_SHOP_ITEMS,
} from "@/domain/services/slg-mega-systems";
import { soundEngine } from "../assets/sound-engine";

interface MailCheckinMeritModalProps {
  readonly player: PlayerEntity;
  readonly isPending: boolean;
  readonly onClaimMail: (mailId: string) => void;
  readonly onDailyCheckin: () => void;
  readonly onBuyMeritShop: (itemId: string) => void;
  readonly onActivatePeaceShield: () => void;
  readonly onClose: () => void;
}

type MailFilter = "ALL" | "UNCLAIMED" | "CLAIMED";

/**
 * Sprint 62: 통합 [패업 복지함] 모달
 * - 황실 조서·옥새 전용 수묵화 헤더 + 7일 출석 진행률 바 + 서신함 필터/미수령 총합 + 전공 상점 교환 가능 하이라이트
 */
export function MailCheckinMeritModal({
  player,
  isPending,
  onClaimMail,
  onDailyCheckin,
  onBuyMeritShop,
  onActivatePeaceShield,
  onClose,
}: MailCheckinMeritModalProps) {
  const [tab, setTab] = useState<"CHECKIN" | "MAIL" | "SHOP">("CHECKIN");
  const [mailFilter, setMailFilter] = useState<MailFilter>("ALL");

  const todayStr = new Date().toISOString().slice(0, 10);
  const checkedToday = player.lastCheckinDate === todayStr;
  const streak = player.checkinStreak ?? 0;
  const nextDay = (streak % 7) + 1;
  const checkinPct = Math.min(100, Math.round((Math.min(7, streak) / 7) * 100));
  const mailbox = useMemo(() => player.mailbox ?? [], [player.mailbox]);
  const unclaimedCount = mailbox.filter((m) => !m.claimed).length;
  const merit = player.meritPoints ?? 0;
  const shieldSec = getPeaceShieldRemainingSeconds(player.peaceShieldUntil);
  const peaceShieldGoldCost = 400;
  const canAffordShield = player.resources.gold >= peaceShieldGoldCost;

  const filteredMails = useMemo(() => {
    if (mailFilter === "UNCLAIMED") return mailbox.filter((m) => !m.claimed);
    if (mailFilter === "CLAIMED") return mailbox.filter((m) => m.claimed);
    return mailbox;
  }, [mailbox, mailFilter]);

  const unclaimedTotals = useMemo(() => {
    let gold = 0;
    let food = 0;
    let tacticPoints = 0;
    let troops = 0;
    for (const m of mailbox) {
      if (m.claimed) continue;
      gold += m.gold ?? 0;
      food += m.food ?? 0;
      tacticPoints += m.tacticPoints ?? 0;
      troops += m.troops ?? 0;
    }
    return { gold, food, tacticPoints, troops };
  }, [mailbox]);

  const affordableCount = MERIT_SHOP_ITEMS.filter((item) => merit >= item.cost).length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 황실 조서·옥새 전용 수묵 아트 헤더 */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/imperial-scroll-bg.jpg')" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#0C1018]/78 via-[#151822]/42 to-[#1D1510]/68 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded border border-[#DFC186]/55 bg-[#1B1510]/80 text-[#F0D395]">
                <Gift className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-black text-[#FFF7E2] drop-shadow">
                패업 복지함 · 서신 · 전공 상점
              </h2>
              <div className="flex border border-[#BDA06E]/50 bg-[#10151E]/85 text-xs">
                {(
                  [
                    { id: "CHECKIN", label: checkedToday ? "7일 출석" : "7일 출석 ●" },
                    { id: "MAIL", label: unclaimedCount > 0 ? `서신함 (${unclaimedCount})` : "서신함" },
                    { id: "SHOP", label: `전공 상점 (${merit.toLocaleString()})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setTab(t.id);
                    }}
                    className={`px-3 py-1 font-bold transition ${
                      tab === t.id ? "tactics-btn-gold" : "text-[#E4ECF5] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded border border-[#BDA06E]/35 bg-black/50 p-1 text-[#E5CFA0] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* 상단 면전패(휴전 보호막 6시간) 상시 배너 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-sky-400/45 bg-sky-950/30 p-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-sky-300" />
              <div>
                <p className="text-xs font-bold text-sky-100">
                  면전패 (6시간 휴전 보호막)
                  {shieldSec > 0 && (
                    <span className="ml-2 rounded bg-sky-900/80 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      발동 중 · 남은 {Math.floor(shieldSec / 3600)}시간 {Math.floor((shieldSec % 3600) / 60)}분
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-sky-200/80">
                  발동 중에는 모든 적 군주의 영토 침공으로부터 안전하게 보호됩니다.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isPending || !canAffordShield}
              title={
                canAffordShield
                  ? "금화 400을 소모해 6시간 휴전 보호막을 발동합니다"
                  : `금화가 부족합니다 (보유 ${player.resources.gold.toLocaleString()} / 필요 ${peaceShieldGoldCost})`
              }
              onClick={onActivatePeaceShield}
              className="rounded-[2px] border border-sky-400/60 bg-sky-900/50 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-800/60 disabled:opacity-45"
            >
              {canAffordShield
                ? `면전패 발동 (금화 ${peaceShieldGoldCost})`
                : `금화 ${peaceShieldGoldCost} 부족`}
            </button>
          </div>

          {tab === "CHECKIN" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                    <CalendarCheck2 className="h-4 w-4" />
                    7일 패업 출석부 (누적 {Math.min(7, streak)}/7일 · 매일 전공 +120 · 7일차 5★ 전설 보물!)
                  </span>
                  <div className="h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
                      style={{ width: `${checkinPct}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending || checkedToday}
                  onClick={onDailyCheckin}
                  className="tactics-btn-gold rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45"
                >
                  {checkedToday ? "오늘 출석 완료" : `${nextDay}일차 출석 보상 받기`}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DAILY_CHECKIN_REWARDS.map((r) => {
                  const done = checkedToday ? r.day <= streak : r.day < nextDay;
                  const isTodayTarget = !checkedToday && r.day === nextDay;
                  return (
                    <div
                      key={r.day}
                      className={`rounded-[2px] border p-2.5 text-center ${
                        r.day === 7 ? "sm:col-span-2" : ""
                      } ${
                        isTodayTarget
                          ? "border-[#F0D395] bg-[#302819] shadow"
                          : done
                            ? "border-emerald-500/45 bg-emerald-950/30 opacity-80"
                            : "border-[#4A5B6E]/60 bg-[#141A22]"
                      }`}
                    >
                      <p className="font-mono text-[10px] font-bold text-[#DFC186]">{r.day}일차</p>
                      <p className="mt-1 text-xs font-bold text-[#FFF7E2]">{r.title}</p>
                      <p className="mt-1 rounded bg-[#1E2631] px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {r.badge}
                      </p>
                      <p className="mt-1 text-[9px] text-[#9EB0C4]">
                        {done ? "✓ 수령 완료" : isTodayTarget ? "🎁 오늘 수령 가능" : "대기"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "MAIL" && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                    <Mail className="h-4 w-4" />
                    군주 서신함 ({mailbox.length}건 · 미수령 {unclaimedCount}건)
                  </span>
                  <div className="flex gap-1 text-[10.5px]">
                    {(
                      [
                        { id: "ALL", label: "전체" },
                        { id: "UNCLAIMED", label: `미수령 (${unclaimedCount})` },
                        { id: "CLAIMED", label: "수령 완료" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setMailFilter(f.id);
                        }}
                        className={`rounded border px-2 py-0.5 font-bold transition ${
                          mailFilter === f.id
                            ? "border-[#F0D395] bg-[#D9AE57] text-[#11161F]"
                            : "border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                {unclaimedCount > 0 && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => onClaimMail("ALL")}
                    className="tactics-btn-gold rounded-[2px] px-3.5 py-1 text-xs font-bold disabled:opacity-45"
                  >
                    전체 일괄 수령 ({unclaimedCount})
                  </button>
                )}
              </div>

              {unclaimedCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded border border-amber-400/35 bg-amber-950/25 px-3 py-1.5 font-mono text-[10.5px] text-amber-200">
                  <span className="font-sans font-bold text-[#F0D395]">미수령 총합:</span>
                  {unclaimedTotals.gold > 0 && <span>금화 +{unclaimedTotals.gold.toLocaleString()}</span>}
                  {unclaimedTotals.food > 0 && <span>식량 +{unclaimedTotals.food.toLocaleString()}</span>}
                  {unclaimedTotals.tacticPoints > 0 && <span>전법점 +{unclaimedTotals.tacticPoints.toLocaleString()}</span>}
                  {unclaimedTotals.troops > 0 && <span>예비병 +{unclaimedTotals.troops.toLocaleString()}</span>}
                </div>
              )}

              {filteredMails.length === 0 ? (
                <p className="rounded-[2px] border border-[#3E4C5C] bg-[#141A22] py-8 text-center text-xs text-[#9EB0C4]">
                  {mailFilter === "UNCLAIMED"
                    ? "미수령 서신이 없습니다."
                    : "도착한 서신이 없습니다."}
                </p>
              ) : (
                filteredMails.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 rounded-[2px] border p-3 ${
                      m.claimed
                        ? "border-[#3E4C5C]/50 bg-[#141A22]/70 opacity-65"
                        : "border-[#DFC186]/50 bg-[#1D242E]"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#FFF7E2]">{m.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#C4D0DC]">{m.body}</p>
                      <p className="mt-1 font-mono text-[10px] text-[#F0D395]">
                        {m.gold ? `금화+${m.gold} ` : ""}
                        {m.food ? `식량+${m.food} ` : ""}
                        {m.tacticPoints ? `전법점+${m.tacticPoints} ` : ""}
                        {m.troops ? `예비병+${m.troops}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending || m.claimed}
                      onClick={() => onClaimMail(m.id)}
                      className="tactics-btn-gold shrink-0 rounded-[2px] px-3 py-1.5 text-[11px] font-bold disabled:opacity-40"
                    >
                      {m.claimed ? "수령 완료" : "수령"}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "SHOP" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <ShoppingBag className="h-4 w-4" />
                  전공 훈공 상점 (보유 전공:{" "}
                  <strong className="font-mono text-emerald-300">{merit.toLocaleString()}</strong> · 교환 가능{" "}
                  <strong className="font-mono text-amber-200">{affordableCount}종</strong>)
                </span>
                <span className="text-[10px] text-[#9EB0C4]">출석·전투·공성으로 전공 획득</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MERIT_SHOP_ITEMS.map((item) => {
                  const canAfford = merit >= item.cost;
                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between rounded-[2px] border p-3 transition ${
                        canAfford
                          ? "border-emerald-400/50 bg-[#152028]"
                          : "border-[#4A5B6E]/60 bg-[#141A22] opacity-80"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#FFF7E2]">{item.name}</span>
                          <div className="flex items-center gap-1">
                            {canAfford && (
                              <span className="rounded border border-emerald-400/50 bg-emerald-950/70 px-1.5 py-0.5 text-[9px] font-black text-emerald-200">
                                교환 가능
                              </span>
                            )}
                            <span className="rounded bg-[#2C2518] px-1.5 py-0.5 text-[9px] font-bold text-[#F0D395]">
                              {item.badge}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-[11px] text-[#C4D0DC]">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isPending || !canAfford}
                        onClick={() => onBuyMeritShop(item.id)}
                        className="tactics-btn-gold mt-2.5 flex w-full items-center justify-center gap-1 rounded-[2px] py-1.5 text-xs font-bold disabled:opacity-40"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {canAfford
                          ? `전공 ${item.cost.toLocaleString()} 교환`
                          : `전공 ${(item.cost - merit).toLocaleString()} 부족`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
