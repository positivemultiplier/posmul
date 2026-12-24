"use client";

import { useEffect, useState, useTransition } from "react";
import { Flame, Handshake, ScrollText, Shield, Swords, Wheat } from "lucide-react";
import {
  getAiWarlordDiplomacyStateAction,
  sendAiDiplomacyCardAction,
  type AiFactionDiplomacyView,
} from "@/app/actions/ai-diplomacy.actions";
import {
  DEFAULT_GUEST_AI_WARLORDS,
  type GuestAiWarlordTrustState,
} from "@/application/guest-local-engine";
import type { AiDiplomacyCardType } from "@/domain/services/ai-ecosystem-policy";
import { soundEngine } from "../assets/sound-engine";

export interface AiWarlordDiplomacyPanelProps {
  readonly isGuestPreview?: boolean;
  readonly myFactionId?: string | null;
  readonly aiDiplomacyState?: GuestAiWarlordTrustState;
  readonly onGuestDiplomacyCard?: (
    aiFactionId: string,
    card: AiDiplomacyCardType
  ) => { readonly ok: true; readonly accepted: boolean; readonly nextTrust: number; readonly letter: string } | { readonly ok: false; readonly error: string };
}

const CARD_BUTTONS: ReadonlyArray<{
  readonly card: AiDiplomacyCardType;
  readonly label: string;
  readonly hint: string;
  readonly icon: "GRAIN" | "NAP" | "RALLY" | "DISCORD";
}> = [
  { card: "GIFT_GRAIN", label: "군량 1,000 헌납", hint: "신뢰도 상승", icon: "GRAIN" },
  { card: "PROPOSE_NAP", label: "24h 불가침 제안", hint: "신뢰 30+", icon: "NAP" },
  { card: "REQUEST_JOINT_RALLY", label: "공동 공성 요청", hint: "신뢰 60+ · 35% 캡", icon: "RALLY" },
  { card: "SOW_DISCORD", label: "이간계", hint: "신뢰 20+", icon: "DISCORD" },
];

/**
 * 4계층 살아있는 AI 생태계 · Zero-Free-Text 구조화 외교 서신 패널
 * - L1 역사 대적 AI (보라 · 타협 불가) vs L2 외교 중립 군벌 (호박색 · 4종 카드 외교 가능)
 */
export function AiWarlordDiplomacyPanel({
  isGuestPreview = false,
  myFactionId = null,
  aiDiplomacyState,
  onGuestDiplomacyCard,
}: AiWarlordDiplomacyPanelProps = {}) {
  const [serverFactions, setServerFactions] = useState<ReadonlyArray<AiFactionDiplomacyView>>([]);
  const [loading, setLoading] = useState(!isGuestPreview);
  const [lastLetter, setLastLetter] = useState<{
    readonly title: string;
    readonly accepted: boolean;
    readonly text: string;
  } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (isGuestPreview) {
      setLoading(false);
      return;
    }
    let active = true;
    void getAiWarlordDiplomacyStateAction().then((res) => {
      if (!active) return;
      if (res.ok) setServerFactions(res.data);
      else setErrorText(res.error);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isGuestPreview]);

  const factions: ReadonlyArray<AiFactionDiplomacyView> = isGuestPreview
    ? DEFAULT_GUEST_AI_WARLORDS.map((w) => ({
        id: w.id,
        playerId: w.id,
        factionCode: w.factionCode,
        tier: w.tier,
        displayTitle: w.displayTitle,
        diplomacyOpen: w.tier === "L2_WARLORD",
        trustScore: aiDiplomacyState?.trustByFactionId[w.id] ?? w.trustScore,
        betrayalCount: 0,
        activePactCode: aiDiplomacyState?.pactByFactionId[w.id] ?? w.activePactCode,
        isRetired: w.isRetired,
        latestProclamation: w.latestProclamation,
      }))
    : serverFactions;

  const handleSendCard = (faction: AiFactionDiplomacyView, card: AiDiplomacyCardType) => {
    soundEngine.playClick();
    setErrorText(null);
    if (isGuestPreview && onGuestDiplomacyCard) {
      const res = onGuestDiplomacyCard(faction.id, card);
      if (!res.ok) {
        setErrorText(res.error);
        return;
      }
      setLastLetter({
        title: `${faction.displayTitle} 회신 서신 (신뢰도 ${res.nextTrust}/100)`,
        accepted: res.accepted,
        text: res.letter,
      });
      return;
    }
    startTransition(async () => {
      const res = await sendAiDiplomacyCardAction({
        aiFactionId: faction.id,
        card,
        grainOffered: card === "GIFT_GRAIN" ? 1000 : undefined,
      });
      if (!res.ok) {
        setErrorText(res.error);
        return;
      }
      setServerFactions(res.data.factions);
      setLastLetter({
        title: `${faction.displayTitle} 회신 서신 (신뢰도 ${res.data.nextTrust}/100)`,
        accepted: res.data.accepted,
        text: res.data.letter,
      });
    });
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-ink-950/90 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
          <ScrollText className="h-3.5 w-3.5" />
          삼국 AI 군웅 · 중립 군벌 외교 서신
        </span>
        <span className="text-[10px] text-bronze-300">
          중립 군벌(호박색)과 동맹·협공 가능
        </span>
      </div>

      {lastLetter && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            lastLetter.accepted
              ? "border-emerald-400/50 bg-emerald-950/55 text-emerald-100"
              : "border-amber-400/50 bg-amber-950/55 text-amber-100"
          }`}
        >
          <p className="font-bold">{lastLetter.title}</p>
          <p className="mt-0.5 leading-relaxed">&ldquo;{lastLetter.text}&rdquo;</p>
        </div>
      )}

      {errorText && (
        <p className="rounded border border-red-500/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200">
          {errorText}
        </p>
      )}

      {loading ? (
        <p className="py-3 text-center text-xs text-bronze-300">중원 AI 세력 첩보를 불러오는 중...</p>
      ) : factions.length === 0 ? (
        <p className="py-3 text-center text-xs text-bronze-300">
          활성 AI 군웅 데이터가 아직 초기화되지 않았습니다.
        </p>
      ) : (
        <div className="space-y-2">
          {factions.map((f) => {
            const isWarlord = f.tier === "L2_WARLORD";
            const normMy = (myFactionId ?? "").toUpperCase();
            const normTitle = f.displayTitle ?? "";
            const isOwnFaction =
              (normMy === "SHU" && (normTitle.includes("유비") || normTitle.includes("촉"))) ||
              (normMy === "WEI" && (normTitle.includes("조조") || normTitle.includes("위"))) ||
              (normMy === "WU" && (normTitle.includes("손권") || normTitle.includes("오")));
            // D-14 단일 출처: 신뢰도 0이면 게이지 0%, 100이면 100% 직관 스케일!
            const trustPct = Math.max(0, Math.min(100, f.trustScore));
            return (
              <div
                key={f.id}
                className={`rounded-lg border p-2.5 ${
                  isOwnFaction
                    ? "border-emerald-400/45 bg-emerald-950/20"
                    : isWarlord
                      ? "border-amber-400/45 bg-amber-950/20"
                      : "border-purple-400/35 bg-purple-950/20"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        isOwnFaction
                          ? "border-emerald-400/70 bg-emerald-950/80 text-emerald-200"
                          : isWarlord
                            ? "border-amber-400/70 bg-amber-950/80 text-amber-200"
                            : "border-purple-400/70 bg-purple-950/80 text-purple-200"
                      }`}
                    >
                      {isOwnFaction ? "본 진영 대군주" : isWarlord ? "중립 군벌" : "역사 대적 AI"}
                    </span>
                    <span className="text-xs font-bold text-white">{f.displayTitle}</span>
                    {f.activePactCode && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {f.activePactCode === "NAP_24H" ? "24h 불가침" : "공동 공성 맹약"}
                      </span>
                    )}
                    {f.isRetired && (
                      <span className="rounded bg-slate-700/70 px-1.5 py-0.5 text-[10px] text-slate-300">
                        양위 퇴장
                      </span>
                    )}
                  </div>
                  {isWarlord || isOwnFaction ? (
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="text-bronze-300">신뢰도</span>
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-800">
                        <div
                          className={`h-full ${f.trustScore >= 30 ? "bg-emerald-400" : f.trustScore < 0 ? "bg-red-400" : "bg-amber-400"}`}
                          style={{ width: `${trustPct}%` }}
                        />
                      </div>
                      <span className="font-mono font-bold text-imperial-parchment">{f.trustScore}</span>
                    </div>
                  ) : (
                    <span className="rounded border border-rose-400/40 bg-rose-950/50 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                      적대 대적 · 외교 불가
                    </span>
                  )}
                </div>

                {f.latestProclamation && (
                  <p className="mt-1.5 text-[11px] italic text-bronze-200/90">
                    &ldquo;{f.latestProclamation}&rdquo;
                  </p>
                )}

                {isWarlord && !f.isRetired ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CARD_BUTTONS.map((btn) => (
                      <button
                        key={btn.card}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSendCard(f, btn.card)}
                        title={btn.hint}
                        className="flex items-center gap-1 rounded border border-amber-400/50 bg-ink-900 px-2 py-1 text-[10px] font-bold text-amber-200 transition hover:border-amber-300 hover:bg-amber-950/60 disabled:opacity-40"
                      >
                        {btn.icon === "GRAIN" && <Wheat className="h-3 w-3" />}
                        {btn.icon === "NAP" && <Shield className="h-3 w-3" />}
                        {btn.icon === "RALLY" && <Swords className="h-3 w-3" />}
                        {btn.icon === "DISCORD" && <Flame className="h-3 w-3" />}
                        <span>{btn.label}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`mt-1.5 flex items-center gap-1 text-[10px] ${isOwnFaction ? "text-emerald-200/90" : "text-purple-200/80"}`}>
                    <Handshake className="h-3 w-3" />
                    <span>
                      {isOwnFaction
                        ? "같은 진영의 대군주 세력입니다 · 연합 전선으로 중원을 평정하세요."
                        : "역사 대적 AI 군단은 외교 타협 불가 · 오직 토벌 대상으로 격파하세요."}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
