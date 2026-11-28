"use client";

import { useState } from "react";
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

/** 통합 [패업 복지함] 모달: 군주 서신함 · 7일 패업 출석부 · 전공 상점 · 면전패 휴전 보호막 */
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const checkedToday = player.lastCheckinDate === todayStr;
  const streak = player.checkinStreak ?? 0;
  const nextDay = (streak % 7) + 1;
  const mailbox = player.mailbox ?? [];
  const unclaimedCount = mailbox.filter((m) => !m.claimed).length;
  const merit = player.meritPoints ?? 0;
  const shieldSec = getPeaceShieldRemainingSeconds(player.peaceShieldUntil);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/60">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Gift className="h-4 w-4 text-[#F0D395]" />
            <h2 className="text-sm font-bold text-[#FFF7E2]">패업 복지함 · 서신 · 전공 상점</h2>
            <div className="flex border border-[#4A5B6E]/60 bg-[#131921] text-xs">
              {(
                [
                  { id: "CHECKIN", label: checkedToday ? "7일 출석" : "7일 출석 ●" },
                  { id: "MAIL", label: unclaimedCount > 0 ? `서신함 (${unclaimedCount})` : "서신함" },
                  { id: "SHOP", label: `전공 상점 (${merit})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { soundEngine.playClick(); setTab(t.id); }}
                  className={`px-3 py-1 font-bold transition ${
                    tab === t.id ? "tactics-btn-gold" : "text-[#AEB9C6] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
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
                <p className="text-[10px] text-sky-200/80">발동 중에는 모든 적 군주의 영토 침공으로부터 안전하게 보호됩니다.</p>
              </div>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={onActivatePeaceShield}
              className="rounded-[2px] border border-sky-400/60 bg-sky-900/50 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-800/60 disabled:opacity-45"
            >
              면전패 발동 (금화 400)
            </button>
          </div>

          {tab === "CHECKIN" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <CalendarCheck2 className="h-4 w-4" />
                  7일 패업 출석부 (매일 출석 시 전공 +120 보너스 · 7일차 5★ 전설 보물 확정!)
                </span>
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
                          ? "border-[#F0D395] bg-[#302819]"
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
                        {done ? "수령 완료" : isTodayTarget ? "오늘 수령 가능" : "대기"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "MAIL" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <Mail className="h-4 w-4" />
                  군주 서신함 ({mailbox.length}건 · 미수령 {unclaimedCount}건)
                </span>
                {unclaimedCount > 0 && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => onClaimMail("ALL")}
                    className="tactics-btn-gold rounded-[2px] px-3.5 py-1 text-xs font-bold disabled:opacity-45"
                  >
                    전체 일괄 수령
                  </button>
                )}
              </div>

              {mailbox.length === 0 ? (
                <p className="rounded-[2px] border border-[#3E4C5C] bg-[#141A22] py-8 text-center text-xs text-[#9EB0C4]">
                  도착한 서신이 없습니다.
                </p>
              ) : (
                mailbox.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 rounded-[2px] border p-3 ${
                      m.claimed ? "border-[#3E4C5C]/50 bg-[#141A22]/70 opacity-65" : "border-[#DFC186]/50 bg-[#1D242E]"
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
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
                  <ShoppingBag className="h-4 w-4" />
                  전공 훈공 상점 (보유 전공: <strong className="font-mono text-emerald-300">{merit.toLocaleString()}</strong>)
                </span>
                <span className="text-[10px] text-[#9EB0C4]">출석·전투·공성으로 전공 획득</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MERIT_SHOP_ITEMS.map((item) => (
                  <div key={item.id} className="flex flex-col justify-between rounded-[2px] border border-[#4A5B6E]/65 bg-[#151C24] p-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#FFF7E2]">{item.name}</span>
                        <span className="rounded bg-[#2C2518] px-1.5 py-0.5 text-[9px] font-bold text-[#F0D395]">
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#C4D0DC]">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending || merit < item.cost}
                      onClick={() => onBuyMeritShop(item.id)}
                      className="tactics-btn-gold mt-2.5 flex w-full items-center justify-center gap-1 rounded-[2px] py-1.5 text-xs font-bold disabled:opacity-40"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      전공 {item.cost} 교환
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
