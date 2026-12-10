import type { MarchEntity } from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { drawTileBattleClash } from "./hex-city-models";

export { drawDifferentiatedCity, drawDifferentiatedHomeCastle } from "./hex-city-models";

const PROVINCE_LABELS: ReadonlyArray<{
  readonly q: number;
  readonly r: number;
  readonly title: string;
  readonly sub: string;
}> = [
  { q: 20, r: 17, title: "사예 · 낙양", sub: "천하 황성" },
  { q: 27, r: 7, title: "하북 · 업성", sub: "북방 출생주" },
  { q: 9, r: 15, title: "관중 · 장안", sub: "서부 출생주" },
  { q: 25, r: 27, title: "예주 · 허창", sub: "중원 자원주" },
  { q: 26, r: 14, title: "연주 · 복양", sub: "동북 자원주" },
  { q: 33, r: 19, title: "서주 · 하비", sub: "동부 출생주" },
  { q: 7, r: 32, title: "파촉 · 성도", sub: "서남 출생주" },
  { q: 19, r: 33, title: "형주 · 양양", sub: "중남 출생주" },
  { q: 31, r: 33, title: "강동 · 건업", sub: "동남 출생주" },
];

const IMPERIAL_ROADS: ReadonlyArray<readonly [[number, number], [number, number]]> = [
  [[20, 20], [25, 24]],
  [[20, 20], [18, 10]],
  [[18, 10], [27, 10]],
  [[20, 20], [12, 16]],
  [[12, 16], [9, 18]],
  [[25, 24], [31, 30]],
];

const portraitCache = new Map<string, HTMLImageElement | "LOADING" | "ERROR">();

function getCachedPortrait(url: string | null | undefined): HTMLImageElement | null {
  if (!url || typeof window === "undefined") return null;
  const cached = portraitCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === "LOADING" || cached === "ERROR") return null;

  portraitCache.set(url, "LOADING");
  const img = new Image();
  img.onload = () => portraitCache.set(url, img);
  img.onerror = () => portraitCache.set(url, "ERROR");
  img.src = url;
  return null;
}

/**
 * 중원 도로망 · 지역명 · 검색 하이라이트 핑 · 3단계 왕복 행군(출진 → 실시간 교전 → 2배속 고속 귀환)
 */
export function drawWorldOverlays(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly myPlayerId: string | null;
  readonly highlightedTileKeys: ReadonlySet<string>;
  readonly nowMs: number;
}) {
  const { ctx, hexSize, activeMarches, myPlayerId, highlightedTileKeys, nowMs } = params;

  // 1. 군사 도로망
  ctx.save();
  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = "rgba(223, 193, 134, 0.24)";
  ctx.lineWidth = 2.0;
  for (const [[q1, r1], [q2, r2]] of IMPERIAL_ROADS) {
    const p1 = new HexCoord(q1, r1).toPixel(hexSize);
    const p2 = new HexCoord(q2, r2).toPixel(hexSize);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();

  // 2. 지역 워터마크
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const prov of PROVINCE_LABELS) {
    const { x, y } = new HexCoord(prov.q, prov.r).toPixel(hexSize);
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.font = "900 18px sans-serif";
    ctx.fillText(prov.title, x, y);
    ctx.fillStyle = "rgba(223, 193, 134, 0.30)";
    ctx.font = "600 9.5px sans-serif";
    ctx.fillText(prov.sub, x, y + 16);
  }
  ctx.restore();

  // 3. 토지 검색 하이라이트 황금 펄스 핑
  if (highlightedTileKeys.size > 0) {
    const pingP = (nowMs / 950) % 1;
    ctx.save();
    for (const key of highlightedTileKeys) {
      const [qs, rs] = key.split(",");
      const q = Number(qs);
      const r = Number(rs);
      if (Number.isNaN(q) || Number.isNaN(r)) continue;
      const { x, y } = new HexCoord(q, r).toPixel(hexSize);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.92 - pingP * 0.7})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, hexSize * (0.45 + pingP * 0.55), 0, Math.PI * 2);
      ctx.stroke();

      // 상단 역삼각 핀
      const bob = Math.sin(nowMs / 240) * 3;
      ctx.fillStyle = "#FACC15";
      ctx.beginPath();
      ctx.moveTo(x, y - hexSize * 0.42 + bob);
      ctx.lineTo(x - 6, y - hexSize * 0.72 + bob);
      ctx.lineTo(x + 6, y - hexSize * 0.72 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. ★ 3단계 왕복 행군 렌더링: 출진 → 타일 실시간 교전(CLASH) → 2배속 고속 귀환(RETURN) ★
  for (const march of activeMarches) {
    const originPx = new HexCoord(march.originQ, march.originR).toPixel(hexSize);
    const targetPx = new HexCoord(march.targetQ, march.targetR).toPixel(hexSize);
    const startMs = new Date(march.departedAt).getTime();
    const battleEndsMs = march.battleEndsAt ? new Date(march.battleEndsAt).getTime() : startMs;
    const endMs = new Date(march.arrivesAt).getTime();
    const isMine = march.playerId === myPlayerId;
    const isReturn = march.actionType === "RETURN";
    const portraitImg = getCachedPortrait(march.commanderPortraitUrl);

    // Phase A: 타일 교전 애니메이션 (RETURN 행군 중 battleEndsMs 이전 3.5초)
    if (isReturn && nowMs < battleEndsMs) {
      const clashProgress = Math.max(0, Math.min(1, (nowMs - startMs) / Math.max(1, battleEndsMs - startMs)));
      drawTileBattleClash({
        ctx,
        x: originPx.x,
        y: originPx.y,
        march,
        portraitImg,
        progress: clashProgress,
        nowMs,
      });
      continue;
    }

    // Phase B: 출진(1x) 또는 고속 귀환(2x) 이동 보간
    const moveStartMs = isReturn ? battleEndsMs : startMs;
    const progress = Math.max(0, Math.min(1, (nowMs - moveStartMs) / Math.max(1, endMs - moveStartMs)));
    const remainSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));

    // 흐르는 행군 궤적선 (출진=스카이/레드, 고속귀환=에메랄드 빠른 흐름)
    ctx.save();
    ctx.setLineDash(isReturn ? [10, 4] : [7, 5]);
    ctx.lineDashOffset = -(nowMs / (isReturn ? 18 : 35)) % 14;
    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "#38BDF8" : "#F87171";
    ctx.lineWidth = isReturn ? 3.0 : 2.6;
    ctx.beginPath();
    ctx.moveTo(originPx.x, originPx.y);
    ctx.lineTo(targetPx.x, targetPx.y);
    ctx.stroke();
    ctx.restore();

    const curX = originPx.x + (targetPx.x - originPx.x) * progress;
    const curY = originPx.y + (targetPx.y - originPx.y) * progress;
    const angle = Math.atan2(targetPx.y - originPx.y, targetPx.x - originPx.x);
    const avatarR = 17;

    // 고속 귀환 시 2배속 잔상(스피드 트레일)
    if (isReturn) {
      for (const offset of [0.06, 0.12]) {
        const tp = Math.max(0, progress - offset);
        const tx = originPx.x + (targetPx.x - originPx.x) * tp;
        const ty = originPx.y + (targetPx.y - originPx.y) * tp;
        ctx.fillStyle = `rgba(52, 211, 153, ${0.32 - offset * 1.8})`;
        ctx.beginPath();
        ctx.arc(tx, ty, avatarR * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 진행 방향 화살표 팁
    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(angle);
    ctx.fillStyle = isReturn ? "#34D399" : isMine ? "#FACC15" : "#EF4444";
    ctx.beginPath();
    ctx.moveTo(avatarR + 8, 0);
    ctx.lineTo(avatarR + 1, -5);
    ctx.lineTo(avatarR + 1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 원형 장수 얼굴 초상화 클리핑
    ctx.save();
    ctx.shadowColor = isReturn ? "#34D399" : isMine ? "#FACC15" : "#EF4444";
    ctx.shadowBlur = 13;
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR, 0, Math.PI * 2);
    ctx.fillStyle = isMine ? "#1E293B" : "#450A0A";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR - 1, 0, Math.PI * 2);
    ctx.clip();
    if (portraitImg) {
      ctx.drawImage(portraitImg, curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
    } else {
      ctx.fillStyle = isReturn ? "#047857" : isMine ? "#1E3A5F" : "#991B1B";
      ctx.fillRect(curX - avatarR, curY - avatarR, avatarR * 2, avatarR * 2);
      ctx.fillStyle = "#FFFBEB";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((march.commanderName ?? "군").slice(0, 1), curX, curY);
    }
    ctx.restore();

    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "#FACC15" : "#F87171";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(curX, curY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    // 장수명 + 출진/귀환 남은 초 태그
    const modeLabel = isReturn ? "귀환" : "출진";
    const tagText = `${march.commanderName ?? "부대"} ${modeLabel} ${remainSec}s`;
    const tagW = Math.max(66, tagText.length * 6.2 + 12);
    ctx.fillStyle = isReturn ? "rgba(6, 52, 42, 0.94)" : "rgba(12, 18, 28, 0.92)";
    ctx.beginPath();
    ctx.roundRect(curX - tagW / 2, curY + avatarR + 3, tagW, 15, 3);
    ctx.fill();
    ctx.strokeStyle = isReturn ? "#34D399" : isMine ? "rgba(250, 204, 21, 0.78)" : "rgba(248, 113, 113, 0.78)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isReturn ? "#A7F3D0" : "#FEF08A";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, curX, curY + avatarR + 10.5);
  }

  // 5. 흐르는 구름 그림자
  ctx.save();
  for (let c = 0; c < 5; c++) {
    const cx = ((nowMs * (0.012 + c * 0.003) + c * 620) % 3400) - 200;
    const cy = 280 + c * 390;
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 220);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.20)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 220, 110, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
