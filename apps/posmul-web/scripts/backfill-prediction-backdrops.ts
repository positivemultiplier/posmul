/**
 * 기존 ACTIVE 예측 게임들에 이슈별 맞춤 현실 에디토리얼 배경 이미지를 일괄 생성·부착하는 운영 스크립트
 * 실행: pnpm -F @posmul/posmul-web exec tsx scripts/backfill-prediction-backdrops.ts
 */
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const { predictionBackdropService } = await import(
    "../src/bounded-contexts/prediction/application/services/prediction-backdrop.service"
  );

  if (!predictionBackdropService.isConfigured()) {
    console.error("[BACKFILL] GOOGLE_GEMINI_API_KEY가 설정되어 있지 않습니다.");
    process.exit(1);
  }

  console.log("[BACKFILL] 기존 ACTIVE 예측 게임 이슈별 현실 이미지 백필 시작...");
  const summary = await predictionBackdropService.backfillMissingActiveBackdrops({
    limit: 15,
    delayMs: 800,
  });

  console.log(
    `[BACKFILL DONE] scanned=${summary.totalScanned} generated=${summary.generated} failed=${summary.failed}`
  );
  for (const r of summary.results) {
    console.log(
      ` - ${r.gameId}: generated=${r.generated} model=${r.model ?? "-"} skip=${r.skippedReason ?? "-"} err=${r.error ?? "-"}`
    );
  }
}

main().catch((err) => {
  console.error("[BACKFILL FATAL]", err);
  process.exit(1);
});
