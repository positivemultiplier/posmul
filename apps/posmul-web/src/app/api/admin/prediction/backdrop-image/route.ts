import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { requireAdminApi } from "@/shared/lib/security/admin-auth";
import { predictionBackdropService } from "@/bounded-contexts/prediction/application/services/prediction-backdrop.service";

const AdminBackdropActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate"),
    gameId: z.string().uuid(),
    force: z.boolean().optional(),
    customPromptHint: z.string().max(400).optional(),
  }),
  z.object({
    action: z.literal("backfill"),
    limit: z.number().int().min(1).max(30).optional(),
  }),
  z.object({
    action: z.literal("takedown"),
    gameId: z.string().uuid(),
    reasonDetail: z.string().trim().min(2).max(500).default("관리자 수동 이미지 교체"),
  }),
]);

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const parsed = AdminBackdropActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message ?? "잘못된 요청" },
        { status: 400 }
      );
    }

    const body = parsed.data;

    if (body.action === "generate") {
      const result = await predictionBackdropService.generateAndAttachBackdropForGame(
        body.gameId,
        {
          force: body.force ?? true,
          customPromptHint: body.customPromptHint,
        }
      );
      revalidateTag("prediction-detail");
      revalidateTag("prediction-feed");
      revalidatePath("/prediction", "layout");
      return NextResponse.json({ success: result.generated, result });
    }

    if (body.action === "backfill") {
      const result = await predictionBackdropService.backfillMissingActiveBackdrops({
        limit: body.limit ?? 15,
      });
      revalidateTag("prediction-detail");
      revalidateTag("prediction-feed");
      revalidatePath("/prediction", "layout");
      return NextResponse.json({ success: true, result });
    }

    const takedown = await predictionBackdropService.takedownAndFallbackGameBackdrop({
      gameId: body.gameId,
      reasonType: "OTHER",
      reasonDetail: body.reasonDetail,
      reporterContact: auth.authType === "admin" ? auth.user.email ?? "admin" : "system-admin",
      reporterUserId: auth.authType === "admin" ? auth.user.id : null,
    });
    revalidateTag("prediction-detail");
    revalidateTag("prediction-feed");
    revalidatePath("/prediction", "layout");
    return NextResponse.json({ success: takedown.success, result: takedown });
  } catch (err) {
    void err;
    return NextResponse.json(
      { success: false, error: "관리자 배경 이미지 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
