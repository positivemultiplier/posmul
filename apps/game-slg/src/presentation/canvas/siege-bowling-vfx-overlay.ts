import type { ForwardCampNode } from "@/domain/services/bowling-strike-scatter.service";
import {
  DEFEAT_BRAND_SKINS,
  type DefeatBrandSkinId,
} from "@/domain/services/siege-convoy-and-limit.service";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import {
  MUSE_PROP_ANCHOR_Y,
  MUSE_SQUARE_ASSETS,
} from "../assets/muse-square-assets";
import {
  drawInWorldKillStreaksV2,
  type InWorldKillStreakEvent,
} from "./inworld-killstreak-vfx";
import { CORPS_COLLAPSE_THRESHOLD, formatCorpsCountBadge } from "./garrison-rematch-overlay";

export type { InWorldKillStreakEvent };

/** 전장 위 공성병기 · 도로 건설 현장 · 병목 부두 · 전선 프롭 마커 */
export interface ActiveSiegeSiteMarker {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly kind: "ROAD_CONSTRUCTION" | "SIEGE_RAM" | "SIEGE_TREBUCHET" | "PIER_BRIDGE" | "WARSHIP_GALLEY";
  readonly title: string;
  readonly stackCount: number;
  readonly friendlyCount?: number;
  readonly corpsBanner?: string;
  readonly isHotChokeTile?: boolean;
  readonly limitLocked?: boolean;
  readonly ramTargetQ?: number;
  readonly ramTargetR?: number;
}

/** 연속 공성 도로 체인 (출발 막사 → 공성 전선까지 깔린 석재·목재 가도) */
export interface SiegeRoadTileNode {
  readonly q: number;
  readonly r: number;
  readonly completed: boolean;
}

/** 대군 병목/공성 Additive(가산) 반투명 행군선 다발 */
export interface AdditiveMarchRay {
  readonly id: string;
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly colorHex: string;
  readonly startMs: number;
  readonly endMs: number;
}

/** 공성병기 포물선 투사체(벽력차 불타는 바위 / 화살비) */
export interface SiegeProjectileEvent {
  readonly id: string;
  readonly kind: "FIRE_BOULDER" | "ARROW_VOLLEY";
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly arcHeight: number;
}

/** 2.5D 유닛 스프라이트 이동 (공성 수비병 NPC 성문 출격/성내 귀환 · 볼링 스트라이크 360도 곡선 산개) */
export interface SpriteUnitMovementEvent {
  readonly id: string;
  readonly spriteKind: "GARRISON_NPC" | "ENGINEER_CONVOY" | "WARSHIP";
  readonly mode: "NPC_SORTIE" | "NPC_RETREAT_HOME" | "BOWLING_SCATTER";
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly badgeText: string;
  readonly speechBubble?: string;
  readonly hpRatio?: number;
  readonly curveOffset?: number; // 곡선 산개 휨 강도(px)
  readonly defeatBrand: DefeatBrandSkinId;
}

/** 성벽 공성 틱 데미지 (500 / 600 / 690 굵은 흰색 팝업) + 폭발 */
export interface SiegeWallTickPopEvent {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly damageValue: number;
  readonly sourceLabel: string;
  readonly isLimitWarning?: boolean;
  readonly isFinalCapture?: boolean;
}

/** 성채 상단 천하결전 스타일 초대형 실시간 성벽 내구도 바 + 1틱 Limit 마커 + 성벽 화염 */
export interface LiveCitySiegeHudState {
  readonly cityName: string;
  readonly q: number;
  readonly r: number;
  readonly currentDurability: number;
  readonly maxDurability: number;
  readonly limitFloor: number;
  readonly aliveGarrisonSquads: number;
  readonly totalGarrisonSquads: number;
  readonly phaseText: string;
  readonly burningIntensity: number; // 0 ~ 1 (빈사 시 거대 화염/흑연!)
}

export interface SiegeBowlingOverlayData {
  readonly forwardCamps: ReadonlyArray<ForwardCampNode>;
  readonly roadChain: ReadonlyArray<SiegeRoadTileNode>;
  readonly siegeSites: ReadonlyArray<ActiveSiegeSiteMarker>;
  readonly additiveRays: ReadonlyArray<AdditiveMarchRay>;
  readonly projectiles: ReadonlyArray<SiegeProjectileEvent>;
  readonly spriteMovements: ReadonlyArray<SpriteUnitMovementEvent>;
  readonly wallTickPops: ReadonlyArray<SiegeWallTickPopEvent>;
  readonly inWorldStreaks: ReadonlyArray<InWorldKillStreakEvent>;
  readonly liveCityHud: LiveCitySiegeHudState | null;
  readonly shakeUntilMs: number;
  readonly shakeIntensity: number;
}

const PROP_IMAGE_URLS: Readonly<Record<string, string>> = {
  SIEGE_RAM: MUSE_SQUARE_ASSETS.ram,
  SIEGE_TREBUCHET: MUSE_SQUARE_ASSETS.catapult,
  ROAD_CONSTRUCTION: MUSE_SQUARE_ASSETS.campConstruction,
  FORWARD_CAMP: MUSE_SQUARE_ASSETS.campTile,
  CAMP_DESTROYED: MUSE_SQUARE_ASSETS.campDestroyed,
  PIER_BRIDGE: MUSE_SQUARE_ASSETS.bridge,
  WARSHIP_GALLEY: MUSE_SQUARE_ASSETS.port,
  WARSHIP: MUSE_SQUARE_ASSETS.convoy,
  GARRISON_NPC: MUSE_SQUARE_ASSETS.infantry,
  ENGINEER_CONVOY: MUSE_SQUARE_ASSETS.engineer,
  CAVALRY: MUSE_SQUARE_ASSETS.cavalry,
  ARCHER: MUSE_SQUARE_ASSETS.archer,
  SCOUT: MUSE_SQUARE_ASSETS.scout,
};

const propImageCache = new Map<string, HTMLImageElement | "LOADING" | "ERROR">();

function getCachedPropImage(key: string): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  const url = PROP_IMAGE_URLS[key];
  if (!url) return null;
  const cached = propImageCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "LOADING" || cached === "ERROR") return null;
  propImageCache.set(url, "LOADING");
  const img = new Image();
  img.onload = () => propImageCache.set(url, img);
  img.onerror = () => propImageCache.set(url, "ERROR");
  img.src = url;
  return null;
}

/** 0. 연속 깔린 공성 도로 체인 (막사 → 공성 전선 사암·통나무 가도) */
function drawSiegeRoadChain(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  roadChain: ReadonlyArray<SiegeRoadTileNode>,
  nowMs: number
): void {
  if (roadChain.length === 0) return;
  const pts = roadChain.map((n) => new HexCoord(n.q, n.r).toPixel(hexSize));

  ctx.save();
  // 굵은 사암 석재 가도 줄기
  if (pts.length >= 2) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(44, 34, 22, 0.85)";
    ctx.lineWidth = 22;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.strokeStyle = "rgba(196, 174, 134, 0.78)";
    ctx.lineWidth = 15;
    ctx.setLineDash([12, 5]);
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);

    // 도로 위 전진 방향 황금 셰브론 흐름
    ctx.strokeStyle = "#FDE047";
    ctx.lineWidth = 2.2;
    const phase = (nowMs / 450) % 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const cx = a.x + (b.x - a.x) * phase;
      const cy = a.y + (b.y - a.y) * phase;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-5, -5);
      ctx.lineTo(4, 0);
      ctx.lineTo(-5, 5);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 1. 전장 사방에 깔린 전방 지휘 막사(막사 0~8) + 복귀·재출격 타이머 렌더링 */
function drawForwardCamps(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  camps: ReadonlyArray<ForwardCampNode>,
  movements: ReadonlyArray<SpriteUnitMovementEvent>,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  nowMs: number
): void {
  const campImg = getCachedPropImage("FORWARD_CAMP");
  for (const camp of camps) {
    const { x, y } = new HexCoord(camp.q, camp.r).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 16, 0.5)";
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    if (campImg) {
      const campSz = 78;
      ctx.drawImage(campImg, x - campSz / 2, y + 6 - campSz * MUSE_PROP_ANCHOR_Y, campSz, campSz);
    }

    // 막사 타일 위 복귀·재출격 타이머 (해당 막사로 패퇴 귀환 중인 부대 또는 재출격 대기 카운트다운)
    const returningMoves = movements.filter(
      (mv) => mv.targetQ === camp.q && mv.targetR === camp.r && mv.endMs > nowMs
    );
    const timerLabel =
      returningMoves.length > 0
        ? `⏱ 복귀 ${Math.max(1, Math.ceil((Math.max(...returningMoves.map((m) => m.endMs)) - nowMs) / 1000))}s`
        : `⏱ 재출격 ${((camp.index * 5 + 15 - Math.floor(nowMs / 1000)) % 15 + 15) % 15 + 1}s`;
    ctx.font = "900 8.5px monospace";
    const tmrW = Math.max(58, Math.ceil(ctx.measureText(timerLabel).width) + 12);
    ctx.fillStyle = "rgba(10, 16, 26, 0.94)";
    ctx.beginPath();
    ctx.roundRect(x - tmrW / 2, y - 54, tmrW, 15, 7);
    ctx.fill();
    ctx.strokeStyle = returningMoves.length > 0 ? "#FB923C" : "#38BDF8";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = returningMoves.length > 0 ? "#FED7AA" : "#BAE6FD";
    ctx.fillText(timerLabel, x, y - 46.5);

    const text = `${camp.factionTag} ${camp.label}`;
    ctx.font = "900 9.5px sans-serif";
    const tw = Math.max(54, Math.ceil(ctx.measureText(text).width) + 12);
    ctx.fillStyle = camp.side === "ENEMY" ? "rgba(69, 10, 10, 0.94)" : "rgba(12, 52, 78, 0.94)";
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y + 19, tw, 15, 3);
    ctx.fill();
    ctx.strokeStyle = camp.side === "ENEMY" ? "#F87171" : "#38BDF8";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFF7ED";
    ctx.fillText(text, x, y + 26.5);
    ctx.restore();
  }
}

/** 2. 대군 70가닥 Additive(가산) 반투명 행군선 + 흐르는 수백 발광 병력 점 */
function drawAdditiveMarchWeb(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  rays: ReadonlyArray<AdditiveMarchRay>,
  nowMs: number
): void {
  if (rays.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";

  for (let rIdx = 0; rIdx < rays.length; rIdx++) {
    const ray = rays[rIdx]!;
    if (nowMs < ray.startMs || nowMs > ray.endMs) continue;
    const p1 = new HexCoord(ray.originQ, ray.originR).toPixel(hexSize);
    const p2 = new HexCoord(ray.targetQ, ray.targetR).toPixel(hexSize);
    const progress = (nowMs - ray.startMs) / Math.max(1, ray.endMs - ray.startMs);
    const fade = progress < 0.1 ? progress / 0.1 : progress > 0.85 ? (1 - progress) / 0.15 : 1;

    ctx.strokeStyle = ray.colorHex;
    ctx.globalAlpha = 0.46 * fade;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // 3개의 고속 병력 행군 빛줄기가 끊임없이 쏟아져 들어감!
    ctx.fillStyle = "#FFFFFF";
    ctx.globalAlpha = 0.92 * fade;
    for (let k = 0; k < 3; k++) {
      const t = ((nowMs / 820) + k * 0.33 + rIdx * 0.07) % 1;
      const px = p1.x + (p2.x - p1.x) * t;
      const py = p1.y + (p2.y - p1.y) * t;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 3. 공성병기(충차 박치기 반동!) · 도로 공사 · 병목 부두 + 다층 깃발 숲(볼링 핀) + 격전 참격 */
function drawActiveSiegeSites(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  sites: ReadonlyArray<ActiveSiegeSiteMarker>,
  nowMs: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 170);

  for (const site of sites) {
    const { x, y } = new HexCoord(site.q, site.r).toPixel(hexSize);
    const img = getCachedPropImage(site.kind);

    ctx.save();
    // 격전 타일 발광 흰색 육각 테두리 + 에메랄드/황금 전투 오라 + 쉴 새 없는 대각선 은백 참격!
    if (site.isHotChokeTile) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.78 + pulse * 0.22).toFixed(2)})`;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 180) * (60 * i - 30);
        const px = x + (hexSize - 1) * Math.cos(ang);
        const py = y + (hexSize - 1) * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      const aura = ctx.createRadialGradient(x, y, 6, x, y, hexSize * 1.3);
      aura.addColorStop(
        0,
        site.kind === "PIER_BRIDGE"
          ? `rgba(16, 185, 129, ${(0.42 + pulse * 0.2).toFixed(2)})`
          : `rgba(251, 146, 60, ${(0.32 + pulse * 0.18).toFixed(2)})`
      );
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(x, y, hexSize * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 충차 성벽 박치기 반동 오프셋 계산
    let ramOffX = 0;
    let ramOffY = 0;
    if (site.kind === "SIEGE_RAM" && site.ramTargetQ !== undefined && site.ramTargetR !== undefined) {
      const tgt = new HexCoord(site.ramTargetQ, site.ramTargetR).toPixel(hexSize);
      const ang = Math.atan2(tgt.y - y, tgt.x - x);
      const cycle = (nowMs / 800) % 1;
      const thrust = cycle < 0.7 ? -6 * (cycle / 0.7) : 14 * Math.sin(((cycle - 0.7) / 0.3) * Math.PI);
      ramOffX = Math.cos(ang) * thrust;
      ramOffY = Math.sin(ang) * thrust;
    }

    // 접지 그림자
    ctx.fillStyle = "rgba(8, 12, 16, 0.52)";
    ctx.beginPath();
    ctx.ellipse(x + ramOffX, y + ramOffY + 12, 36, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D 대형 프롭 스프라이트 (76~96px 스케일업!)
    if (img) {
      const sz =
        site.kind === "PIER_BRIDGE"
          ? 96
          : site.kind === "WARSHIP_GALLEY"
            ? 84
            : site.kind === "SIEGE_RAM" || site.kind === "SIEGE_TREBUCHET"
              ? 82
              : 78;
      ctx.drawImage(img, x + ramOffX - sz / 2, y + ramOffY + 6 - sz * MUSE_PROP_ANCHOR_Y, sz, sz);
    }

    // 밀집 부대 깃발 숲(볼링 핀 군집 표현 — stackCount에 따라 흔들리는 깃발 3~7개!)
    if (site.stackCount >= 3) {
      const flagCount = Math.min(7, Math.ceil(site.stackCount / 2));
      for (let f = 0; f < flagCount; f++) {
        const fx = x - 28 + (f * 56) / Math.max(1, flagCount - 1);
        const fy = y - 16 - (f % 2) * 10;
        const sway = Math.sin(nowMs / 150 + f * 1.1) * 3;
        ctx.strokeStyle = "#E2E8F0";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx, fy + 16);
        ctx.lineTo(fx, fy - 4);
        ctx.stroke();

        ctx.fillStyle = site.friendlyCount !== undefined && f % 2 === 0 ? "#38BDF8" : "#EF4444";
        ctx.beginPath();
        ctx.moveTo(fx, fy - 4);
        ctx.lineTo(fx + 10 + sway, fy);
        ctx.lineTo(fx, fy + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 격전 타일 쉴 새 없는 은백색 교차 참격 & 스파크!
    if (site.isHotChokeTile && site.stackCount > 0) {
      for (let s = 0; s < 3; s++) {
        const sp = ((nowMs / 340) + s * 0.33) % 1;
        const sx = x + Math.cos(s * 2.1 + Math.floor(nowMs / 340)) * 22;
        const sy = y - 6 + Math.sin(s * 2.1) * 14;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - sp).toFixed(2)})`;
        ctx.lineWidth = 2.6 * (1 - sp);
        ctx.beginPath();
        ctx.moveTo(sx - 18, sy - 12);
        ctx.lineTo(sx + 18, sy + 12);
        ctx.stroke();
      }
    }

    // 같은 타일 ×10 이상이면 개별/중복 스택 표기를 숨기고 단일 군단 배너 1개로 정리 (실제 부대 수 불변, 표시 상한 99+)
    const collapseToCorpsBanner = Boolean(site.corpsBanner) || site.stackCount >= CORPS_COLLAPSE_THRESHOLD;
    if (collapseToCorpsBanner) {
      const bannerText = site.corpsBanner
        ? site.corpsBanner
        : `⚔ ${site.title} 군단 ${formatCorpsCountBadge(site.stackCount)}`;
      ctx.font = "900 10.5px sans-serif";
      const cw = Math.max(104, Math.ceil(ctx.measureText(bannerText).width) + 20);
      ctx.fillStyle = site.limitLocked ? "rgba(153, 27, 27, 0.97)" : "rgba(15, 23, 42, 0.96)";
      ctx.beginPath();
      ctx.roundRect(x - cw / 2, y + 24, cw, 20, 4);
      ctx.fill();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FEF08A";
      ctx.fillText(bannerText, x, y + 34);
    } else {
      const stackLabel =
        site.stackCount > 0
          ? `${site.title} · ${formatCorpsCountBadge(site.stackCount)}`
          : `${site.title} · 돌파 완료!`;
      ctx.font = "900 10px sans-serif";
      const lw = Math.max(96, Math.ceil(ctx.measureText(stackLabel).width) + 18);
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.beginPath();
      ctx.roundRect(x - lw / 2, y + 24, lw, 19, 4);
      ctx.fill();
      ctx.strokeStyle = "#FB923C";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFF7ED";
      ctx.fillText(stackLabel, x, y + 33.5);
    }
    ctx.restore();
  }
}

/** 4. 공성병기 포물선 투사체 (벽력차 불타는 바위 / 화살비) */
function drawSiegeProjectiles(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  projectiles: ReadonlyArray<SiegeProjectileEvent>,
  nowMs: number
): void {
  for (const pr of projectiles) {
    if (nowMs < pr.startMs || nowMs > pr.endMs) continue;
    const p = Math.max(0, Math.min(1, (nowMs - pr.startMs) / Math.max(1, pr.endMs - pr.startMs)));
    const a = new HexCoord(pr.originQ, pr.originR).toPixel(hexSize);
    const b = new HexCoord(pr.targetQ, pr.targetR).toPixel(hexSize);
    const posAt = (t: number) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * pr.arcHeight,
    });
    const cur = posAt(p);

    ctx.save();
    if (pr.kind === "FIRE_BOULDER") {
      // 날아오는 궤적 반대로 길게 뻗는 뾰족한 혜성 화염·흑연 꼬리
      const prev = posAt(Math.max(0, p - 0.14));
      const trailAng = Math.atan2(cur.y - prev.y, cur.x - prev.x);
      ctx.save();
      ctx.translate(cur.x, cur.y);
      ctx.rotate(trailAng);
      const tailGrad = ctx.createLinearGradient(0, 0, -56, 0);
      tailGrad.addColorStop(0, "rgba(254, 240, 138, 0.95)");
      tailGrad.addColorStop(0.38, "rgba(249, 115, 22, 0.85)");
      tailGrad.addColorStop(0.75, "rgba(185, 28, 28, 0.45)");
      tailGrad.addColorStop(1, "rgba(20, 20, 24, 0)");
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(6, -9);
      ctx.lineTo(-56, 0);
      ctx.lineTo(6, 9);
      ctx.closePath();
      ctx.fill();

      // 거친 암석 다각형 코어 (평면 동그라미 탈피!)
      ctx.fillStyle = "#292524";
      ctx.strokeStyle = "#FB923C";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(10, -2);
      ctx.lineTo(5, -9);
      ctx.lineTo(-5, -8);
      ctx.lineTo(-10, -1);
      ctx.lineTo(-6, 8);
      ctx.lineTo(4, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 암석 균열 속 타오르는 용암 빛
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.lineTo(2, 1);
      ctx.lineTo(6, -2);
      ctx.stroke();
      ctx.restore();
    } else {
      // 대각선 은백색 화살 궤적
      const prev = posAt(Math.max(0, p - 0.12));
      ctx.strokeStyle = "rgba(254, 249, 195, 0.92)";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** 5. 2.5D 유닛 스프라이트 출격 & 패퇴 귀환 (공성 수비병 NPC 성내 귀환 + 볼링 360도 곡선 산개!) */
function drawSpriteUnitMovements(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  movements: ReadonlyArray<SpriteUnitMovementEvent>,
  nowMs: number
): void {
  // 화면 내 말풍선 동시 최대 2개로 엄격 제한 (텍스트 벽 원천 차단!)
  let renderedBubbles = 0;

  for (const mv of movements) {
    if (nowMs < mv.startMs || nowMs > mv.endMs) continue;
    const progress = Math.max(0, Math.min(1, (nowMs - mv.startMs) / Math.max(1, mv.endMs - mv.startMs)));
    const p1 = new HexCoord(mv.originQ, mv.originR).toPixel(hexSize);
    const p2 = new HexCoord(mv.targetQ, mv.targetR).toPixel(hexSize);

    const isRetreat = mv.mode === "NPC_RETREAT_HOME" || mv.mode === "BOWLING_SCATTER";
    const isBowling = mv.mode === "BOWLING_SCATTER";
    const eased = isBowling ? 1 - Math.pow(1 - progress, 1.75) : progress;

    // 2차 베지어 곡선 산개(직선 밋밋함 탈피 → 튕겨 나가는 볼링 물리감!)
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / dist;
    const ny = dx / dist;
    const curve = mv.curveOffset ?? 0;
    const midX = (p1.x + p2.x) / 2 + nx * curve;
    const midY = (p1.y + p2.y) / 2 + ny * curve;

    const pointOnCurve = (t: number) => {
      const omt = 1 - t;
      return {
        x: omt * omt * p1.x + 2 * omt * t * midX + t * t * p2.x,
        y: omt * omt * p1.y + 2 * omt * t * midY + t * t * p2.y,
      };
    };

    const pos = pointOnCurve(eased);
    const hop = Math.abs(Math.sin(nowMs / 75)) * (isRetreat ? 5.5 : 3.0);
    const curX = pos.x;
    const curY = pos.y - hop;
    const brand = DEFEAT_BRAND_SKINS[mv.defeatBrand];

    ctx.save();
    // 1) 곡선 퇴각 점선 경로 + 짙은 흙먼지 구름
    ctx.strokeStyle = isRetreat ? `${brand.color}CC` : "rgba(239, 68, 68, 0.92)";
    ctx.lineWidth = isRetreat ? 2.8 : 3.2;
    ctx.setLineDash(isRetreat ? [7, 5] : []);
    ctx.lineDashOffset = -(nowMs / 14) % 12;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(midX, midY, p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isRetreat) {
      for (const off of [0.03, 0.07, 0.12, 0.17]) {
        const tp = Math.max(0, eased - off);
        const dp = pointOnCurve(tp);
        ctx.fillStyle = `rgba(218, 200, 168, ${(0.55 - off * 2.6).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(dp.x, dp.y + 8, 12 * (1 - off * 2.2), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2) 2.5D 대형 유닛 스프라이트 (58px! 패퇴 시 꺾인 기울기 + 흑백/붉은 패퇴 틴트!)
    const img = getCachedPropImage(mv.spriteKind);
    ctx.save();
    ctx.translate(curX, curY);
    if (isRetreat) {
      ctx.rotate(p2.x < p1.x ? -0.24 : 0.24);
      ctx.filter = "grayscale(70%) brightness(0.9)";
    }
    if (img) {
      const sz = mv.spriteKind === "WARSHIP" ? 64 : 58;
      ctx.drawImage(img, -sz / 2, 6 - sz * MUSE_PROP_ANCHOR_Y, sz, sz);
    }
    ctx.filter = "none";
    ctx.restore();

    // 3) 패퇴 낙인 오라 (불꽃/번개/깃발 꺾임/해일)
    if (isRetreat && mv.defeatBrand !== "NONE") {
      const glow = ctx.createRadialGradient(curX, curY - 8, 2, curX, curY - 8, 26);
      glow.addColorStop(0, `${brand.color}88`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(curX, curY - 8, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = "bold 15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(brand.icon, curX + 19, curY - 24);
    }

    // 4) 출격/교전 시 실시간 빨간 체력 바
    if (mv.hpRatio !== undefined && !isRetreat) {
      const bw = 44;
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.fillRect(curX - bw / 2, curY - 36, bw, 5);
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(curX - bw / 2 + 1, curY - 35, Math.max(2, (bw - 2) * mv.hpRatio), 3);
    }

    // 5) 패주 말풍선 (동시 최대 2개만 선명하게 노출 → 스프라이트 가림 ZERO!)
    if (mv.speechBubble && progress > 0.14 && progress < 0.62 && renderedBubbles < 2) {
      renderedBubbles += 1;
      ctx.font = "900 9.5px sans-serif";
      const sw = Math.max(70, Math.ceil(ctx.measureText(mv.speechBubble).width) + 12);
      const sy = curY - 46;
      ctx.fillStyle = "rgba(255, 251, 235, 0.94)";
      ctx.beginPath();
      ctx.roundRect(curX - sw / 2, sy, sw, 16, 4.5);
      ctx.fill();
      ctx.strokeStyle = isRetreat ? brand.color : "#DC2626";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#1E1B18";
      ctx.fillText(mv.speechBubble, curX, sy + 8);
    }

    // 6) 초미니멀 2글자 상태 태그 (에셋 본체를 가리지 않도록 작고 선명하게!)
    const shortTag =
      mv.mode === "NPC_RETREAT_HOME"
        ? "↩ 귀환"
        : mv.mode === "BOWLING_SCATTER"
          ? `${brand.icon} 패주`
          : "⚔ 출격";
    ctx.font = "900 8.5px sans-serif";
    const bw = Math.max(40, Math.ceil(ctx.measureText(shortTag).width) + 10);
    ctx.fillStyle = isRetreat ? "rgba(69, 10, 10, 0.88)" : "rgba(153, 27, 27, 0.9)";
    ctx.beginPath();
    ctx.roundRect(curX - bw / 2, curY + 14, bw, 13, 3);
    ctx.fill();
    ctx.strokeStyle = isRetreat ? brand.color : "#FCA5A5";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FEF2F2";
    ctx.fillText(shortTag, curX, curY + 20.5);
    ctx.restore();
  }
}

/** 6. 성채 상단 천하결전 스타일 초대형 실시간 성벽 내구도 바 + 1틱 Limit 마커 + 대형 화염/흑연 */
function drawLiveCitySiegeHud(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  hud: LiveCitySiegeHudState,
  nowMs: number
): void {
  const { x, y } = new HexCoord(hud.q, hud.r).toPixel(hexSize);
  const ratio = Math.max(0, Math.min(1, hud.currentDurability / Math.max(1, hud.maxDurability)));
  const limitRatio = Math.max(0.03, Math.min(0.2, hud.limitFloor / Math.max(1, hud.maxDurability)));

  ctx.save();
  // 빈사/교전 성벽 위 다중 대형 화염 + 짙은 검은 연기 기둥! (2.5배 시인성 강화!)
  if (hud.burningIntensity > 0) {
    const flames = Math.max(5, Math.round(hud.burningIntensity * 12));
    for (let i = 0; i < flames; i++) {
      const fx = x + Math.cos(i * 1.35) * 56;
      const fy = y + Math.sin(i * 1.35) * 30;
      const p = ((nowMs / 620) + i * 0.17) % 1;
      // 짙은 흑연 기둥
      ctx.fillStyle = `rgba(14, 14, 18, ${(0.85 * (1 - p) * hud.burningIntensity).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx + Math.sin(nowMs / 260 + i) * 9, fy - 18 - p * 86, 16 + p * 20, 0, Math.PI * 2);
      ctx.fill();
      // 주황/황금 맹렬한 불기둥
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(249, 115, 22, ${(0.96 * (1 - p * 0.5)).toFixed(2)})`
          : `rgba(254, 240, 138, ${(0.92 * (1 - p * 0.65)).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy - 6 - p * 38, 15 * (1 - p * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 초대형 성벽 내구도 바 (폭 196px!)
  const barW = 196;
  const barH = 18;
  const bx = x - barW / 2;
  const by = y - 104;

  ctx.fillStyle = "rgba(10, 14, 22, 0.96)";
  ctx.beginPath();
  ctx.roundRect(bx - 6, by - 22, barW + 12, 48, 5);
  ctx.fill();
  ctx.strokeStyle = ratio <= limitRatio + 0.02 ? "#EF4444" : "#FACC15";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 상단 상태 타이틀
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 10.5px sans-serif";
  ctx.fillStyle = ratio <= limitRatio + 0.02 ? "#FCA5A5" : "#FEF08A";
  ctx.fillText(`🔥 ${hud.cityName} · ${hud.phaseText} (수비 ${hud.aliveGarrisonSquads}/${hud.totalGarrisonSquads})`, x, by - 10);

  // 게이지 배경
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 3);
  ctx.fill();

  // 게이지 본체 (고체력 초록 -> 중체력 주황 -> 빈사 붉음)
  const fillW = Math.round(barW * ratio);
  if (fillW > 0) {
    ctx.fillStyle = ratio > 0.45 ? "#22C55E" : ratio > limitRatio + 0.03 ? "#F97316" : "#EF4444";
    ctx.beginPath();
    ctx.roundRect(bx, by, fillW, barH, 3);
    ctx.fill();
  }

  // 1틱 공방 Limit 빨간 잠금 세로선!
  const limitX = bx + Math.round(barW * limitRatio);
  ctx.strokeStyle = "#FEF08A";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(limitX, by - 2);
  ctx.lineTo(limitX, by + barH + 2);
  ctx.stroke();

  // 중앙 내구도 숫자 ("3,532,740 / 4,000,000")
  ctx.font = "900 11px monospace";
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = "rgba(8, 10, 14, 0.95)";
  const durText = `${hud.currentDurability.toLocaleString()} / ${hud.maxDurability.toLocaleString()}`;
  ctx.strokeText(durText, x, by + barH / 2 + 0.5);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(durText, x, by + barH / 2 + 0.5);

  // 1틱 공방 Limit 도달 시 성벽 HP바 바로 위 전용 슬롯에 고대비 펄스 경고 노출 (연참 링과 겹침 0%!)
  if (hud.currentDurability > 0 && hud.currentDurability <= hud.limitFloor) {
    const warnPulse = 0.82 + 0.18 * Math.sin(nowMs / 130);
    const warnY = by - 46;
    ctx.fillStyle = `rgba(185, 28, 28, ${warnPulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.roundRect(bx - 16, warnY, barW + 32, 20, 4);
    ctx.fill();
    ctx.strokeStyle = "#FEF08A";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.font = "900 10px sans-serif";
    ctx.fillStyle = "#FEF08A";
    ctx.fillText("🛡️ 1틱 공방 Limit! 공성병기 불가 · 막타 결전!", x, warnY + 10);
  }

  ctx.restore();
}

/** 7. 성벽 공성 틱 데미지(굵은 흰색 690/600/500 대형 팝업) + 폭발 */
function drawSiegeWallTickPops(
  ctx: CanvasRenderingContext2D,
  hexSize: number,
  pops: ReadonlyArray<SiegeWallTickPopEvent>,
  nowMs: number
): void {
  for (const pop of pops) {
    if (nowMs < pop.startMs || nowMs > pop.endMs) continue;
    const p = Math.max(0, Math.min(1, (nowMs - pop.startMs) / Math.max(1, pop.endMs - pop.startMs)));
    const { x, y } = new HexCoord(pop.q, pop.r).toPixel(hexSize);
    const alpha = p < 0.72 ? 1 : (1 - p) / 0.28;
    const floatY = y - 34 - p * 54;

    ctx.save();
    // 대형 폭발 화염구 + 충격파
    const ringR = 14 + p * (pop.isFinalCapture ? 95 : 58);
    ctx.strokeStyle = pop.isFinalCapture
      ? `rgba(250, 204, 21, ${(1 - p).toFixed(2)})`
      : `rgba(251, 146, 60, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = pop.isFinalCapture ? 5 * (1 - p) : 3.5 * (1 - p);
    ctx.beginPath();
    ctx.arc(x, y - 6, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const mainText = pop.isFinalCapture
      ? `👑 마지막 일격! -${pop.damageValue}`
      : pop.isLimitWarning
        ? "🛡️ 1틱 공방 Limit 잠금!"
        : `${pop.damageValue}`;

    ctx.font = pop.isFinalCapture || pop.isLimitWarning ? "900 18px sans-serif" : "900 28px monospace";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(8, 10, 14, 0.98)";
    ctx.strokeText(mainText, x, floatY);
    ctx.fillStyle = pop.isFinalCapture ? "#FEF08A" : pop.isLimitWarning ? "#FCA5A5" : "#FFFFFF";
    ctx.fillText(mainText, x, floatY);

    ctx.font = "900 11px sans-serif";
    ctx.lineWidth = 3.5;
    ctx.strokeText(pop.sourceLabel, x, floatY + 21);
    ctx.fillStyle = "#FDE68A";
    ctx.fillText(pop.sourceLabel, x, floatY + 21);
    ctx.restore();
  }
}

/** Pass 5 최상단 통합 엔트리 v2 */
export function drawSiegeAndBowlingOverlay(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly data: SiegeBowlingOverlayData;
  readonly getCachedPortrait: (url: string | null | undefined) => HTMLImageElement | null;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
  readonly skipStreaks?: boolean;
}): void {
  const { ctx, hexSize, data, getCachedPortrait, minX, maxX, minY, maxY, nowMs, skipStreaks = false } = params;
  drawSiegeRoadChain(ctx, hexSize, data.roadChain, nowMs);
  drawForwardCamps(ctx, hexSize, data.forwardCamps, data.spriteMovements, minX, maxX, minY, maxY, nowMs);
  drawAdditiveMarchWeb(ctx, hexSize, data.additiveRays, nowMs);
  drawActiveSiegeSites(ctx, hexSize, data.siegeSites, nowMs);
  drawSiegeProjectiles(ctx, hexSize, data.projectiles, nowMs);
  drawSpriteUnitMovements(ctx, hexSize, data.spriteMovements, nowMs);
  if (data.liveCityHud) {
    drawLiveCitySiegeHud(ctx, hexSize, data.liveCityHud, nowMs);
  }
  drawSiegeWallTickPops(ctx, hexSize, data.wallTickPops, nowMs);
  if (!skipStreaks) {
    drawInWorldKillStreaksV2({
      ctx,
      hexSize,
      streaks: data.inWorldStreaks,
      getCachedPortrait,
      nowMs,
    });
  }
}
