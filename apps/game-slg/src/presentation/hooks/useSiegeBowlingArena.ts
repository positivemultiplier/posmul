"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CityEntity, HexTileEntity, PlayerEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  buildBowlingStrikeScenario,
  findBestPierRiverTile,
  type BowlingStrikeScenario,
} from "@/domain/services/bowling-strike-scatter.service";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";
import {
  evaluateSiegeWallHit,
  getSiegeLastTickLimitFloor,
  KILL_STREAK_SKINS,
  type DefeatBrandSkinId,
  type KillStreakSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import type {
  ActiveSiegeSiteMarker,
  AdditiveMarchRay,
  InWorldKillStreakEvent,
  SiegeBowlingOverlayData,
  SiegeProjectileEvent,
  SiegeRoadTileNode,
  SiegeWallTickPopEvent,
  SpriteUnitMovementEvent,
} from "../canvas/siege-bowling-vfx-overlay";
import type { SiegeVictorySummary } from "../components/SiegeVictoryBannerOverlay";

const EMPTY_OVERLAY: SiegeBowlingOverlayData = {
  forwardCamps: [],
  roadChain: [],
  siegeSites: [],
  additiveRays: [],
  projectiles: [],
  spriteMovements: [],
  wallTickPops: [],
  inWorldStreaks: [],
  liveCityHud: null,
  shakeUntilMs: 0,
  shakeIntensity: 0,
};

const BOWLING_FLEE_LINES: ReadonlyArray<string> = [
  "으악! 호위대 뭐해!!",
  "충차 버리고 튀어!!",
  "연참 걸렸다! 막사로!!",
  "공병대 전멸! 후퇴!!",
  "도망쳐! 집으로!!",
  "뚫렸다! 사방 산개!!",
];

const NPC_RETREAT_LINES: ReadonlyArray<string> = [
  "성문 안으로 후퇴하라!!",
  "본진 방어! 성내로!!",
  "으악! 공성대가 뚫었다!",
  "수비대 붕괴! 성내 복귀!",
  "황성 본진으로 철수!!",
  "최후 수비선까지 후퇴!",
];

interface UseSiegeBowlingArenaParams {
  readonly myPlayer: PlayerEntity | null;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onZoomTo: (zoom: number) => void;
  readonly onToast: (type: "ok" | "err", text: string) => void;
}

export function useSiegeBowlingArena({
  myPlayer,
  myGenerals,
  cities,
  tiles,
  onFocusCoord,
  onZoomTo,
  onToast,
}: UseSiegeBowlingArenaParams) {
  const [overlay, setOverlay] = useState<SiegeBowlingOverlayData>(EMPTY_OVERLAY);
  const [killStreakSkin, setKillStreakSkin] = useState<KillStreakSkinId>("DEFAULT_FLAME");
  const [defeatBrandSkin, setDefeatBrandSkin] = useState<DefeatBrandSkinId>("FLAME_BRAND");
  const [activeStatusText, setActiveStatusText] = useState<string | null>(null);
  const [victorySummary, setVictorySummary] = useState<SiegeVictorySummary | null>(null);
  const [siegeStage, setSiegeStage] = useState<
    "IDLE" | "ROAD_BUILD" | "CONVOY_MARCH" | "ONE_TICK_READY" | "CAPTURED"
  >("IDLE");
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const clearArena = useCallback(() => {
    clearTimers();
    setOverlay(EMPTY_OVERLAY);
    setActiveStatusText(null);
    setVictorySummary(null);
    setSiegeStage("IDLE");
  }, [clearTimers]);

  const resolveMyHero = useCallback(() => {
    const lead = myGenerals[0];
    return {
      nickname: myPlayer?.nickname ?? "방구석이포",
      heroName: lead?.general.name ?? "관우",
      portraitUrl: lead?.general
        ? resolveGeneralPortraitUrl(lead.general)
        : "/assets/generals-v2/GUAN_YU.jpg",
      homeQ: myPlayer?.homeQ ?? 18,
      homeR: myPlayer?.homeR ?? 18,
    };
  }, [myPlayer, myGenerals]);

  /**
   * 1. [볼링 스트라이크 산개 귀환 v2] — 0.36초 초고속 연쇄 격파 + 360° 곡선 산개 + 72가닥 대군 행군선 + 웅장한 인월드 소용돌이
   */
  const launchBowlingStrikeDemo = useCallback(
    (siteKind: BowlingStrikeScenario["siteKind"]) => {
      clearTimers();
      setVictorySummary(null);
      const hero = resolveMyHero();
      const targetCity = cities[0];
      const anchorQ = targetCity ? Math.max(5, targetCity.centerQ - 3) : Math.min(115, hero.homeQ + 3);
      const anchorR = targetCity ? Math.max(5, targetCity.centerR + 2) : Math.min(115, hero.homeR + 1);
      // 부두 병목 시연은 실제 강물(RIVER) 타일에 정확히 부두와 전선을 배치!
      const pierSpot =
        siteKind === "PIER_CHOKE"
          ? findBestPierRiverTile({ tiles, anchorQ, anchorR })
          : null;
      const baseQ = pierSpot?.q ?? anchorQ;
      const baseR = pierSpot?.r ?? anchorR;
      const pinCount = siteKind === "PIER_CHOKE" ? 16 : siteKind === "SIEGE_CONVOY" ? 14 : 12;
      const skin = KILL_STREAK_SKINS[killStreakSkin];

      const scenario = buildBowlingStrikeScenario({
        battleQ: baseQ,
        battleR: baseR,
        siteKind,
        attackerOriginQ: Math.max(2, baseQ - 3),
        attackerOriginR: Math.max(2, baseR - 2),
        attackerName: hero.nickname,
        attackerPortraitUrl: hero.portraitUrl,
        pinCount,
        killStreakSkin,
        defeatBrandSkin,
        tauntMessage: skin.defaultTaunt,
        tiles,
      });

      onFocusCoord(baseQ, baseR);
      onZoomTo(1.38);
      soundEngine.playMarchCavalry();
      soundEngine.playWarDrum();

      const t0 = Date.now();
      const sitePropKind: ActiveSiegeSiteMarker["kind"] =
        siteKind === "ROAD_CONSTRUCTION"
          ? "ROAD_CONSTRUCTION"
          : siteKind === "SIEGE_CONVOY"
            ? "SIEGE_RAM"
            : "PIER_BRIDGE";

      // 4칸 연속 공성 도로 체인
      const roadChain: SiegeRoadTileNode[] =
        siteKind === "PIER_CHOKE"
          ? []
          : [
              { q: Math.max(1, baseQ - 3), r: Math.max(1, baseR + 2), completed: true },
              { q: Math.max(1, baseQ - 2), r: Math.max(1, baseR + 1), completed: true },
              { q: Math.max(1, baseQ - 1), r: Math.max(1, baseR + 1), completed: true },
              { q: baseQ, r: baseR, completed: siteKind === "SIEGE_CONVOY" },
            ];

      // 72가닥 다층 Additive 대군 행군선 부채꼴!
      const additiveRays: AdditiveMarchRay[] = [];
      scenario.camps.forEach((camp, idx) => {
        for (let k = 0; k < 8; k++) {
          const jitterQ = ((k % 3) - 1) * 1;
          const jitterR = (Math.floor(k / 3) - 1) * 1;
          additiveRays.push({
            id: `ray-${t0}-${idx}-${k}`,
            originQ: Math.max(1, Math.min(119, camp.q + jitterQ)),
            originR: Math.max(1, Math.min(119, camp.r + jitterR)),
            targetQ: baseQ,
            targetR: baseR,
            colorHex: k < 2 ? "#F87171" : siteKind === "PIER_CHOKE" ? "#38BDF8" : "#2DD4BF",
            startMs: t0,
            endMs: t0 + 12_500,
          });
        }
      });

      const initialSites: ActiveSiegeSiteMarker[] = [
        {
          id: `site-main-${t0}`,
          q: baseQ,
          r: baseR,
          kind: sitePropKind,
          title:
            siteKind === "ROAD_CONSTRUCTION"
              ? "공성 도로 공병대"
              : siteKind === "SIEGE_CONVOY"
                ? "보강 충차 운송대"
                : "낙양 1타일 부두",
          stackCount: pinCount,
          friendlyCount: siteKind === "PIER_CHOKE" ? 44 : undefined,
          corpsBanner:
            siteKind === "PIER_CHOKE"
              ? `형양군단 ×${pinCount}`
              : siteKind === "SIEGE_CONVOY"
                ? `공성 운송단 ×${pinCount}`
                : `도로 공병대 ×${pinCount}`,
          isHotChokeTile: true,
        },
      ];
      if (siteKind === "PIER_CHOKE") {
        const river1 = pierSpot?.adjacentRiverTiles[0] ?? { q: Math.min(119, baseQ + 1), r: Math.max(1, baseR - 1) };
        const river2 = pierSpot?.adjacentRiverTiles[1] ?? { q: Math.max(1, baseQ - 1), r: Math.min(119, baseR + 1) };
        initialSites.push(
          {
            id: `site-warship-1-${t0}`,
            q: river1.q,
            r: river1.r,
            kind: "WARSHIP_GALLEY",
            title: "도하 누선 1함대",
            stackCount: 3,
          },
          {
            id: `site-warship-2-${t0}`,
            q: river2.q,
            r: river2.r,
            kind: "WARSHIP_GALLEY",
            title: "도하 누선 2함대",
            stackCount: 2,
          }
        );
      }

      setOverlay({
        forwardCamps: scenario.camps,
        roadChain,
        siegeSites: initialSites,
        additiveRays,
        projectiles: [],
        spriteMovements: [],
        wallTickPops: [],
        inWorldStreaks: [],
        liveCityHud: null,
        shakeUntilMs: t0 + 280,
        shakeIntensity: 4,
      });
      setActiveStatusText(`🔥 ${scenario.battleSiteLabel} 볼링 스트라이크 돌격 개시!`);
      onToast("ok", `🔥 [${scenario.battleSiteLabel}] 초고속 볼링 스트라이크 360° 산개 귀환 개시!`);

      // 0.56초 연쇄 격파(0.5~0.8초 리듬 준수) + 화살비 + 곡선 산개 + 인월드 3/4/5/10연참 소용돌이!
      scenario.steps.forEach((step, idx) => {
        const fastDelay = 650 + idx * 560;
        const timerId = window.setTimeout(() => {
          const now = Date.now();
          const remaining = Math.max(0, pinCount - step.stepIndex);
          const isBigMilestone =
            step.streakCount === 3 ||
            step.streakCount === 4 ||
            step.streakCount === 5 ||
            step.streakCount === 10 ||
            step.streakCount === pinCount;

          soundEngine.playSwordClash();
          if (isBigMilestone) {
            soundEngine.playWarDrum();
            soundEngine.playLevelupChime();
          }

          const scatterMove: SpriteUnitMovementEvent = {
            id: `scatter-${step.victim.id}-${now}`,
            spriteKind: siteKind === "PIER_CHOKE" ? "GARRISON_NPC" : "ENGINEER_CONVOY",
            mode: "BOWLING_SCATTER",
            originQ: baseQ,
            originR: baseR,
            targetQ: step.victim.homeCampQ,
            targetR: step.victim.homeCampR,
            startMs: now,
            endMs: now + 2450 + (idx % 3) * 260,
            badgeText: `🏠 ${step.victim.homeCampLabel} 패퇴!`,
            speechBubble: idx % 2 === 0 ? BOWLING_FLEE_LINES[idx % BOWLING_FLEE_LINES.length] : undefined,
            curveOffset: (idx % 2 === 0 ? 1 : -1) * (28 + (idx % 4) * 10),
            defeatBrand: step.defeatBrand,
          };

          // 격전 타일 화살비 2발
          const arrows: SiegeProjectileEvent[] = [0, 1].map((aIdx) => ({
            id: `arr-${now}-${idx}-${aIdx}`,
            kind: "ARROW_VOLLEY",
            originQ: Math.max(1, baseQ + (aIdx === 0 ? -2 : 2)),
            originR: Math.max(1, baseR + (aIdx === 0 ? -1 : 1)),
            targetQ: baseQ,
            targetR: baseR,
            startMs: now,
            endMs: now + 380,
            arcHeight: 48 + aIdx * 16,
          }));

          const isMusouStep = step.streakCount >= 10 || remaining === 0;
          const streakEvent: InWorldKillStreakEvent | null =
            step.streakCount >= 3
              ? {
                  id: `streak-${step.streakCount}-${now}`,
                  q: baseQ,
                  r: baseR,
                  startMs: now,
                  // C-10: 천하무쌍 표시 시간 충분히 길게(5.2초 유지), 일반 연참도 1.8초 유지
                  endMs: now + (isMusouStep ? 5200 : 1800),
                  streakCount: step.streakCount,
                  isMusou: isMusouStep,
                  playerNickname: hero.nickname,
                  portraitUrl: hero.portraitUrl,
                  skinId: killStreakSkin,
                  tauntMessage: step.streakCount >= 5 ? skin.defaultTaunt : undefined,
                }
              : null;

          setOverlay((prev) => ({
            ...prev,
            siegeSites: prev.siegeSites.map((s) =>
              s.id === `site-main-${t0}` ? { ...s, stackCount: remaining } : s
            ),
            projectiles: [...prev.projectiles.filter((pr) => pr.endMs > now), ...arrows],
            spriteMovements: [
              ...prev.spriteMovements.filter((m) => m.endMs > now),
              scatterMove,
            ],
            inWorldStreaks: streakEvent
              ? [streakEvent]
              : prev.inWorldStreaks.filter((st) => st.endMs > now),
            shakeUntilMs: isBigMilestone ? now + 340 : now + 110,
            shakeIntensity: step.streakCount >= 10 ? 8 : step.streakCount >= 5 ? 6 : 3,
          }));

          setActiveStatusText(
            step.streakCount >= 10
              ? `👑 ${step.streakCount}연참 천하무쌍!! 적 ${step.stepIndex}부대 360° 막사 산개!`
              : `⚡ ${step.streakTitle} — ${step.victim.ownerNickname} → ${step.victim.homeCampLabel} 강제 귀환!`
          );
        }, fastDelay);
        timersRef.current.push(timerId);
      });

      // 마지막 스텝 + 천하무쌍 표시 시간(5.2초) 종료 후 시연 라벨/사이트/상태 텍스트 확실히 제거!
      const cleanupDelay = 650 + scenario.steps.length * 560 + 5400;
      const cleanupTimer = window.setTimeout(() => {
        setOverlay(EMPTY_OVERLAY);
        setActiveStatusText(null);
      }, cleanupDelay);
      timersRef.current.push(cleanupTimer);
    },
    [clearTimers, resolveMyHero, cities, tiles, killStreakSkin, defeatBrandSkin, onFocusCoord, onZoomTo, onToast]
  );

  /**
   * 2. [낙양 공성전 v2] — 공성 도로 · 충차 박치기 · 벽력차 불타는 바위 포물선 · 수비병 NPC 2~3칸 출격 후 성내 본진(집) 패퇴 귀환 · 1틱 Limit · 금빛 점령 결산!
   */
  const launchCitySiegeWithNpcRetreatDemo = useCallback(() => {
    clearTimers();
    setVictorySummary(null);
    const hero = resolveMyHero();
    const targetCity = cities[0];
    if (!targetCity) {
      onToast("err", "월드맵에 공성 대상 성채가 없습니다.");
      return;
    }

    const center = new HexCoord(targetCity.centerQ, targetCity.centerR);
    const siegeQ = Math.max(2, targetCity.centerQ - 2);
    const siegeR = Math.min(118, targetCity.centerR + 1);
    const trebQ = Math.max(2, targetCity.centerQ - 3);
    const trebR = Math.min(118, targetCity.centerR + 2);
    const roadQ = Math.max(2, targetCity.centerQ - 4);
    const roadR = Math.min(118, targetCity.centerR + 3);

    onFocusCoord(targetCity.centerQ, targetCity.centerR);
    onZoomTo(1.38);
    soundEngine.playWarDrum();
    soundEngine.playRallyHorn();

    const t0 = Date.now();
    const skin = KILL_STREAK_SKINS[killStreakSkin];
    const maxDur = 4_000_000;
    const limitFloor = getSiegeLastTickLimitFloor(maxDur); // 200,000 (5%)

    // 1단계(도로 건설) → 2단계(충차 운송) → 3단계(1틱 공방 임계선 대기) → 4단계(플레이어 근접 투입 막타 함락)
    // 즉시 완료 모달 금지! 반드시 4단계를 화면에서 순차 체험하고 플레이어 근접 막타 버튼으로 함락!
    const roadChainInitial: SiegeRoadTileNode[] = [
      { q: Math.max(1, roadQ - 1), r: Math.min(119, roadR + 1), completed: false },
      { q: roadQ, r: roadR, completed: false },
      { q: trebQ, r: trebR, completed: false },
      { q: siegeQ, r: siegeR, completed: false },
    ];

    // 48가닥 Additive 대군 공성 행군선 부채꼴!
    const additiveRays: AdditiveMarchRay[] = [];
    for (let i = 0; i < 48; i++) {
      const ang = Math.PI * 0.48 + (i / 48) * Math.PI * 0.88;
      const dist = 5 + (i % 3);
      const oq = Math.max(1, Math.min(119, Math.round(targetCity.centerQ + Math.cos(ang) * dist)));
      const or = Math.max(1, Math.min(119, Math.round(targetCity.centerR + Math.sin(ang) * dist)));
      additiveRays.push({
        id: `siege-ray-${t0}-${i}`,
        originQ: oq,
        originR: or,
        targetQ: targetCity.centerQ,
        targetR: targetCity.centerR,
        colorHex: i % 4 === 0 ? "#FACC15" : "#38BDF8",
        startMs: t0 + 2200,
        endMs: t0 + 24_000,
      });
    }

    const initialRoadSite: ActiveSiegeSiteMarker = {
      id: `siege-road-${t0}`,
      q: roadQ,
      r: roadR,
      kind: "ROAD_CONSTRUCTION",
      title: "공성 보급 도로 건설 중",
      stackCount: 10,
    };

    const fullSiegeSites: ActiveSiegeSiteMarker[] = [
      {
        id: `siege-ram-${t0}`,
        q: siegeQ,
        r: siegeR,
        kind: "SIEGE_RAM",
        title: "보강 충차",
        stackCount: 16,
        corpsBanner: "호표기 공성단 ×16",
        isHotChokeTile: true,
        ramTargetQ: targetCity.centerQ,
        ramTargetR: targetCity.centerR,
      },
      {
        id: `siege-treb-${t0}`,
        q: trebQ,
        r: trebR,
        kind: "SIEGE_TREBUCHET",
        title: "벽력차 포진지",
        stackCount: 12,
      },
      {
        id: `siege-road-${t0}`,
        q: roadQ,
        r: roadR,
        kind: "ROAD_CONSTRUCTION",
        title: "공성 도로 완공",
        stackCount: 10,
      },
    ];

    const forwardCamps = [
      {
        id: "siege-camp-1",
        index: 1,
        label: "막사 1",
        ownerNickname: hero.nickname,
        factionTag: "[호표기]",
        q: Math.max(1, siegeQ - 2),
        r: Math.max(1, siegeR - 2),
        skinId: "DEFAULT_CAMP" as const,
        side: "FRIENDLY" as const,
      },
      {
        id: "siege-camp-2",
        index: 2,
        label: "막사 2",
        ownerNickname: "전위",
        factionTag: "[호표기]",
        q: Math.max(1, roadQ - 1),
        r: Math.min(119, roadR + 1),
        skinId: "DEFAULT_CAMP" as const,
        side: "FRIENDLY" as const,
      },
      {
        id: "siege-camp-3",
        index: 3,
        label: "막사 3",
        ownerNickname: "산군",
        factionTag: "[호표기]",
        q: Math.min(119, targetCity.centerQ + 2),
        r: Math.min(119, targetCity.centerR + 3),
        skinId: "DEFAULT_CAMP" as const,
        side: "FRIENDLY" as const,
      },
    ];

    setSiegeStage("ROAD_BUILD");
    setOverlay({
      forwardCamps,
      roadChain: roadChainInitial,
      siegeSites: [initialRoadSite],
      additiveRays,
      projectiles: [],
      spriteMovements: [],
      wallTickPops: [],
      inWorldStreaks: [],
      liveCityHud: {
        cityName: targetCity.name,
        q: targetCity.centerQ,
        r: targetCity.centerR,
        currentDurability: 3_532_740,
        maxDurability: maxDur,
        limitFloor,
        aliveGarrisonSquads: 6,
        totalGarrisonSquads: 6,
        phaseText: "① 도로 건설 중 (공병 10부대 투입)",
        burningIntensity: 0.15,
      },
      shakeUntilMs: t0 + 220,
      shakeIntensity: 3,
    });

    setActiveStatusText(`🛣️ [1/4 도로 건설] ${targetCity.name} 전선 공성 도로 4칸 부설 중...`);
    onToast("ok", `🛣️ [1/4 도로 건설] 공성 과정 시작: 도로 건설 → 충차 운송 → 1틱 공방 → 함락!`);

    // ① 도로 4칸 순차 완공 (0.5s, 1.0s, 1.5s, 2.0s)
    roadChainInitial.forEach((_, rIdx) => {
      const roadTimer = window.setTimeout(() => {
        setOverlay((prev) => ({
          ...prev,
          roadChain: prev.roadChain.map((node, i) => (i <= rIdx ? { ...node, completed: true } : node)),
          liveCityHud: prev.liveCityHud
            ? {
                ...prev.liveCityHud,
                phaseText:
                  rIdx === roadChainInitial.length - 1
                    ? "② 도로 완공! 충차 도로 운송 개시"
                    : `① 도로 건설 (${rIdx + 1}/4칸 완공)`,
              }
            : null,
        }));
      }, (rIdx + 1) * 500);
      timersRef.current.push(roadTimer);
    });

    // ② T=2.2s: 도로 완공 → 충차 도로 운송 & 호위 교전 진입!
    const convoyTimer = window.setTimeout(() => {
      const now = Date.now();
      setSiegeStage("CONVOY_MARCH");
      soundEngine.playMarchCavalry();
      const convoyMove: SpriteUnitMovementEvent = {
        id: `convoy-advance-${now}`,
        spriteKind: "ENGINEER_CONVOY",
        mode: "NPC_SORTIE",
        originQ: roadQ,
        originR: roadR,
        targetQ: siegeQ,
        targetR: siegeR,
        startMs: now,
        endMs: now + 1800,
        badgeText: "🚛 충차 도로 운송 (호위 동행)",
        hpRatio: 1.0,
        defeatBrand: "NONE",
      };
      setOverlay((prev) => ({
        ...prev,
        siegeSites: fullSiegeSites,
        spriteMovements: [...prev.spriteMovements.filter((m) => m.endMs > now), convoyMove],
        liveCityHud: prev.liveCityHud
          ? {
              ...prev.liveCityHud,
              phaseText: "② 충차 도로 운송 · 성문 호위 교전!",
              burningIntensity: 0.35,
            }
          : null,
      }));
      setActiveStatusText(`🚛 [2/4 충차 운송] 완공된 도로 위로 보강 충차·벽력차 진격!`);
    }, 2200);
    timersRef.current.push(convoyTimer);

    // 수비병 NPC 6부대 출격 → 패퇴 귀환 (T=2.6s~)
    const npcFrontlineSpots: ReadonlyArray<{ readonly q: number; readonly r: number; readonly label: string }> = [
      { q: siegeQ, r: siegeR, label: "금군 선봉 수비대" },
      { q: Math.max(1, center.q - 2), r: center.r, label: "서성문 철갑 창병대" },
      { q: Math.max(1, center.q - 1), r: Math.min(119, center.r + 2), label: "남성문 궁노 수비대" },
      { q: trebQ, r: trebR, label: "외성 기동 순찰대" },
      { q: Math.max(1, center.q - 2), r: Math.min(119, center.r + 2), label: "근위 방패 수성대" },
      { q: siegeQ, r: siegeR, label: "최후 결사 수문장대" },
    ];

    npcFrontlineSpots.forEach((spot, idx) => {
      const sortieAt = 2600 + idx * 420;
      const retreatAt = 3500 + idx * 540;

      const sortieTimer = window.setTimeout(() => {
        const now = Date.now();
        const sortieEv: SpriteUnitMovementEvent = {
          id: `npc-sortie-${idx}-${now}`,
          spriteKind: "GARRISON_NPC",
          mode: "NPC_SORTIE",
          originQ: center.q,
          originR: center.r,
          targetQ: spot.q,
          targetR: spot.r,
          startMs: now,
          endMs: now + 950,
          badgeText: `⚔ ${spot.label} 출격!`,
          hpRatio: 1.0,
          curveOffset: (idx % 2 === 0 ? 1 : -1) * 18,
          defeatBrand: "NONE",
        };
        setOverlay((prev) => ({
          ...prev,
          spriteMovements: [...prev.spriteMovements.filter((m) => m.endMs > now), sortieEv],
        }));
      }, sortieAt);
      timersRef.current.push(sortieTimer);

      const retreatTimer = window.setTimeout(() => {
        const now = Date.now();
        const streakCount = idx + 1;
        const aliveLeft = Math.max(0, 6 - streakCount);
        soundEngine.playSwordClash();
        if (streakCount >= 3) soundEngine.playWarDrum();

        const retreatEv: SpriteUnitMovementEvent = {
          id: `npc-retreat-${idx}-${now}`,
          spriteKind: "GARRISON_NPC",
          mode: "NPC_RETREAT_HOME",
          originQ: spot.q,
          originR: spot.r,
          targetQ: center.q,
          targetR: center.r,
          startMs: now,
          endMs: now + 2400,
          badgeText: `🏠 ${targetCity.name} 본진 귀환!`,
          speechBubble: NPC_RETREAT_LINES[idx % NPC_RETREAT_LINES.length],
          curveOffset: (idx % 2 === 0 ? -1 : 1) * 24,
          defeatBrand: defeatBrandSkin,
        };

        const streakEv: InWorldKillStreakEvent | null =
          streakCount >= 3
            ? {
                id: `city-streak-${streakCount}-${now}`,
                q: spot.q,
                r: spot.r,
                startMs: now,
                endMs: now + 1600,
                streakCount,
                playerNickname: hero.nickname,
                portraitUrl: hero.portraitUrl,
                skinId: killStreakSkin,
                tauntMessage: streakCount >= 5 ? skin.defaultTaunt : undefined,
              }
            : null;

        setOverlay((prev) => ({
          ...prev,
          spriteMovements: [...prev.spriteMovements.filter((m) => m.endMs > now), retreatEv],
          inWorldStreaks: streakEv ? [streakEv] : prev.inWorldStreaks.filter((s) => s.endMs > now),
          liveCityHud: prev.liveCityHud
            ? {
                ...prev.liveCityHud,
                aliveGarrisonSquads: aliveLeft,
              }
            : null,
          shakeUntilMs: now + 220,
          shakeIntensity: streakCount >= 5 ? 6 : 3.5,
        }));
      }, retreatAt);
      timersRef.current.push(retreatTimer);
    });

    // ③ 성벽 타격 → 1틱 공방 임계선(5%) 도달까지 진행 후 대기 (즉시 완료 모달 금지! 플레이어가 근접 막타 타이밍 버튼으로 직접 함락!)
    const hitTimeline: ReadonlyArray<{
      readonly fireAtMs: number;
      readonly impactAtMs: number;
      readonly engine: "SIEGE_RAM_HEAVY" | "SIEGE_TREBUCHET";
      readonly displayDmg: number;
      readonly nextSimDur: number;
      readonly aliveGarrison: number;
      readonly label: string;
      readonly burning: number;
    }> = [
      { fireAtMs: 3600, impactAtMs: 4300, engine: "SIEGE_TREBUCHET", displayDmg: 600, nextSimDur: 2_680_000, aliveGarrison: 4, label: "벽력차 화염 투석", burning: 0.45 },
      { fireAtMs: 4600, impactAtMs: 5300, engine: "SIEGE_RAM_HEAVY", displayDmg: 690, nextSimDur: 1_540_000, aliveGarrison: 2, label: "보강 충차 성문 강타", burning: 0.72 },
      { fireAtMs: 5700, impactAtMs: 6400, engine: "SIEGE_TREBUCHET", displayDmg: 600, nextSimDur: limitFloor, aliveGarrison: 0, label: "🛡️ 1틱 임계 도달! 원거리 마무리 불가", burning: 0.96 },
    ];

    hitTimeline.forEach((step, idx) => {
      const fireTimer = window.setTimeout(() => {
        const now = Date.now();
        const proj: SiegeProjectileEvent = {
          id: `boulder-${idx}-${now}`,
          kind: "FIRE_BOULDER",
          originQ: step.engine === "SIEGE_RAM_HEAVY" ? siegeQ : trebQ,
          originR: step.engine === "SIEGE_RAM_HEAVY" ? siegeR : trebR,
          targetQ: center.q,
          targetR: center.r,
          startMs: now,
          endMs: now + (step.impactAtMs - step.fireAtMs),
          arcHeight: step.engine === "SIEGE_RAM_HEAVY" ? 55 : 130,
        };
        setOverlay((prev) => ({
          ...prev,
          projectiles: [...prev.projectiles.filter((p) => p.endMs > now), proj],
        }));
      }, step.fireAtMs);
      timersRef.current.push(fireTimer);

      const impactTimer = window.setTimeout(() => {
        const now = Date.now();
        soundEngine.playCatapultHit();
        const isLimit = step.nextSimDur === limitFloor;
        const popEv: SiegeWallTickPopEvent = {
          id: `wall-hit-${idx}-${now}`,
          q: center.q,
          r: center.r,
          startMs: now,
          endMs: now + 1800,
          damageValue: step.displayDmg,
          sourceLabel: step.label,
          isLimitWarning: isLimit,
          isFinalCapture: false,
        };

        setOverlay((prev) => ({
          ...prev,
          siegeSites: prev.siegeSites.map((s) =>
            s.id === `siege-ram-${t0}` ? { ...s, limitLocked: isLimit } : s
          ),
          wallTickPops: [...prev.wallTickPops.filter((p) => p.endMs > now), popEv],
          liveCityHud: prev.liveCityHud
            ? {
                ...prev.liveCityHud,
                currentDurability: step.nextSimDur,
                aliveGarrisonSquads: step.aliveGarrison,
                burningIntensity: step.burning,
                phaseText: isLimit
                  ? "③ 1틱 공방 임계! [근접 막타 투입] 대기 중"
                  : "③ 충차·벽력차 성벽 집중 타격!",
              }
            : null,
          shakeUntilMs: now + 260,
          shakeIntensity: 5,
        }));

        if (isLimit) {
          setSiegeStage("ONE_TICK_READY");
          setActiveStatusText(
            `🛡️ [3/4 1틱 공방] 성벽 5% 임계선 도달! 원거리 마무리 불가 → 하단 [⚔ 근접 막타 투입!]을 눌러 함락하세요!`
          );
          onToast("ok", "🛡️ 1틱 공방 임계 도달! 하단 [⚔ 근접 막타 투입!] 버튼으로 성벽을 함락하세요!");
        } else {
          setActiveStatusText(`💥 [3/4 성벽 타격] ${step.label} (-${step.displayDmg})`);
        }
      }, step.impactAtMs);
      timersRef.current.push(impactTimer);
    });
  }, [clearTimers, resolveMyHero, cities, killStreakSkin, defeatBrandSkin, onFocusCoord, onZoomTo, onToast]);

  /**
   * 2-b. [성벽 1틱 공방 — 플레이어 근접 막타 투입 실행] (B-8 & A-1: 원거리 불가, 근접 투입으로만 함락!)
   */
  const executeManualFinalTickCapture = useCallback(
    (sourceKind: "RANGED_SQUAD" | "FINAL_TICK_ASSAULT") => {
      const targetCity = cities[0];
      if (!targetCity) return false;
      const hero = resolveMyHero();
      const maxDur = 4_000_000;
      const limitFloor = getSiegeLastTickLimitFloor(maxDur);
      const check = evaluateSiegeWallHit({
        currentDurability: limitFloor,
        maxDurability: maxDur,
        sourceKind,
        rawDamage: 330,
        attackerName: hero.nickname,
        aliveGarrisonSquads: 0,
      });

      if (!check.capturedByFinalTick) {
        soundEngine.playSwordClash();
        onToast("err", check.feedbackLabel);
        setActiveStatusText(check.feedbackLabel);
        return false;
      }

      const now = Date.now();
      soundEngine.playFanfare(true);
      const popEv: SiegeWallTickPopEvent = {
        id: `wall-final-${now}`,
        q: targetCity.centerQ,
        r: targetCity.centerR,
        startMs: now,
        endMs: now + 2800,
        damageValue: 330,
        sourceLabel: `마지막 일격: ${hero.nickname}`,
        isFinalCapture: true,
      };
      setSiegeStage("CAPTURED");
      setOverlay((prev) => ({
        ...prev,
        wallTickPops: [...prev.wallTickPops.filter((p) => p.endMs > now), popEv],
        liveCityHud: prev.liveCityHud
          ? {
              ...prev.liveCityHud,
              currentDurability: 0,
              aliveGarrisonSquads: 0,
              burningIntensity: 1.0,
              phaseText: `④ 👑 ${targetCity.name} 함락 성공!!`,
            }
          : null,
        shakeUntilMs: now + 520,
        shakeIntensity: 9,
      }));
      setActiveStatusText(`👑 [4/4 함락 성공] 마지막 일격: ${hero.nickname}! 기부물품 수성 개시!`);

      const modalTimer = window.setTimeout(() => {
        const don = resolveCityDonationInfo(targetCity);
        setVictorySummary({
          cityName: targetCity.name,
          allianceName: "호표기",
          elapsedLabel: "08분 03초",
          killTop3: [
            { nickname: hero.nickname, score: 593_737 },
            { nickname: "곽가", score: 445_923 },
            { nickname: "산군", score: 418_780 },
          ],
          siegeTop3: [
            { nickname: hero.nickname, score: 87_300 },
            { nickname: "전위", score: 87_025 },
            { nickname: "법정", score: 81_475 },
          ],
          lastHitNickname: hero.nickname,
          donationItemLabel: don.itemLabel,
          donationRecipient: don.recipientLabel,
          nextSeasonGoalLabel: "연맹 집결 3성채 동시 공략 · 주성 Lv.10 · 천하 패업 랭킹 진입",
        });
      }, 1100);
      timersRef.current.push(modalTimer);

      const endCleanup = window.setTimeout(() => {
        setOverlay(EMPTY_OVERLAY);
        setActiveStatusText(null);
        setSiegeStage("IDLE");
      }, 4200);
      timersRef.current.push(endCleanup);
      return true;
    },
    [cities, resolveMyHero, onToast]
  );

  /**
   * 2-c. 두 번째 목표 사슬 전용 맵 시각화 헬퍼 (도로 4칸 건설 / 충차 운송+병목 습격 / 1틱 공방 대기)
   */
  const visualizeSecondChainStage = useCallback(
    (stage: "ROAD_BUILDING" | "ROAD_DONE" | "CONVOY_AMBUSH" | "ONE_TICK_LOCKED") => {
      const targetCity = cities[0];
      if (!targetCity) return;
      const now = Date.now();
      const siegeQ = Math.max(2, targetCity.centerQ - 2);
      const siegeR = Math.min(118, targetCity.centerR + 1);
      const trebQ = Math.max(2, targetCity.centerQ - 3);
      const trebR = Math.min(118, targetCity.centerR + 2);
      const roadQ = Math.max(2, targetCity.centerQ - 4);
      const roadR = Math.min(118, targetCity.centerR + 3);
      const maxDur = 4_000_000;
      const limitFloor = getSiegeLastTickLimitFloor(maxDur);

      onFocusCoord(stage === "ONE_TICK_LOCKED" ? targetCity.centerQ : siegeQ, stage === "ONE_TICK_LOCKED" ? targetCity.centerR : siegeR);

      const roadNodes: SiegeRoadTileNode[] = [
        { q: Math.max(1, roadQ - 1), r: Math.min(119, roadR + 1), completed: true },
        { q: roadQ, r: roadR, completed: stage !== "ROAD_BUILDING" },
        { q: trebQ, r: trebR, completed: stage !== "ROAD_BUILDING" },
        { q: siegeQ, r: siegeR, completed: stage !== "ROAD_BUILDING" },
      ];

      if (stage === "ROAD_BUILDING" || stage === "ROAD_DONE") {
        setSiegeStage("ROAD_BUILD");
        setOverlay({
          ...EMPTY_OVERLAY,
          roadChain: roadNodes,
          siegeSites: [
            {
              id: `chain-road-${now}`,
              q: roadQ,
              r: roadR,
              kind: "ROAD_CONSTRUCTION",
              title: stage === "ROAD_DONE" ? "공성 도로 4칸 완성!" : "공병 도로 건설 중",
              stackCount: 10,
            },
          ],
        });
        return;
      }

      if (stage === "CONVOY_AMBUSH") {
        setSiegeStage("CONVOY_MARCH");
        setOverlay({
          ...EMPTY_OVERLAY,
          roadChain: roadNodes,
          siegeSites: [
            {
              id: `chain-convoy-${now}`,
              q: trebQ,
              r: trebR,
              kind: "SIEGE_RAM",
              title: "충차 운송대 · 병목 습격 교전!",
              stackCount: 10,
              isHotChokeTile: true,
              ramTargetQ: targetCity.centerQ,
              ramTargetR: targetCity.centerR,
            },
          ],
        });
        return;
      }

      setSiegeStage("ONE_TICK_READY");
      setOverlay({
        ...EMPTY_OVERLAY,
        roadChain: roadNodes,
        siegeSites: [
          {
            id: `chain-ram-1tick-${now}`,
            q: siegeQ,
            r: siegeR,
            kind: "SIEGE_RAM",
            title: "보강 충차 (1틱 Limit 잠금)",
            stackCount: 10,
            limitLocked: true,
            isHotChokeTile: true,
            ramTargetQ: targetCity.centerQ,
            ramTargetR: targetCity.centerR,
          },
        ],
        liveCityHud: {
          cityName: targetCity.name,
          q: targetCity.centerQ,
          r: targetCity.centerR,
          currentDurability: limitFloor,
          maxDurability: maxDur,
          limitFloor,
          aliveGarrisonSquads: 0,
          totalGarrisonSquads: 6,
          phaseText: "🛡️ 1틱 임계 도달! 근접 막타 투입 대기!",
          burningIntensity: 0.95,
        },
      });
    },
    [cities, onFocusCoord]
  );

  /**
   * 3. [3연참 점화 / 천하무쌍 순간 즉시 프리뷰] — 교전 타일 위 인-월드 연출을 4.5초 안정적으로 재현 (화면 전체 팝업 없음!)
   */
  const launchStreakMomentPreview = useCallback(
    (moment: "TRIPLE_IGNITE" | "MUSOU") => {
      clearTimers();
      setVictorySummary(null);
      const hero = resolveMyHero();
      const targetCity = cities[0];
      const baseQ = targetCity ? Math.max(5, targetCity.centerQ - 3) : Math.min(115, hero.homeQ + 3);
      const baseR = targetCity ? Math.max(5, targetCity.centerR + 2) : Math.min(115, hero.homeR + 1);
      const skin = KILL_STREAK_SKINS[killStreakSkin];
      const now = Date.now();
      const isMusou = moment === "MUSOU";

      onFocusCoord(baseQ, baseR);
      onZoomTo(1.18);
      soundEngine.playWarDrum();
      if (isMusou) soundEngine.playLevelupChime();

      setOverlay({
        forwardCamps: [],
        roadChain: [],
        siegeSites: [
          {
            id: `preview-site-${now}`,
            q: baseQ,
            r: baseR,
            kind: "SIEGE_RAM",
            title: isMusou ? "천하무쌍 결전지" : "3연참 점화 전선",
            stackCount: isMusou ? 12 : 5,
            corpsBanner: isMusou ? "적 주력 군단 ×12" : undefined,
            isHotChokeTile: true,
          },
        ],
        additiveRays: [],
        projectiles: [],
        spriteMovements: [],
        wallTickPops: [],
        inWorldStreaks: [
          {
            id: `preview-streak-${moment}-${now}`,
            q: baseQ,
            r: baseR,
            startMs: now,
            endMs: now + (isMusou ? 5500 : 4200),
            streakCount: isMusou ? 10 : 3,
            meritEarned: isMusou ? 3600 : 900,
            isMusou,
            playerNickname: hero.nickname,
            portraitUrl: hero.portraitUrl,
            skinId: killStreakSkin,
            tauntMessage: isMusou ? skin.defaultTaunt : undefined,
          },
        ],
        liveCityHud: null,
        shakeUntilMs: now + 260,
        shakeIntensity: isMusou ? 7 : 4,
      });

      setActiveStatusText(
        isMusou
          ? "👑 [천하무쌍 순간 프리뷰] 교전 타일 위 10연참 · 천하무쌍 인-월드 연출 (5.5초 유지)"
          : "🔥 [3연참 점화 순간 프리뷰] 교전 타일 위 3연참 카운터 점화 인-월드 연출 (4.2초 유지)"
      );
      onToast(
        "ok",
        isMusou
          ? "👑 교전 타일 위 [천하무쌍] 인-월드 연출을 5.5초간 표시합니다."
          : "🔥 교전 타일 위 [3연참 점화] 인-월드 연출을 4.2초간 표시합니다."
      );

      // 표시 시간 경과 후 시연 라벨·사이트·상태 배너 잔존 없이 확실히 제거!
      const cleanupTimer = window.setTimeout(() => {
        setOverlay(EMPTY_OVERLAY);
        setActiveStatusText(null);
      }, isMusou ? 5600 : 4300);
      timersRef.current.push(cleanupTimer);
    },
    [clearTimers, resolveMyHero, cities, killStreakSkin, onFocusCoord, onZoomTo, onToast]
  );

  /**
   * 4. [실서버 공성 교전 즉시 연동] — 실제 NPC 성채 공성 도착 시 성문에서 공성 수비군이 출격하고 연참·패퇴 귀환 연출 실행
   */
  const triggerLiveCitySiegeClash = useCallback(
    (params: {
      readonly city: CityEntity;
      readonly targetQ: number;
      readonly targetR: number;
      readonly outcome: "VICTORY" | "DEFEAT" | "DRAW";
      readonly wallDamage: number;
    }) => {
      const { city, targetQ, targetR, outcome, wallDamage } = params;
      clearTimers();
      const hero = resolveMyHero();
      const skin = KILL_STREAK_SKINS[killStreakSkin];
      const center = { q: city.centerQ, r: city.centerR };
      const spots = [
        { q: targetQ, r: targetR, label: `${city.name} 선봉 수비대` },
        { q: Math.max(1, Math.min(119, targetQ + (targetQ >= center.q ? 0 : -1))), r: Math.max(1, Math.min(119, targetR + 1)), label: `${city.name} 성벽 철갑대` },
        { q: Math.max(1, Math.min(119, targetQ + (targetQ >= center.q ? 1 : 0))), r: Math.max(1, Math.min(119, targetR - 1)), label: `${city.name} 성방군 결사대` },
      ];
      const waveCount = outcome === "VICTORY" ? 3 : 2;
      const activeSpots = spots.slice(0, waveCount);

      soundEngine.playWarDrum();
      activeSpots.forEach((spot, idx) => {
        const sortieTimer = window.setTimeout(() => {
          const now = Date.now();
          const sortieEv: SpriteUnitMovementEvent = {
            id: `live-npc-sortie-${idx}-${now}`,
            spriteKind: "GARRISON_NPC",
            mode: "NPC_SORTIE",
            originQ: center.q,
            originR: center.r,
            targetQ: spot.q,
            targetR: spot.r,
            startMs: now,
            endMs: now + 750,
            badgeText: `⚔ ${spot.label} 출격!`,
            hpRatio: 1.0,
            curveOffset: (idx % 2 === 0 ? 1 : -1) * 16,
            defeatBrand: "NONE",
          };
          setOverlay((prev) => ({
            ...prev,
            spriteMovements: [...prev.spriteMovements.filter((m) => m.endMs > now), sortieEv],
          }));
        }, idx * 360);
        timersRef.current.push(sortieTimer);

        const clashTimer = window.setTimeout(() => {
          const now = Date.now();
          const streakCount = idx + 1;
          soundEngine.playSwordClash();
          if (outcome === "VICTORY" && streakCount >= 3) soundEngine.playWarDrum();

          const retreatEv: SpriteUnitMovementEvent | null =
            outcome === "VICTORY"
              ? {
                  id: `live-npc-retreat-${idx}-${now}`,
                  spriteKind: "GARRISON_NPC",
                  mode: "NPC_RETREAT_HOME",
                  originQ: spot.q,
                  originR: spot.r,
                  targetQ: center.q,
                  targetR: center.r,
                  startMs: now,
                  endMs: now + 1800,
                  badgeText: `🏠 ${city.name} 성내 패퇴!`,
                  speechBubble: NPC_RETREAT_LINES[idx % NPC_RETREAT_LINES.length],
                  curveOffset: (idx % 2 === 0 ? 1 : -1) * 22,
                  defeatBrand: defeatBrandSkin,
                }
              : null;

          const streakEv: InWorldKillStreakEvent | null =
            outcome === "VICTORY" && streakCount >= 2
              ? {
                  id: `live-city-streak-${streakCount}-${now}`,
                  q: spot.q,
                  r: spot.r,
                  startMs: now,
                  endMs: now + 1900,
                  streakCount,
                  playerNickname: hero.nickname,
                  portraitUrl: hero.portraitUrl,
                  skinId: killStreakSkin,
                  tauntMessage: streakCount >= 3 ? skin.defaultTaunt : undefined,
                }
              : null;

          const wallPop: SiegeWallTickPopEvent | null =
            idx === activeSpots.length - 1 && wallDamage > 0
              ? {
                  id: `live-wall-pop-${now}`,
                  q: center.q,
                  r: center.r,
                  startMs: now,
                  endMs: now + 1700,
                  damageValue: wallDamage,
                  sourceLabel: `${city.name} 성벽 타격`,
                  isLimitWarning: false,
                }
              : null;

          setOverlay((prev) => ({
            ...prev,
            spriteMovements: retreatEv
              ? [...prev.spriteMovements.filter((m) => m.endMs > now), retreatEv]
              : prev.spriteMovements.filter((m) => m.endMs > now),
            inWorldStreaks: streakEv ? [streakEv] : prev.inWorldStreaks.filter((s) => s.endMs > now),
            wallTickPops: wallPop ? [...prev.wallTickPops.filter((w) => w.endMs > now), wallPop] : prev.wallTickPops,
            shakeUntilMs: now + 220,
            shakeIntensity: streakCount >= 3 ? 5.5 : 3,
          }));
        }, 760 + idx * 520);
        timersRef.current.push(clashTimer);
      });

      const cleanupTimer = window.setTimeout(() => {
        setOverlay(EMPTY_OVERLAY);
      }, 4800);
      timersRef.current.push(cleanupTimer);
    },
    [clearTimers, resolveMyHero, killStreakSkin, defeatBrandSkin]
  );

  return {
    overlay,
    siegeStage,
    killStreakSkin,
    setKillStreakSkin,
    defeatBrandSkin,
    setDefeatBrandSkin,
    activeStatusText,
    triggerLiveCitySiegeClash,
    victorySummary,
    closeVictorySummary: () => setVictorySummary(null),
    launchBowlingStrikeDemo,
    launchCitySiegeWithNpcRetreatDemo,
    executeManualFinalTickCapture,
    visualizeSecondChainStage,
    launchStreakMomentPreview,
    clearArena,
  };
}
