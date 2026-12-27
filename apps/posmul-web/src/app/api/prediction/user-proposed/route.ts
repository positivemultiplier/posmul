import { NextResponse } from "next/server";
import { createClient as createSupabaseServerClient } from "../../../../lib/supabase/server";

import { createClient } from "@supabase/supabase-js";

import {
  userProposedPredictionGameRequestSchema,
  type UserProposedPredictionGameRequest,
} from "../../../../bounded-contexts/prediction/application/dto/user-proposed-prediction-game.dto";
import { resolveNormalizedRegion } from "../../../../bounded-contexts/prediction/domain/value-objects/region-hierarchy";
import { predictionBackdropService } from "../../../../bounded-contexts/prediction/application/services/prediction-backdrop.service";


const normalizeSlug = (value: string): string => {
  const trimmed = value.trim();
  const collapsed = trimmed.replace(/\s+/g, "-");
  const cleaned = collapsed.replace(/[^\p{L}\p{N}\-_.]/gu, "");
  const deduped = cleaned.replace(/-+/g, "-");
  const withoutEdge = deduped.replace(/^-+|-+$/g, "");
  return withoutEdge || "prediction";
};

const mapPredictionType = (
  value: UserProposedPredictionGameRequest["predictionType"]
): "BINARY" | "RANKING" => {
  switch (value) {
    case "binary":
      return "BINARY";
    case "multiple":
    case "numeric":
      return "RANKING";
  }
};

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const rawBody = (await request.json()) as unknown;
    const parsed = userProposedPredictionGameRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { message: "Invalid request body" } },
        { status: 400 }
      );
    }

    const body = parsed.data;

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: { message: "Unauthorized" } },
        { status: 401 }
      );
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (!serviceRoleKey || !supabaseUrl) {
      return NextResponse.json(
        {
          success: false,
          error: { message: "Missing server configuration" },
        },
        { status: 500 }
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const options = body.options;

    const baseSlug = normalizeSlug(body.title);
    const now = new Date();
    const normalizedRegion = resolveNormalizedRegion({
      regionLevel: body.regionLevel,
      regionCode: body.regionCode,
      regionName: body.regionName,
      title: body.title,
      summary: body.description,
    });

    // slug unique constraint 대응: 충돌 시 suffix 재시도
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const slugSuffix = attempt === 0 ? "" : `-${Math.random().toString(36).slice(2, 8)}`;
      const slug = `${baseSlug}-${Date.now().toString(36)}${slugSuffix}`;
      const newGameId = crypto.randomUUID();

      const { data, error } = await admin
        .schema("prediction")
        .from("prediction_games")
        .insert({
          game_id: newGameId,
          creator_id: user.id,
          title: body.title,
          description: body.description,
          category: "USER_PROPOSED",
          prediction_type: mapPredictionType(body.predictionType),
          // 다른 코드 경로(MCP Repository 등)와 동일하게 옵션 배열 형태로 저장
          game_options: options.map((label, idx) => ({
            id: `opt-${idx + 1}`,
            label,
          })),
          difficulty: 1.0,
          min_bet_amount: body.minimumStake,
          max_bet_amount: body.maximumStake,
          registration_start: now.toISOString(),
          registration_end: new Date(body.endTime).toISOString(),
          settlement_date: new Date(body.settlementTime).toISOString(),
          status: "ACTIVE",
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
          slug,
          subcategory: "user-proposals",
          league: "all",
          tags: ["community"],
          metadata: {
            source: "user",
            route: "user-suggestions",
            regionLevel: normalizedRegion.regionLevel,
            regionCode: normalizedRegion.regionCode,
            regionName: normalizedRegion.regionName,
          },
        })
        .select("slug, subcategory, league")
        .single();

      if (!error && data) {
        // 시민 제안 게임 생성 직후 이슈 맞춤 현실 배경 자동 생성 (실패해도 응답 비차단)
        await predictionBackdropService
          .generateAndAttachBackdropForGame(newGameId, { timeoutMs: 18000 })
          .catch(() => undefined);
        return NextResponse.json({ success: true, data }, { status: 201 });
      }

      // unique violation이면 재시도
      const pgCode = (error as unknown as { code?: string } | null)?.code;
      if (pgCode === "23505") {
        continue;
      }

      return NextResponse.json(
        { success: false, error: { message: error?.message ?? "Insert failed" } },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: false, error: { message: "Slug conflict" } },
      { status: 409 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json(
      { success: false, error: { message } },
      { status: 500 }
    );
  }
}
