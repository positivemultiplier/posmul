import type { ActiveTerrainTacticState } from "@/domain/services/battlefield-terrain-tactics";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { formatCountdownMMSS } from "./march-motion-kinematics";
import { getHexVertices } from "./map-projection";

/**
 * 월드맵 전장 지형 계략 실시간 VFX 오버레이 (화공 · 수공 · 매복)
 * - youxiandechilun/sanguo-slg `tactics.go` 연동 시각화
 */
export function drawTerrainTacticsVfxOverlay(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly hexSize: number;
  readonly activeTactics: ReadonlyArray<ActiveTerrainTacticState>;
  readonly myPlayerId: string | null;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly nowMs: number;
}): void {
  const { ctx, hexSize, activeTactics, myPlayerId, minX, maxX, minY, maxY, nowMs } = params;
  if (activeTactics.length === 0) return;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  for (const item of activeTactics) {
    const remMs = item.expiresAtMs - nowMs;
    if (remMs <= 0) continue;
    // 매복은 시전자(아군)에게만 표시
    if (item.tactic === "AMBUSH" && myPlayerId && item.casterPlayerId !== myPlayerId) continue;

    const { x, y } = new HexCoord(item.q, item.r).toPixel(hexSize);
    if (x < minX - hexSize || x > maxX + hexSize || y < minY - hexSize || y > maxY + hexSize) {
      continue;
    }

    const verts = getHexVertices(x, y, hexSize * 0.9);
    const timeTxt = formatCountdownMMSS(remMs);

    if (item.tactic === "FIRE") {
      // 🔥 화공: 타오르는 주황·황금 화염 바닥 글로우 + 상승 불티 파티클
      const flicker = 0.72 + 0.28 * Math.sin(nowMs / 110 + item.q * 3 + item.r);
      ctx.fillStyle = `rgba(234, 88, 12, ${(0.24 * flicker).toFixed(2)})`;
      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.75 * flicker).toFixed(2)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const sparkP = ((nowMs / 680) + i * 0.25 + (item.q % 5) * 0.1) % 1;
        const sx = x + Math.sin(i * 2.1 + nowMs / 240) * 14;
        const sy = y + 6 - sparkP * 26;
        const sr = (1 - sparkP) * 4.2 + 1.2;
        ctx.fillStyle = sparkP < 0.45 ? "#FEF08A" : `rgba(249, 115, 22, ${(1 - sparkP).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = "900 8.5px monospace";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "rgba(18, 6, 4, 0.94)";
      ctx.strokeText(`🔥화공 ${timeTxt}`, x, y - hexSize * 0.46);
      ctx.fillStyle = "#FED7AA";
      ctx.fillText(`🔥화공 ${timeTxt}`, x, y - hexSize * 0.46);
    } else if (item.tactic === "FLOOD") {
      // 🌊 수공: 침수 푸른 물결 파동 + 감속 경고
      const waveP = (nowMs / 1300) % 1;
      ctx.fillStyle = "rgba(14, 116, 144, 0.28)";
      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(103, 232, 249, ${(1 - waveP * 0.7).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x, y + 1, hexSize * (0.35 + waveP * 0.45), hexSize * (0.18 + waveP * 0.22), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = "900 8.5px monospace";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "rgba(6, 14, 24, 0.94)";
      ctx.strokeText(`🌊수공 ${timeTxt}`, x, y - hexSize * 0.46);
      ctx.fillStyle = "#A5F3FC";
      ctx.fillText(`🌊수공 ${timeTxt}`, x, y - hexSize * 0.46);
    } else {
      // 🌿 매복: 아군 전용 은신 녹색 점선 링 + 매복 기습 표시
      const pulse = 0.55 + 0.45 * Math.sin(nowMs / 320);
      ctx.strokeStyle = `rgba(52, 211, 153, ${(0.55 * pulse).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(x, y + 1, hexSize * 0.56, hexSize * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = "900 8.5px monospace";
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "rgba(4, 18, 12, 0.94)";
      ctx.strokeText(`🌿매복 ${timeTxt}`, x, y - hexSize * 0.46);
      ctx.fillStyle = "#6EE7B7";
      ctx.fillText(`🌿매복 ${timeTxt}`, x, y - hexSize * 0.46);
    }
  }

  ctx.restore();
}
