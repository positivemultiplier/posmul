import type { CityEntity, MarchEntity } from "@/domain/entities/game-models";
import { getCityDefenseForceSpec } from "@/domain/services/city-siege-policy";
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
 * 성벽 위 다부대 방패 편대 아이콘 렌더링 (잔여 주둔부대 수에 비례해 최대 6개 편대 포진)
 */
function drawWallDefenseSquadFormation(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  aliveWaves: number,
  hasGarrison: boolean,
  isBattleActive: boolean
): void {
  const badgeCount = hasGarrison ? Math.max(1, Math.min(6, Math.ceil(aliveWaves / 2))) : 2;
  const spacing = 11;
  const startX = centerX - ((badgeCount - 1) * spacing) / 2;
  const y = centerY + 9;

  ctx.save();
  for (let i = 0; i < badgeCount; i += 1) {
    const bx = startX + i * spacing;
    ctx.beginPath();
    ctx.moveTo(bx, y - 5);
    ctx.lineTo(bx + 4.5, y - 2.5);
    ctx.lineTo(bx + 3.5, y + 3.5);
    ctx.lineTo(bx, y + 5.5);
    ctx.lineTo(bx - 3.5, y + 3.5);
    ctx.lineTo(bx - 4.5, y - 2.5);
    ctx.closePath();
    ctx.fillStyle = hasGarrison
      ? isBattleActive
        ? "#EF4444"
        : "#2563EB"
      : "#D97706";
    ctx.fill();
    ctx.strokeStyle = isBattleActive ? "#FEF08A" : "#E0F2FE";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * MOD-07: 월드맵 2D 캔버스 위 4성문 [공성 부지 중심] · [공성 대영] · [성벽 주둔부대 & 성방군 방어선] · [공성전 교전 연출]
 */
export function drawWorldSiegeCampMarkers(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly camps: ReadonlyArray<WorldSiegeCampState>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "id" | "centerQ" | "centerR">>;
  readonly myPlayerId: string | null;
  readonly activeMarches?: ReadonlyArray<
    Pick<MarchEntity, "squadId" | "status" | "actionType" | "originQ" | "originR" | "targetQ" | "targetR">
  >;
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
    cities = [],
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

  const cityById = new Map(cities.map((c) => [c.id, c]));

  ctx.save();
  for (const camp of camps) {
    const { x, y } = new HexCoord(camp.q, camp.r).toPixel(HEX_SIZE);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;

    const isMine = Boolean(myPlayerId && camp.ownerPlayerId === myPlayerId);
    const isDeclared = camp.phase === "DECLARED_COUNTDOWN";
    const isCampBuilt = camp.phase === "CAMP_BUILT";
    const isOccupied = camp.phase === "FOUNDATION_OCCUPIED";
    const isCaptured = camp.phase === "CAPTURED";

    const activeSiegeFromCamp = activeMarches.filter(
      (m) =>
        m.status === "MARCHING" &&
        m.actionType === "SIEGE" &&
        m.originQ === camp.q &&
        m.originR === camp.r
    );
    const isWallBattleActive = activeSiegeFromCamp.length > 0;

    // 줌아웃 시에는 중립 부지는 생략하고 활성 대영/선전포고/교전 중만 노출해 시인성 유지
    if (zoom < 0.48 && camp.phase === "FOUNDATION_NEUTRAL" && !isWallBattleActive) continue;

    const gatePt = new HexCoord(camp.gateQ, camp.gateR).toPixel(HEX_SIZE);
    const defenseSpec = getCityDefenseForceSpec(camp.cityTier);
    const aliveWaves =
      camp.gateGarrisonTroops <= 0
        ? 0
        : Math.max(
            1,
            Math.min(
              defenseSpec.wallGarrisonWaveCount,
              Math.ceil(
                (camp.gateGarrisonTroops / Math.max(1, camp.gateMaxGarrisonTroops)) *
                  defenseSpec.wallGarrisonWaveCount
              )
            )
          );

    // 0) 평시 성벽 방어수비대 초소 표시 (줌 >= 0.54, 아직 함락되지 않은 성채의 4성벽에 방어 편대 포진 시각화!)
    if (!isDeclared && !isWallBattleActive && !isCaptured && zoom >= 0.54) {
      drawWallDefenseSquadFormation(ctx, gatePt.x, gatePt.y - 4, aliveWaves, camp.gateGarrisonTroops > 0, false);
      if (camp.direction === "NORTH" || zoom >= 0.72) {
        const peaceWallLabel =
          camp.gateGarrisonTroops > 0
            ? `🛡️ 주둔 ${aliveWaves}/${defenseSpec.wallGarrisonWaveCount} · 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()}`
            : `🏰 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()} 방어`;
        ctx.font = "600 9.5px system-ui, -apple-system, sans-serif";
        const pw = ctx.measureText(peaceWallLabel).width + 10;
        const ph = 15;
        const px = gatePt.x - pw / 2;
        const py = gatePt.y - 20;
        ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
        ctx.strokeStyle = "rgba(96, 165, 250, 0.65)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#BFDBFE";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(peaceWallLabel, gatePt.x, py + ph / 2 + 0.5);
      }
    }

    // 1) 선전포고 또는 실공성 교전 중:
    //    (A) 성채 본성 -> 성벽(성문) 주둔부대 전개선 (파란 강철 점선)
    //    (B) 공성 주둔지 -> 성벽(성문) 공성 진격선 (붉은-황금 점선)
    //    (C) 성벽(성문) 위 다부대 방패 포진 + [주둔부대 X/Y · 성방군 Z] 듀얼 게이지
    if (isDeclared || isWallBattleActive) {
      const city = cityById.get(camp.cityId);
      if (city) {
        const cityPt = new HexCoord(city.centerQ, city.centerR).toPixel(HEX_SIZE);
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -((nowMs / 55) % 18);
        ctx.moveTo(cityPt.x, cityPt.y);
        ctx.lineTo(gatePt.x, gatePt.y);
        ctx.strokeStyle = "rgba(96, 165, 250, 0.85)";
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -((nowMs / 40) % 24);
      ctx.moveTo(x, y);
      ctx.lineTo(gatePt.x, gatePt.y);
      ctx.strokeStyle = isWallBattleActive ? "rgba(248, 113, 113, 0.98)" : "rgba(251, 113, 133, 0.9)";
      ctx.lineWidth = isWallBattleActive ? 3.8 : 3.0;
      ctx.stroke();
      ctx.restore();

      const wallVerts = getHexVertices(gatePt.x, gatePt.y, HEX_SIZE * 0.92);
      const wallHasGarrison = camp.gateGarrisonTroops > 0;
      const wallPlayerGarrisonCount = garrisonedSquads.filter(
        (g) => g.q === camp.gateQ && g.r === camp.gateR
      ).length;
      const wallPulse = 0.55 + 0.35 * Math.sin(nowMs / 180);

      ctx.save();
      ctx.beginPath();
      wallVerts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fillStyle = wallHasGarrison
        ? `rgba(37, 99, 235, ${0.22 + wallPulse * 0.14})`
        : `rgba(234, 88, 12, ${0.26 + wallPulse * 0.16})`;
      ctx.fill();
      ctx.strokeStyle = isWallBattleActive
        ? "#FDE047"
        : wallHasGarrison
          ? "#93C5FD"
          : "#FDBA74";
      ctx.lineWidth = isWallBattleActive ? 2.8 : 2.1;
      ctx.stroke();

      if (isWallBattleActive) {
        ctx.beginPath();
        ctx.arc(gatePt.x, gatePt.y, 16 + wallPulse * 8, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.85 - wallPulse * 0.35})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }

      // 성벽 위 다부대 방패 편대 배치
      drawWallDefenseSquadFormation(ctx, gatePt.x, gatePt.y, aliveWaves, wallHasGarrison, isWallBattleActive);

      const wallLabel = wallHasGarrison
        ? isWallBattleActive
          ? `⚔️ 성벽 교전 · 주둔 ${aliveWaves}/${defenseSpec.wallGarrisonWaveCount}부대 (${camp.gateGarrisonTroops.toLocaleString()})`
          : wallPlayerGarrisonCount > 0
            ? `🛡️ 성벽 주둔 ${aliveWaves}/${defenseSpec.wallGarrisonWaveCount} (+${wallPlayerGarrisonCount}유저) · 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()}`
            : `🛡️ 성벽 주둔 ${aliveWaves}/${defenseSpec.wallGarrisonWaveCount}부대 · 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()}`
        : `🏰 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()} 방어 · 내구 ${camp.gateCurrentDurability.toLocaleString()}`;

      ctx.font = "700 10px system-ui, -apple-system, sans-serif";
      const wTextW = ctx.measureText(wallLabel).width;
      const wPillW = wTextW + 12;
      const wPillH = 22;
      const wPillX = gatePt.x - wPillW / 2;
      const wPillY = gatePt.y - 28;

      ctx.fillStyle = wallHasGarrison ? "rgba(15, 23, 42, 0.94)" : "rgba(67, 20, 7, 0.94)";
      ctx.strokeStyle = wallHasGarrison ? "#60A5FA" : "#FB923C";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(wPillX, wPillY, wPillW, wPillH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = wallHasGarrison ? "#DBEAFE" : "#FFEDD5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(wallLabel, gatePt.x, wPillY + 8);

      const barW = wPillW - 10;
      const barX = wPillX + 5;
      const barY = wPillY + 16;
      const barRatio = wallHasGarrison
        ? Math.max(0, Math.min(1, camp.gateGarrisonTroops / Math.max(1, camp.gateMaxGarrisonTroops)))
        : Math.max(0, Math.min(1, camp.gateCurrentDurability / Math.max(1, camp.gateMaxDurability)));
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(barX, barY, barW, 3);
      ctx.fillStyle = wallHasGarrison ? "#38BDF8" : "#F59E0B";
      ctx.fillRect(barX, barY, Math.round(barW * barRatio), 3);
      ctx.restore();
    }

    // 2) 공성 부지 / 공성 대영 아이소메트릭 다이아몬드 바닥 마커
    const verts = getHexVertices(x, y, HEX_SIZE * 0.92);
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();

    if (isDeclared || isWallBattleActive) {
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
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = "rgba(180, 130, 60, 0.15)";
      ctx.fill();
      ctx.strokeStyle = "rgba(223, 193, 134, 0.78)";
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.restore();
    }

    // 3) 중앙 라벨 배지
    let label = `⛺ 공성 부지`;
    let bg = "rgba(22, 29, 40, 0.88)";
    let border = "rgba(223, 193, 134, 0.75)";
    let textColor = "#F5E6C4";

    if (isWallBattleActive) {
      label = `⚔️ 성벽 공성 중 (${activeSiegeFromCamp.length}부대 진격)`;
      bg = "rgba(153, 27, 27, 0.96)";
      border = "#FDE047";
      textColor = "#FEF9C3";
    } else if (isDeclared) {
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

    ctx.font =
      isDeclared || isWallBattleActive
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
