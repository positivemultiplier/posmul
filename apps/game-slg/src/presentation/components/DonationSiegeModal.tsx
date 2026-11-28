"use client";

import { Gift, MapPin, Sparkles, Trophy, X } from "lucide-react";
import type { CityEntity, PlayerEntity } from "@/domain/entities/game-models";
import { getRemainingHoldSeconds } from "@/domain/services/city-siege-policy";

interface DonationSiegeModalProps {
  readonly cities: ReadonlyArray<CityEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly onFocusCity: (q: number, r: number) => void;
  readonly onClose: () => void;
}

export function DonationSiegeModal({
  cities,
  playersById,
  onFocusCity,
  onClose,
}: DonationSiegeModalProps) {
  const nowMs = Date.now();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-imperial-gold/40 bg-ink-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-bronze-500/30 px-4 py-3">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-imperial-gold" />
            <div>
              <h2 className="text-base font-bold text-imperial-gold">중원 5대 기부 성채 현황</h2>
              <p className="text-[11px] text-bronze-300">
                성채 함락 후 수성 카운트다운을 지켜내면 점령자/연맹 명의로 실제 기부물품이 전달됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-bronze-300 hover:bg-ink-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {/* Phase 2 예측 마켓 연동 미리보기 배너 */}
          <div className="rounded-xl border border-sky-500/35 bg-sky-950/35 p-3 text-xs text-sky-200">
            <div className="flex items-center gap-1.5 font-bold text-sky-300">
              <Sparkles className="h-4 w-4" />
              PosMul 예측 마켓 연동 예정 (Phase 2)
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-sky-200/80">
              &ldquo;누가 이 성채를 최종 수성할 것인가?&rdquo; 예측 게임이 PosMul 본진과 연결되어,
              PMP 예측 적중 시 유일하게 PMC가 발행됩니다. (공성 전 마감 · 타 세력 역베팅 차단)
            </p>
          </div>

          {cities.map((city) => {
            const owner = city.ownerPlayerId ? playersById.get(city.ownerPlayerId) : null;
            const remain = getRemainingHoldSeconds(city, nowMs);
            const durPct = Math.round((city.currentDurability / Math.max(1, city.maxDurability)) * 100);

            return (
              <div
                key={city.id}
                className="rounded-xl border border-bronze-500/30 bg-ink-950/90 p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{city.name}</span>
                      <span className="text-xs text-bronze-300">{city.regionName}</span>
                      <StatusBadge status={city.status} />
                    </div>
                    {city.bounty && (
                      <p className="mt-1 text-sm font-semibold text-imperial-gold">
                        {city.bounty.bountyTitle}
                        <span className="ml-2 text-xs font-normal text-bronze-300">
                          ({city.bounty.estimatedValueKrw.toLocaleString()}원 상당)
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusCity(city.centerQ, city.centerR);
                      onClose();
                    }}
                    className="flex items-center gap-1 rounded-lg border border-bronze-400/40 bg-ink-800 px-2.5 py-1.5 text-xs font-semibold text-imperial-parchment hover:bg-ink-700"
                  >
                    <MapPin className="h-3.5 w-3.5 text-imperial-gold" />
                    ({city.centerQ}, {city.centerR}) 이동
                  </button>
                </div>

                {/* 성벽 내구도 바 */}
                <div className="mt-2.5">
                  <div className="flex justify-between text-[11px] text-stone-400">
                    <span>성벽 내구도 {city.currentDurability} / {city.maxDurability}</span>
                    <span>수비군 {city.garrisonPower.toLocaleString()}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
                    <div className="h-full bg-imperial-gold" style={{ width: `${durPct}%` }} />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-bronze-300">
                    현재 점령: <strong className="text-white">{owner ? owner.nickname : "미점령 (중립 수비군)"}</strong>
                  </span>
                  {city.status === "HOLDING" && (
                    <span className="font-mono font-bold text-amber-300">
                      수성 확정까지 {Math.floor(remain / 60)}분 {remain % 60}초
                    </span>
                  )}
                  {city.status === "DONATED" && city.bounty?.winnerLabel && (
                    <span className="flex items-center gap-1 font-bold text-emerald-300">
                      <Trophy className="h-3.5 w-3.5" />
                      기부 확정: {city.bounty.winnerLabel}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { readonly status: CityEntity["status"] }) {
  const styles: Record<CityEntity["status"], string> = {
    LOCKED: "bg-stone-700/60 text-stone-300",
    OPEN: "bg-amber-500/20 text-amber-300",
    HOLDING: "bg-red-500/25 text-red-200",
    DONATED: "bg-emerald-500/25 text-emerald-300",
  };
  const labels: Record<CityEntity["status"], string> = {
    LOCKED: "개방 예고",
    OPEN: "공성 가능",
    HOLDING: "수성 공방중",
    DONATED: "기부 확정",
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
