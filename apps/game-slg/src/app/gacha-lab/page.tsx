"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flame, Sparkles, Volume2, VolumeX, Music } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { soundEngine } from "@/presentation/assets/sound-engine";
import { GachaRevealStage } from "@/presentation/components/GachaRevealStage";

const SHOWCASE_GENERALS: ReadonlyArray<GeneralEntity> = [
  {
    id: "g-caocao",
    code: "CAO_CAO",
    name: "조조",
    faction: "WEI",
    rarity: 5,
    might: 86,
    intellect: 96,
    leadership: 98,
    speed: 84,
    aptitudes: { CAVALRY: "S", SHIELD: "S", ARCHER: "A", SPEAR: "A", SIEGE: "A" },
    skillName: "난세의 간웅",
    skillType: "COMMAND",
    skillDesc: "아군 전체 피해량 증가 및 본인 받는 피해 대폭 감소",
    skillRate: 100,
    skillPower: 145,
    portraitUrl: "/assets/generals-v2/CAO_CAO.jpg",
  },
  {
    id: "g-liubei",
    code: "LIU_BEI",
    name: "유비",
    faction: "SHU",
    rarity: 5,
    might: 82,
    intellect: 88,
    leadership: 95,
    speed: 78,
    aptitudes: { CAVALRY: "A", SHIELD: "S", ARCHER: "A", SPEAR: "S", SIEGE: "A" },
    skillName: "인덕재세",
    skillType: "COMMAND",
    skillDesc: "매 턴 아군 부상병 회복 및 적군 허약 부여",
    skillRate: 100,
    skillPower: 135,
    portraitUrl: "/assets/generals-v2/LIU_BEI.jpg",
  },
  {
    id: "g-sunquan",
    code: "SUN_QUAN",
    name: "손권",
    faction: "WU",
    rarity: 5,
    might: 81,
    intellect: 89,
    leadership: 93,
    speed: 86,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "S", SPEAR: "A", SIEGE: "B" },
    skillName: "좌단동남",
    skillType: "COMMAND",
    skillDesc: "연격 · 통찰 · 선공 버프를 순차 획득",
    skillRate: 100,
    skillPower: 140,
    portraitUrl: "/assets/generals-v2/SUN_QUAN.jpg",
  },
  {
    id: "g-guanyu",
    code: "GUAN_YU",
    name: "관우",
    faction: "SHU",
    rarity: 5,
    might: 98,
    intellect: 80,
    leadership: 94,
    speed: 88,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "C", SPEAR: "S", SIEGE: "A" },
    skillName: "위진화하",
    skillType: "ACTIVE",
    skillDesc: "적 전체에 강력한 병인 피해 + 무장해제/계략봉인",
    skillRate: 45,
    skillPower: 165,
    portraitUrl: "/assets/generals-v2/GUAN_YU.jpg",
  },
  {
    id: "g-zhaoyun",
    code: "ZHAO_YUN",
    name: "조운",
    faction: "SHU",
    rarity: 5,
    might: 96,
    intellect: 82,
    leadership: 92,
    speed: 95,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "B", SPEAR: "S", SIEGE: "B" },
    skillName: "일신시담",
    skillType: "PASSIVE",
    skillDesc: "전투 내내 통찰(제어 면역) 및 전 속성 대폭 상승",
    skillRate: 100,
    skillPower: 155,
    portraitUrl: "/assets/generals-v2/ZHAO_YUN.jpg",
  },
  {
    id: "g-guojia",
    code: "GUO_JIA",
    name: "곽가",
    faction: "WEI",
    rarity: 5,
    might: 52,
    intellect: 98,
    leadership: 80,
    speed: 89,
    aptitudes: { CAVALRY: "S", SHIELD: "B", ARCHER: "A", SPEAR: "C", SIEGE: "A" },
    skillName: "십승십패",
    skillType: "COMMAND",
    skillDesc: "전투 초반 2턴 주장 통찰 부여 및 받는 피해 50% 감소",
    skillRate: 100,
    skillPower: 150,
    portraitUrl: "/assets/generals-v2/GUO_JIA.jpg",
  },
  {
    id: "g-ssx",
    code: "SUN_SHANGXIANG",
    name: "손상향",
    faction: "WU",
    rarity: 5,
    might: 91,
    intellect: 74,
    leadership: 83,
    speed: 94,
    aptitudes: { CAVALRY: "S", SHIELD: "C", ARCHER: "S", SPEAR: "B", SIEGE: "B" },
    skillName: "궁요희",
    skillType: "PASSIVE",
    skillDesc: "일반 공격 전 적군에게 연쇄 궁술 일격",
    skillRate: 100,
    skillPower: 152,
    portraitUrl: "/assets/generals-v2/SUN_SHANGXIANG.jpg",
  },
  {
    id: "g-lord-m",
    code: "LORD_HERO_M",
    name: "군주 영웅 (남)",
    faction: "QUN",
    rarity: 5,
    might: 90,
    intellect: 90,
    leadership: 94,
    speed: 90,
    aptitudes: { CAVALRY: "S", SHIELD: "S", ARCHER: "A", SPEAR: "S", SIEGE: "S" },
    skillName: "친위 배수진",
    skillType: "COMMAND",
    skillDesc: "단독 징병대 고속 충원 및 아군 성채 수비 피해 감소",
    skillRate: 100,
    skillPower: 148,
    portraitUrl: "/assets/generals-v2/LORD_HERO_M.jpg",
  },
  {
    id: "g-lord-f",
    code: "LORD_HERO_F",
    name: "군주 영웅 (여)",
    faction: "QUN",
    rarity: 5,
    might: 89,
    intellect: 92,
    leadership: 94,
    speed: 91,
    aptitudes: { CAVALRY: "S", SHIELD: "A", ARCHER: "S", SPEAR: "S", SIEGE: "S" },
    skillName: "친위 배수진",
    skillType: "COMMAND",
    skillDesc: "단독 징병대 고속 충원 및 아군 성채 수비 피해 감소",
    skillRate: 100,
    skillPower: 148,
    portraitUrl: "/assets/generals-v2/LORD_HERO_F.jpg",
  },
  {
    id: "g-xuchu",
    code: "XU_CHU",
    name: "허저",
    faction: "WEI",
    rarity: 4,
    might: 93,
    intellect: 42,
    leadership: 78,
    speed: 68,
    aptitudes: { CAVALRY: "B", SHIELD: "S", ARCHER: "C", SPEAR: "A", SIEGE: "A" },
    skillName: "호치 강타",
    skillType: "PASSIVE",
    skillDesc: "적 단일 무장 고정 타격 및 피해 증가",
    skillRate: 100,
    skillPower: 125,
    portraitUrl: "/assets/generals/XU_CHU.jpg",
  },
  {
    id: "g-taishici",
    code: "TAISHI_CI",
    name: "태사자",
    faction: "WU",
    rarity: 4,
    might: 90,
    intellect: 68,
    leadership: 82,
    speed: 88,
    aptitudes: { CAVALRY: "A", SHIELD: "B", ARCHER: "S", SPEAR: "A", SIEGE: "C" },
    skillName: "신의 연사",
    skillType: "PASSIVE",
    skillDesc: "매 턴 2회 연격 발동",
    skillRate: 100,
    skillPower: 122,
    portraitUrl: "/assets/generals/TAISHI_CI.jpg",
  },
  {
    id: "g-chengong",
    code: "CHEN_GONG",
    name: "진궁",
    faction: "QUN",
    rarity: 3,
    might: 50,
    intellect: 84,
    leadership: 74,
    speed: 75,
    aptitudes: { CAVALRY: "B", SHIELD: "B", ARCHER: "A", SPEAR: "C", SIEGE: "S" },
    skillName: "백문 지략",
    skillType: "COMMAND",
    skillDesc: "적군 방어 무시 고정 계략 피해",
    skillRate: 70,
    skillPower: 105,
    portraitUrl: "/assets/generals/CHEN_GONG.jpg",
  },
];

function buildRollItems(count: 1 | 5, guarantee5Star: boolean): GachaPullItemDto[] {
  const fiveStars = SHOWCASE_GENERALS.filter((g) => g.rarity === 5);
  const others = SHOWCASE_GENERALS.filter((g) => g.rarity < 5);
  const picked: GachaPullItemDto[] = [];

  for (let i = 0; i < count; i++) {
    const isFive = (guarantee5Star && i === 0) || Math.random() < 0.28;
    const pool = isFive ? fiveStars : others;
    const general = pool[Math.floor(Math.random() * pool.length)]!;
    picked.push({ general, isDuplicate: false });
  }
  return picked;
}

export default function GachaLabPage() {
  const [stageKey, setStageKey] = useState(0);
  const [activeItems, setActiveItems] = useState<GachaPullItemDto[] | null>(null);
  const [forceFakeOut, setForceFakeOut] = useState(false);
  const [lastMode, setLastMode] = useState<{ count: 1 | 5; guarantee5: boolean; fakeOut: boolean }>({
    count: 5,
    guarantee5: true,
    fakeOut: false,
  });
  const [muted, setMuted] = useState(false);
  const [bgmLabel, setBgmLabel] = useState("OFF");

  const runPull = (count: 1 | 5, guarantee5: boolean, fakeOut: boolean) => {
    soundEngine.playGachaSummonEpic();
    setLastMode({ count, guarantee5, fakeOut });
    setForceFakeOut(fakeOut);
    setActiveItems(buildRollItems(count, guarantee5));
    setStageKey((k) => k + 1);
  };

  const toggleMute = () => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  };

  const playNewBgm = (mode: "CALM" | "LAST_STAND" | "OFF") => {
    soundEngine.setBgmMode(mode);
    setBgmLabel(mode === "CALM" ? "주성 내정 BGM" : mode === "LAST_STAND" ? "배수진 결전 BGM" : "OFF");
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#131822] via-[#0B0E14] to-black px-4 py-8 text-slate-100">
      {activeItems && (
        <GachaRevealStage
          key={stageKey}
          items={activeItems}
          triggeredPity={lastMode.guarantee5 && lastMode.count === 5}
          isSimulation
          forceFakeOut={forceFakeOut}
          onPullAgain={() => runPull(lastMode.count, lastMode.guarantee5, lastMode.fakeOut)}
          onDone={() => {
            soundEngine.stopGachaPreview();
            setActiveItems(null);
          }}
        />
      )}

      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              게임 메인으로 돌아가기
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-stone-950">
                DEMO · PREVIEW
              </span>
              <span className="text-[11px] text-amber-200/90">
                연출 시연용 가상 시드 · 실제 결제/운영 DB 반영 없음
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
              ⚔️ AAA 시네마틱 명장 등용 연출 랩 (`/gacha-lab`)
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              봉인 꾹 누르기 차징 → 유성 낙하 → 😱 보라→황금 역전 승급 깨짐 → 3:4 AAA 강림 컷인 → 3D 영웅패 공개
            </p>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-stone-900/90 px-3.5 py-2 text-xs font-bold text-amber-200"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {muted ? "음소거 중" : "사운드 ON"}
          </button>
        </div>

        {/* 3대 체험 버튼 패널 */}
        <section className="slg-frame rounded-2xl p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => runPull(1, false, false)}
              className="flex flex-col items-center justify-center rounded-xl border border-slate-600/70 bg-slate-900/80 p-5 text-center transition hover:border-amber-400/70 hover:bg-slate-800/80"
            >
              <Sparkles className="h-8 w-8 text-sky-300" />
              <span className="mt-2 text-base font-black text-white">1회 단차 등용</span>
              <span className="mt-1 text-xs text-slate-400">3★~5★ 랜덤 · 봉인 해제 체험</span>
            </button>

            <button
              type="button"
              onClick={() => runPull(5, true, false)}
              className="tactics-btn-gold flex flex-col items-center justify-center rounded-xl p-5 text-center transition hover:scale-[1.01]"
            >
              <Sparkles className="h-8 w-8 text-amber-950" />
              <span className="mt-2 text-base font-black">5회 연속 등용 (5★ 확정)</span>
              <span className="mt-1 text-xs font-semibold text-amber-950/80">
                풀스크린 3:4 강림 컷인 + 5장 3D 플립
              </span>
            </button>

            <button
              type="button"
              onClick={() => runPull(5, true, true)}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-purple-400/80 bg-gradient-to-br from-purple-950/90 via-stone-950 to-amber-950/70 p-5 text-center shadow-[0_0_30px_rgba(168,85,247,0.35)] transition hover:scale-[1.01]"
            >
              <Flame className="h-8 w-8 text-amber-300" />
              <span className="mt-2 text-base font-black text-amber-200">
                😱 역전 승급(Fake-Out) 강제 체험
              </span>
              <span className="mt-1 text-xs text-purple-200">
                4★ 보라 봉인이 깨지며 5★ 황금 전설로 반전!
              </span>
            </button>
          </div>

          {/* 신규 사운드 8종 즉시 청음 바 */}
          <div className="mt-6 rounded-xl border border-amber-400/20 bg-black/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Music className="h-4 w-4" />
                신규 AAA 오케스트라 사운드 v2 청음 ({bgmLabel})
              </span>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button type="button" onClick={() => playNewBgm("CALM")} className="rounded bg-stone-800 px-2.5 py-1 hover:bg-amber-900/60">주성 내정 BGM</button>
                <button type="button" onClick={() => playNewBgm("LAST_STAND")} className="rounded bg-stone-800 px-2.5 py-1 hover:bg-red-900/60">배수진 결전 BGM</button>
                <button type="button" onClick={() => playNewBgm("OFF")} className="rounded bg-stone-800 px-2.5 py-1 hover:bg-stone-700">BGM 정지</button>
                <span className="mx-1 text-slate-600">|</span>
                <button type="button" onClick={() => soundEngine.playConscriptDone()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">징병 완료</button>
                <button type="button" onClick={() => soundEngine.playMarchCavalry()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">기병 출진</button>
                <button type="button" onClick={() => soundEngine.playCatapultHit()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">투석기 타격</button>
                <button type="button" onClick={() => soundEngine.playWallBreach()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">성벽 함락</button>
                <button type="button" onClick={() => soundEngine.playLastStandHorn()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">배수진 나팔</button>
                <button type="button" onClick={() => soundEngine.playLevelupChime()} className="rounded bg-slate-800 px-2 py-1 hover:text-amber-200">레벨업</button>
              </div>
            </div>
          </div>
        </section>

        {/* 방금 만든 AAA 9종 무장 쇼케이스 갤러리 */}
        <section>
          <h2 className="mb-3 text-sm font-black tracking-wider text-amber-200">
            ✨ 이번 배치에 반영된 AAA 3:4 무장 키아트 (9종)
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {SHOWCASE_GENERALS.filter((g) => g.rarity === 5).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  soundEngine.playFanfare(true);
                  setForceFakeOut(false);
                  setActiveItems([{ general: g, isDuplicate: false }]);
                  setStageKey((k) => k + 1);
                }}
                className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-amber-400/50 bg-stone-950 transition hover:scale-[1.03] hover:border-amber-300"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={g.portraitUrl!}
                  alt={g.name}
                  className="h-full w-full object-cover object-top"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black via-black/70 to-transparent" />
                <div className="absolute bottom-2 left-2 right-2 text-left">
                  <p className="text-xs font-black text-white">{g.name}</p>
                  <p className="truncate text-[10px] text-amber-300">{g.skillName}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
