"use client";

/**
 * 아카이브 "인간 노력 증명서 (Proof of Human Effort)"
 * 고해상도 1080x1350 (4:5 SNS/링크드인/인스타 포스터 규격) PNG 이미지 생성 및 다운로드 엔진
 */

export interface ProofPosterPayload {
  displayName: string;
  stage: number;
  stageLabel: string;
  totalFocusMinutes: number;
  totalReviewRounds: number;
  totalFruits: number;
  goldenFruits: number;
  memoriesCount: number;
  pmpBalance: number;
  artImageUrl: string;
  dateLabel: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function downloadProofPosterPng(payload: ProofPosterPayload): Promise<void> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 컨텍스트를 생성할 수 없습니다.");

  // 1. 깊은 숲-에메랄드 베이스 배경
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#111A16");
  bgGrad.addColorStop(0.55, "#192620");
  bgGrad.addColorStop(1, "#0D1310");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. 상단 지브리 사과 거목 일러스트 카드 (라운드 클립)
  const artX = 64;
  const artY = 160;
  const artW = W - 128;
  const artH = 660;

  try {
    const img = await loadImage(payload.artImageUrl);
    ctx.save();
    drawRoundedRect(ctx, artX, artY, artW, artH, 36);
    ctx.clip();

    const scale = Math.max(artW / img.width, artH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, artX + (artW - drawW) / 2, artY + (artH - drawH) / 2, drawW, drawH);

    // 하단 시네마틱 그라데이션
    const shade = ctx.createLinearGradient(0, artY + artH * 0.45, 0, artY + artH);
    shade.addColorStop(0, "rgba(12, 18, 15, 0)");
    shade.addColorStop(1, "rgba(12, 18, 15, 0.82)");
    ctx.fillStyle = shade;
    ctx.fillRect(artX, artY, artW, artH);
    ctx.restore();
  } catch {
    ctx.fillStyle = "#22342A";
    drawRoundedRect(ctx, artX, artY, artW, artH, 36);
    ctx.fill();
  }

  // 골드 프레임 외곽선
  ctx.strokeStyle = "rgba(253, 224, 71, 0.45)";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, artX, artY, artW, artH, 36);
  ctx.stroke();

  // 3. 상단 엠블럼 & 발행 일자
  ctx.fillStyle = "#FDE68A";
  ctx.font = "700 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("PRO.POSMUL.COM  ·  PROOF OF HUMAN EFFORT", 68, 96);

  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = "500 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(payload.dateLabel, W - 68, 96);
  ctx.textAlign = "left";

  // 4. 일러스트 내부 하단 타이틀 + 슬로건
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 44px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${payload.displayName}의 사과나무 과수원`, artX + 36, artY + artH - 96);

  ctx.fillStyle = "#FEF3C7";
  ctx.font = "500 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    '"내일 AI로 지구가 멸망해도, 오늘 나는 나의 사과나무를 심는다."',
    artX + 36,
    artY + artH - 46
  );

  // 5. 4대 핵심 노력 지표 타일
  const stats = [
    { label: "누적 순공시간", value: `${payload.totalFocusMinutes}분`, color: "#FFFFFF" },
    { label: "누적 회독수", value: `${payload.totalReviewRounds}회독`, color: "#6EE7B7" },
    {
      label: "수확 열매 (황금)",
      value: `${payload.totalFruits}개 (${payload.goldenFruits})`,
      color: "#FDE047",
    },
    {
      label: "거목 진화 등급",
      value: `Lv.${payload.stage} ${payload.stageLabel}`,
      color: "#7DD3FC",
    },
  ];

  const cardY = 860;
  const gap = 22;
  const tileW = (W - 128 - gap) / 2;
  const tileH = 148;

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = 64 + col * (tileW + gap);
    const ty = cardY + row * (tileH + gap);

    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    drawRoundedRect(ctx, tx, ty, tileW, tileH, 24);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(st.label, tx + 28, ty + 52);

    ctx.fillStyle = st.color;
    ctx.font = "700 38px system-ui, -apple-system, sans-serif";
    ctx.fillText(st.value, tx + 28, ty + 110);
  });

  // 6. 하단 생태계 서명 바 (사유 기록 · 채굴 PMP)
  const footerY = 1218;
  ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
  drawRoundedRect(ctx, 64, footerY, W - 128, 76, 20);
  ctx.fill();
  ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
  ctx.stroke();

  ctx.fillStyle = "#FDE68A";
  ctx.font = "600 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `외장 뇌 사유 기록 ${payload.memoriesCount}건  ·  누적 채굴 ${payload.pmpBalance.toLocaleString()} PMP`,
    96,
    footerY + 47
  );

  // 7. PNG 다운로드 트리거
  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `pro-posmul-proof-${payload.dateLabel}.png`;
  link.click();
}
