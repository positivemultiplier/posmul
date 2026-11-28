"use client";

import { useState } from "react";
import { Sparkles, Star } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import { GENERAL_SUMMON_QUOTES } from "@/domain/services/gacha-policy";
import { soundEngine } from "../assets/sound-engine";
import { GeneralPortrait } from "./GeneralPortrait";

interface GachaRevealStageProps {
  readonly items: ReadonlyArray<GachaPullItemDto>;
  readonly triggeredPity: boolean;
  readonly isSimulation: boolean;
  readonly onDone: () => void;
}

/**
 * 상용 SLG 스타일 3D 카드 뒤집기 + 5★ 풀스크린 강림 컷인 스테이지
 * - 뒷면 패가 등급별 빛기둥 오라(5★ 황금 / 4★ 보라 / 3★ 청동)를 뿜으며 등장
 * - 한 장씩 뒤집거나 [일괄 공개] 가능, 5★ 공개 시 풀스크린 강림 컷인 발동!
 */
export function GachaRevealStage({
  items,
  triggeredPity,
  isSimulation,
  onDone,
}: GachaRevealStageProps) {
  const [flipped, setFlipped] = useState<boolean[]>(() => items.map(() => false));
  const [cutinItem, setCutinItem] = useState<GachaPullItemDto | null>(null);

  const allFlipped = flipped.every(Boolean);

  const flipCard = (idx: number) => {
    if (flipped[idx]) return;
    const item = items[idx];
    if (!item) return;

    setFlipped((prev) => prev.map((v, i) => (i === idx ? true : v)));
    if (item.general.rarity >= 5) {
      soundEngine.playFanfare(true);
      setCutinItem(item);
    } else {
      soundEngine.playClick();
    }
  };

  const revealAll = () => {
    setFlipped(items.map(() => true));
    const best5 = items.find((i) => i.general.rarity >= 5) ?? null;
    if (best5) {
      soundEngine.playFanfare(true);
      setCutinItem(best5);
    } else {
      soundEngine.playFanfare(false);
    }
  };

  return (
    <div className="relative space-y-3 rounded-2xl border border-imperial-gold/55 bg-gradient-to-b from-amber-950/35 via-ink-950 to-black p-4">
      {/* 5★ 명장 풀스크린 강림 컷인 오버레이 */}
      {cutinItem && (
        <div
          onClick={() => setCutinItem(null)}
          className="fixed inset-0 z-[60] flex cursor-pointer items-center justify-center bg-black/92 p-4 backdrop-blur-md"
        >
          <div className="pointer-events-none absolute inset-0 animate-flash-burst bg-amber-300/60" />
          <div className="animate-cutin relative w-full max-w-lg overflow-hidden rounded-3xl border-2 border-imperial-gold bg-gradient-to-b from-amber-950/90 via-ink-950 to-black p-6 text-center shadow-[0_0_90px_rgba(234,179,8,0.6)]">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-imperial-gold/70 bg-imperial-gold/20 px-3 py-1 text-xs font-black tracking-widest text-imperial-gold">
              <Sparkles className="h-3.5 w-3.5" />
              천하 5★ 명장 강림
            </div>

            <div className="mx-auto mt-4 w-56">
              <GeneralPortrait
                general={cutinItem.general}
                className="animate-gold-pulse aspect-square w-full border-2 border-imperial-gold"
              />
            </div>

            <h3 className="mt-4 text-3xl font-black tracking-tight text-white">
              {cutinItem.general.name}
            </h3>
            <p className="mt-1 text-sm font-bold text-amber-300">
              고유 전법 [{cutinItem.general.skillName}]
            </p>
            <p className="mt-3 rounded-xl border border-imperial-gold/30 bg-black/50 px-4 py-2.5 font-serif text-sm italic text-imperial-parchment">
              &ldquo;
              {GENERAL_SUMMON_QUOTES[cutinItem.general.code] ??
                "주군의 대업을 위해 전장에 몸을 던지겠소!"}
              &rdquo;
            </p>
            <p className="mt-4 text-[11px] text-bronze-300">화면을 클릭하여 계속하기</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black text-imperial-gold">
            ★ {isSimulation ? "무료 체험 소환 결과" : "소환 패 공개 — 카드를 클릭해 뒤집으세요!"}
          </span>
          {triggeredPity && (
            <span className="rounded bg-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              30회 천장 확정!
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {!allFlipped && (
            <button
              type="button"
              onClick={revealAll}
              className="rounded-lg bg-imperial-gold px-3 py-1 text-xs font-black text-ink-950 hover:bg-amber-300"
            >
              일괄 공개
            </button>
          )}
          <button
            type="button"
            onClick={onDone}
            className="rounded-lg border border-bronze-500/40 px-2.5 py-1 text-xs text-bronze-300 hover:text-white"
          >
            닫기
          </button>
        </div>
      </div>

      {/* 3D 플립 영웅패 그리드 */}
      <div className={`grid gap-3 ${items.length === 1 ? "mx-auto max-w-[180px] grid-cols-1" : "grid-cols-2 sm:grid-cols-5"}`}>
        {items.map((item, idx) => {
          const isOpen = flipped[idx] ?? false;
          const is5 = item.general.rarity >= 5;
          const is4 = item.general.rarity === 4;

          return (
            <button
              key={`${item.general.id}-${idx}`}
              type="button"
              onClick={() => flipCard(idx)}
              className="perspective-1000 group relative h-52 w-full text-left"
            >
              <div
                className={`preserve-3d relative h-full w-full transition-transform duration-500 ${
                  isOpen ? "rotate-y-180" : ""
                }`}
              >
                {/* 뒷면 영웅패 (등급별 빛기둥 오라 예고!) */}
                <div
                  className={`backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-xl border-2 p-2 ${
                    is5
                      ? "animate-gold-pulse border-imperial-gold bg-gradient-to-b from-amber-800/70 via-amber-950 to-black"
                      : is4
                        ? "border-purple-400/70 bg-gradient-to-b from-purple-950/70 via-ink-950 to-black shadow-[0_0_20px_rgba(168,85,247,0.35)]"
                        : "border-bronze-500/50 bg-gradient-to-b from-ink-800 to-ink-950"
                  }`}
                >
                  <span
                    className={`text-xl font-black tracking-tight ${
                      is5 ? "text-imperial-gold" : is4 ? "text-purple-300" : "text-sky-300"
                    }`}
                  >
                    {is5 ? "★ 전설 ★" : is4 ? "영웅" : "정예"}
                  </span>
                  <span className="mt-2 text-[10px] font-bold tracking-wider text-slate-300">
                    {is5 ? "찬란한 황금빛!" : "클릭하여 개봉"}
                  </span>
                </div>

                {/* 앞면 공개 카드 */}
                <div
                  className={`backface-hidden rotate-y-180 absolute inset-0 flex flex-col rounded-xl border-2 p-2 ${
                    is5
                      ? "border-imperial-gold bg-gradient-to-b from-amber-950/60 to-ink-950 shadow-[0_0_25px_rgba(234,179,8,0.5)]"
                      : is4
                        ? "border-purple-400/60 bg-ink-950"
                        : "border-bronze-500/35 bg-ink-950"
                  }`}
                >
                  <div className="relative aspect-square w-full">
                    <GeneralPortrait general={item.general} className="h-full w-full" />
                    <span className="absolute left-1 top-1 z-20 flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-imperial-gold">
                      <Star className="h-2.5 w-2.5 fill-imperial-gold" />
                      {item.general.rarity}
                    </span>
                    {item.isDuplicate && !isSimulation && (
                      <span className="absolute right-1 top-1 z-20 rounded bg-emerald-600/90 px-1 py-0.5 text-[9px] font-bold text-white">
                        돌파★+1
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 truncate text-xs font-black text-white">{item.general.name}</p>
                  <p className="truncate text-[10px] text-amber-300">{item.general.skillName}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
