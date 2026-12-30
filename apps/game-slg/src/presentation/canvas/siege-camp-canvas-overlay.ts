import type { MarchEntity } from "@/domain/entities/game-models";
import type { WorldSiegeCampState } from "@/domain/services/npc-city-siege-camp.service";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { getHexVertices, MAP_HEX_SIZE } from "./map-projection";

const HEX_SIZE = MAP_HEX_SIZE;

function formatRemainMMSS(remainMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/**
 * MOD-07: 월드맵 2D 캔버스 위 4성문 [공성 부지 중심] · [공성 대영] · [선전포고 카운트다운] 렌더링
 */
export function drawWorldSiegeCampMarkers(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly camps: ReadonlyArray<WorldSiegeCampState>;
  readonly myPlayerId: string | null;
  readonly activeMarches?: ReadonlyArray<Pick<MarchEntity, "squadId" | "status" | "targetQ" | "targetR">>;
  readonly garrisonedSquads?: ReadonlyArray<{ readonly id: string; readonly q: number; readonly r: number }>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly zoom: number;
  readonly nowMs: number;
}): void {
  const {
    ctx,
    camps,
    myPlayerId,
    activeMarches = [],
    garrisonedSquads = [],
    minX,
    maxX,
    minY,
    maxY,
    zoom,
    nowMs,
  } = params;
  if (camps.length === 0) return;

  ctx.save();
  for (const camp of camps) {
    const { x, y } = new HexCoord(camp.q, camp.r).toPixel(HEX_SIZE);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    // 줌아웃 시에는 중립 부지는 생략하고 활성 대영/선전포고만 노출해 시인성 유지
    if (zoom < 0.48 && camp.phase === "FOUNDATION_NEUTRAL") continue;

    const verts = getHexVertices(x, y, HEX_SIZE * 0.92);
    const isMine = Boolean(myPlayerId && camp.ownerPlayerId === myPlayerId);
    const isDeclared = camp.phase === "DECLARED_COUNTDOWN";
    const isCampBuilt = camp.phase === "CAMP_BUILT";
    const isOccupied = camp.phase === "FOUNDATION_OCCUPIED";
    const isCaptured = camp.phase === "CAPTURED";

    // 1) 선전포고 중: 공성 대영 -> 성문으로 향하는 붉은-황금 공성 진격선
    if (isDeclared) {
      const gatePt = new HexCoord(camp.gateQ, camp.gateR).toPixel(HEX_SIZE);
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -((nowMs / 45) % 24);
      ctx.moveTo(x, y);
      ctx.lineTo(gatePt.x, gatePt.y);
      ctx.strokeStyle = "rgba(251, 113, 133, 0.92)";
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
    }

    // 2) 아이소메트릭 다이아몬드 바닥 마커
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();

    if (isDeclared) {
      const pulse = 0.55 + 0.35 * Math.sin(nowMs / 220);
      ctx.fillStyle = `rgba(190, 18, 60, ${0.26 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = "#FDA4AF";
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else if (isCampBuilt) {
      ctx.fillStyle = isMine ? "rgba(217, 119, 6, 0.28)" : "rgba(180, 83, 9, 0.24)";
      ctx.fill();
      ctx.strokeStyle = "#FCD34D";
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (isOccupied) {
      ctx.fillStyle = isMine ? "rgba(16, 185, 129, 0.24)" : "rgba(244, 63, 94, 0.22)";
      ctx.fill();
      ctx.strokeStyle = isMine ? "#6EE7B7" : "#FDA4AF";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (isCaptured) {
      ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 224, 71, 0.7)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      // 중립 공성 부지 중심 (점선 청동 다이아몬드)
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = "rgba(180, 130, 60, 0.15)";
      ctx.fill();
      ctx.strokeStyle = "rgba(223, 193, 134, 0.78)";
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.restore();
    }

    // 3) 중앙 라벨 배지 (실제 집결 완료 / 이동 중 실시간 집계)
    let label = `⛺ 공성 부지`;
    let bg = "rgba(22, 29, 40, 0.88)";
    let border = "rgba(223, 193, 134, 0.75)";
    let textColor = "#F5E6C4";

    if (isDeclared) {
      const remainMs = camp.launchAtMs ? Math.max(0, camp.launchAtMs - nowMs) : 0;
      const delegatedIds = new Set(camp.delegatedSquads.map((s) => s.squadId));
      const arrivedCnt = garrisonedSquads.filter(
        (g) => g.q === camp.q && g.r === camp.r && delegatedIds.has(g.id)
      ).length;
      const enRouteCnt = activeMarches.filter(
        (m) => m.status === "MARCHING" && m.targetQ === camp.q && m.targetR === camp.r && delegatedIds.has(m.squadId)
      ).length;
      const countText =
        enRouteCnt > 0 ? `집결 ${arrivedCnt} · 이동 ${enRouteCnt}` : `집결 ${arrivedCnt}부대`;
      label = `⚔️ 공성 ${formatRemainMMSS(remainMs)} (${countText})`;
      bg = "rgba(127, 29, 29, 0.94)";
      border = "#FCA5A5";
      textColor = "#FFF1F2";
    } else if (isCampBuilt) {
      label = `🏕️ 공성 대영 · ${camp.gateLabel}`;
      bg = "rgba(69, 39, 10, 0.92)";
      border = "#FCD34D";
      textColor = "#FEF3C7";
    } else if (isOccupied) {
      label = `🚩 부지 점령 · ${camp.ownerNickname ?? "아군"}`;
      bg = isMine ? "rgba(6, 78, 59, 0.9)" : "rgba(136, 19, 55, 0.9)";
      border = isMine ? "#6EE7B7" : "#FDA4AF";
      textColor = "#ECFDF5";
    } else if (isCaptured) {
      label = `👑 전출가능`;
      bg = "rgba(42, 33, 12, 0.88)";
      border = "#FDE047";
      textColor = "#FEF9C3";
    }

    ctx.font = isDeclared
      ? "700 11px system-ui, -apple-system, sans-serif"
      : "600 10px system-ui, -apple-system, sans-serif";
    const textWidth = ctx.measureText(label).width;
    const pillW = textWidth + 12;
    const pillH = 18;
    const pillX = x - pillW / 2;
    const pillY = y - pillH / 2;

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);
  }
  ctx.restore();
}
