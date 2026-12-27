import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import {
  predictionBackdropService,
  type ImageTakedownReasonType,
} from "@/bounded-contexts/prediction/application/services/prediction-backdrop.service";

const ImageTakedownRequestSchema = z.object({
  gameId: z.string().uuid(),
  reasonType: z.enum([
    "PORTRAIT_RIGHTS",
    "COPYRIGHT",
    "TRADEMARK",
    "INAPPROPRIATE",
    "OTHER",
  ]),
  reasonDetail: z.string().trim().min(5, "교체 사유를 5자 이상 입력해 주세요.").max(1000),
  reporterContact: z
    .string()
    .trim()
    .min(3, "회신 받을 이메일 또는 연락처를 입력해 주세요.")
    .max(200),
});

/**
 * 권리자·유저의 이미지 교체(초상권/저작권 등) 신고 접수 및 즉시 자동 임시조치 API
 * - 신고 접수 즉시 커스텀 이미지를 Storage에서 삭제하고 안전한 카테고리 기본 실사로 교체합니다.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const rawBody: unknown = await req.json();
    const parsed = ImageTakedownRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message ?? "입력 형식이 올바르지 않습니다.",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const result = await predictionBackdropService.takedownAndFallbackGameBackdrop({
      gameId: parsed.data.gameId,
      reasonType: parsed.data.reasonType as ImageTakedownReasonType,
      reasonDetail: parsed.data.reasonDetail,
      reporterContact: parsed.data.reporterContact,
      reporterUserId: user?.id ?? null,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error ?? "이미지 교체 처리에 실패했습니다." },
        { status: 400 }
      );
    }

    revalidateTag("prediction-detail");
    revalidateTag("prediction-feed");
    revalidatePath("/prediction", "layout");

    return NextResponse.json({
      success: true,
      requestId: result.requestId,
      message:
        "요청이 접수되어 해당 이미지가 즉시 안전한 기본 에디토리얼 이미지로 교체되었습니다.",
    });
  } catch (err) {
    void err;
    return NextResponse.json(
      { success: false, error: "이미지 교체 요청 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
