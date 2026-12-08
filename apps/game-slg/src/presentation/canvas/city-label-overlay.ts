import type { CityEntity } from "@/domain/entities/game-models";
import { getNpcCityProfile, getRemainingHoldSeconds } from "@/domain/services/city-siege-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";

function formatShortTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export interface DrawWorldCityLabelsParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly zoom: number;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}

/**
 * 최상단 NPC 성채 명패 · 회전 아우라 · 성문 서브 배지 · 성채 고유 특성 타이틀
 * - getNpcCityProfile(city)와 단일 진실 공급원(Lv.15 황성 / Lv.13 주부 / Lv.10 군부)으로 100% 동기화
 * - 유양 Lv.13 레퍼런스 문법([레벨 | 성명] + 성문 소형 배지 + 확대 시 고유 특성 금빛 타이틀) 반영
 */
export function drawWorldCityLabels({
  ctx,
  hexSize,
  zoom,
  cities,
  minX,
  maxX,
  minY,
  maxY,
  nowMs,
}: DrawWorldCityLabelsParams): void {
  for (const city of cities) {
    const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(hexSize);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const profile = getNpcCityProfile(city);
    const isKing = city.tier <= 1;
    const offsetY = isKing ? hexSize * 0.85 : city.tier === 2 ? hexSize * 0.68 : hexSize * 0.56;

    // 1. 황성 / 수성 중 성채 회전 아우라
    if (isKing || city.status === "HOLDING") {
      ctx.save();
      ctx.translate(x, y - 4);
      ctx.rotate((nowMs / 7500) % (Math.PI * 2));
      ctx.strokeStyle = city.status === "HOLDING" ? "rgba(248,113,113,0.78)" : "rgba(250,204,21,0.70)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, isKing ? 44 : 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 확대 시 좌측 성곽 외곽 성문 서브 배지 (예: "13 서성문")
    if (zoom >= 0.82) {
      const primaryGate = profile.gateLabel.split("·")[0]?.trim() || "서성문";
      const gateTag = `${profile.level} ${primaryGate}`;
      const gateW = Math.max(48, gateTag.length * 6.2 + 12);
      const gx = x - (isKing ? 54 : 44);
      const gy = y - (isKing ? 18 : 14);

      ctx.save();
      ctx.fillStyle = "rgba(18, 24, 34, 0.88)";
      ctx.beginPath();
      ctx.roundRect(gx - gateW / 2, gy - 8, gateW, 15, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(189, 160, 110, 0.62)";
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#E9DFC8";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText(gateTag, gx, gy - 0.5);
      ctx.restore();
    }

    // 3. 성채 메인 명패 ([레벨 | 성명] + 하단 등급/수성/기부 상태)
    const labelW = isKing ? 104 : 92;
    const labelH = 29;
    const leftX = x - labelW / 2;
    const topY = y + offsetY;

    ctx.save();
    ctx.fillStyle = "rgba(18, 24, 32, 0.94)";
    ctx.beginPath();
    ctx.roundRect(leftX, topY, labelW, labelH, 3);
    ctx.fill();
    ctx.strokeStyle = city.status === "HOLDING" ? "#F87171" : "#DFC186";
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 좌측 레벨 금빛 배지 칸
    const lvBoxW = 24;
    ctx.fillStyle = isKing ? "rgba(180, 122, 24, 0.85)" : "rgba(49, 59, 74, 0.95)";
    ctx.beginPath();
    ctx.roundRect(leftX + 2, topY + 2, lvBoxW, 14, 2);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFF7D6";
    ctx.font = "900 9.5px monospace";
    ctx.fillText(`${profile.level}`, leftX + 2 + lvBoxW / 2, topY + 9);

    // 성 이름
    ctx.fillStyle = "#FFF7E2";
    ctx.font = isKing ? "bold 11px sans-serif" : "bold 10.5px sans-serif";
    ctx.fillText(city.name, leftX + lvBoxW + (labelW - lvBoxW) / 2, topY + 9.5);

    // 하단 상태 / 등급 라인
    if (city.status === "HOLDING") {
      const remain = getRemainingHoldSeconds(city, nowMs);
      ctx.fillStyle = "#FCA5A5";
      ctx.font = "bold 8.5px monospace";
      ctx.fillText(`수성 ${formatShortTimer(remain)}`, x, topY + 22);
    } else if (city.status === "DONATED") {
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText("기부확정", x, topY + 22);
    } else {
      ctx.fillStyle = "#F0D395";
      ctx.font = "bold 8.5px sans-serif";
      ctx.fillText(`${profile.gradeLabel} · 패업+${profile.hegemonyScore}`, x, topY + 22);
    }

    // 4. 확대 시 성채 고유 전략 특성 금빛 타이틀 (예: "옆구리공격")
    if (zoom >= 0.92) {
      ctx.font = "900 10px sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10, 12, 16, 0.92)";
      ctx.strokeText(profile.traitTitle, x, topY + labelH + 10);
      ctx.fillStyle = "#F6D992";
      ctx.fillText(profile.traitTitle, x, topY + labelH + 10);
    }
    ctx.restore();
  }
}
