import { supabaseAdmin } from "@/lib/supabase/admin";

export const PREDICTION_BACKDROP_BUCKET = "prediction-backdrops";

export const DEFAULT_BACKDROP_IMAGE_MODELS = [
  "gemini-3.1-flash-lite-image",
  "gemini-nano-banana-2.1",
] as const;

export const DEFAULT_OPENROUTER_IMAGE_MODEL = "google/gemini-3.1-flash-lite-image";

export type ImageTakedownReasonType =
  | "PORTRAIT_RIGHTS"
  | "COPYRIGHT"
  | "TRADEMARK"
  | "INAPPROPRIATE"
  | "OTHER";

export interface EditorialBackdropPromptInput {
  title: string;
  description?: string | null;
  category?: string | null;
  subcategory?: string | null;
}

export interface GeneratedBackdropImage {
  dataBase64: string;
  mimeType: string;
  model: string;
}

export interface GenerateBackdropResult {
  gameId: string;
  generated: boolean;
  skippedReason?: string;
  backdropUrl?: string;
  storagePath?: string;
  model?: string;
  error?: string;
}

export interface TakedownBackdropInput {
  gameId: string;
  reasonType: ImageTakedownReasonType;
  reasonDetail: string;
  reporterContact: string;
  reporterUserId?: string | null;
}

export interface TakedownBackdropResult {
  success: boolean;
  requestId?: string;
  replacedPreviousUrl?: string | null;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMetadataRecord(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) return { ...raw };
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) return { ...parsed };
    } catch (err) {
      void err;
    }
  }
  return {};
}

function resolveCategoryVisualMood(category?: string | null, subcategory?: string | null): string {
  const cat = (category ?? "").toUpperCase();
  const sub = (subcategory ?? "").toLowerCase();

  if (cat.includes("SPORT") || sub.includes("soccer") || sub.includes("baseball")) {
    return "cinematic night sports broadcast photography, dramatic stadium floodlights, crisp turf atmosphere, telephoto depth of field";
  }
  if (cat.includes("ENTER") || cat.includes("CULTURE") || sub.includes("movie")) {
    return "moody cinema theater and broadcast stage photography, subtle warm golden spotlight bokeh, dark indigo velvet atmosphere";
  }
  if (sub.includes("weather") || sub.includes("local")) {
    return "cinematic Korean urban neighborhood photography at twilight or golden hour, soft atmospheric depth, refined editorial documentary tone";
  }
  if (cat.includes("POLITIC") || cat.includes("USER_PROPOSED")) {
    return "dignified editorial news broadcast photography, architectural daylight and deep navy dusk shadows, refined photojournalism mood";
  }
  if (cat.includes("CONSUME") || cat.includes("INVEST")) {
    return "modern metropolitan lifestyle and retail editorial photography, soft warm ambient bokeh lights, deep twilight shadows";
  }
  return "Bloomberg-style financial newsroom and Seoul Yeouido skyline editorial photography, subtle teal and warm amber night bokeh, deep midnight navy shadows";
}

/**
 * 이슈 제목·설명을 바탕으로 3D/만화가 아닌 '현실적이고 연하게 깔기 좋은 시네마틱 보도/에디토리얼 사진' 프롬프트를 생성합니다.
 */
export function buildEditorialBackdropPrompt(input: EditorialBackdropPromptInput): string {
  const cleanTitle = input.title.replace(/^\[[^\]]+\]\s*/, "").trim();
  const summarySnippet = (input.description ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const mood = resolveCategoryVisualMood(input.category, input.subcategory);

  return [
    `Realistic cinematic editorial photography representing this news topic: "${cleanTitle}".`,
    summarySnippet ? `Context: ${summarySnippet}.` : "",
    `Visual style: ${mood}.`,
    "Composition: 16:9 widescreen realistic photography, soft out-of-focus bokeh background, low-key moody dark midnight navy (#090b12) shadows especially on the left and bottom edges so white UI overlay text remains effortlessly readable.",
    "Strictly photorealistic live-action camera look (35mm lens, shallow depth of field). NO 3D plastic CGI, NO cartoon, NO illustration, NO neon cyberpunk.",
    "CRITICAL: ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS, NO CAPTIONS, NO WATERMARKS, NO GRAPH OVERLAYS.",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Gemini Interactions REST API 응답(steps 또는 outputs)에서 생성된 이미지 base64를 추출합니다.
 */
export function extractImageFromInteractionResponse(
  payload: unknown
): { dataBase64: string; mimeType: string } | null {
  if (!isRecord(payload)) return null;

  const inspectBlocks = (blocks: unknown): { dataBase64: string; mimeType: string } | null => {
    if (!Array.isArray(blocks)) return null;
    for (let i = blocks.length - 1; i >= 0; i -= 1) {
      const item = blocks[i];
      if (!isRecord(item)) continue;
      if (
        item.type === "image" &&
        typeof item.data === "string" &&
        item.data.length > 32
      ) {
        const mimeType =
          typeof item.mime_type === "string" && item.mime_type.startsWith("image/")
            ? item.mime_type
            : "image/png";
        return { dataBase64: item.data, mimeType };
      }
      if (Array.isArray(item.content)) {
        const nested = inspectBlocks(item.content);
        if (nested) return nested;
      }
    }
    return null;
  };

  const fromSteps = inspectBlocks(payload.steps);
  if (fromSteps) return fromSteps;

  const fromOutputs = inspectBlocks(payload.outputs);
  if (fromOutputs) return fromOutputs;

  if (isRecord(payload.output_image) && typeof payload.output_image.data === "string") {
    return {
      dataBase64: payload.output_image.data,
      mimeType:
        typeof payload.output_image.mime_type === "string"
          ? payload.output_image.mime_type
          : "image/png",
    };
  }

  return null;
}

function mimeToExt(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  return "png";
}

export class PredictionBackdropService {
  private readonly apiKey: string;
  private readonly openRouterKey: string;

  constructor(apiKey?: string, openRouterKey?: string) {
    this.apiKey = (
      apiKey ??
      process.env.GOOGLE_GEMINI_API_KEY ??
      process.env.GEMINI_API_KEY ??
      ""
    ).trim();
    this.openRouterKey = (
      openRouterKey ??
      process.env.OPENROUTER_API_KEY ??
      ""
    ).trim();
  }

  public isConfigured(): boolean {
    return this.apiKey.length > 0 || this.openRouterKey.length > 0;
  }

  /**
   * Gemini Interactions REST API(1순위) -> OpenRouter Image API(2순위)로
   * 16:9 1K 현실적 에디토리얼 이미지를 1장 생성합니다.
   */
  public async generateImageBuffer(
    prompt: string,
    timeoutMs = 28000
  ): Promise<GeneratedBackdropImage> {
    if (!this.isConfigured()) {
      throw new Error("No image generation API key is configured");
    }

    let lastError = "No image model succeeded";

    // 1순위: Google Gemini Interactions API
    if (this.apiKey) {
      for (const model of DEFAULT_BACKDROP_IMAGE_MODELS) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
          const res = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            {
              method: "POST",
              headers: {
                "x-goog-api-key": this.apiKey,
                "Content-Type": "application/json",
                "Api-Revision": "2026-05-20",
              },
              body: JSON.stringify({
                model,
                input: prompt,
                response_format: {
                  type: "image",
                  aspect_ratio: "16:9",
                  image_size: "1K",
                },
              }),
              signal: controller.signal,
            }
          );

          if (!res.ok) {
            const errBody = await res.text().catch(() => "");
            lastError = `${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`;
            continue;
          }

          const payload: unknown = await res.json();
          const extracted = extractImageFromInteractionResponse(payload);
          if (extracted) {
            return {
              dataBase64: extracted.dataBase64,
              mimeType: extracted.mimeType,
              model,
            };
          }
          lastError = `${model}: no image block returned`;
        } catch (err) {
          lastError =
            err instanceof Error ? `${model}: ${err.message}` : `${model}: unknown error`;
        } finally {
          clearTimeout(timer);
        }
      }
    }

    // 2순위: OpenRouter Image Generation 폴백
    if (this.openRouterKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.openRouterKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: DEFAULT_OPENROUTER_IMAGE_MODEL,
            modalities: ["image", "text"],
            image_config: { aspect_ratio: "16:9" },
            messages: [{ role: "user", content: prompt }],
          }),
          signal: controller.signal,
        });

        if (res.ok) {
          const payload = (await res.json()) as {
            choices?: Array<{
              message?: {
                images?: Array<{ image_url?: { url?: string } }>;
              };
            }>;
          };
          const dataUrl = payload.choices?.[0]?.message?.images?.[0]?.image_url?.url;
          const match = dataUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (match) {
            return {
              mimeType: match[1],
              dataBase64: match[2],
              model: `openrouter:${DEFAULT_OPENROUTER_IMAGE_MODEL}`,
            };
          }
        } else {
          const errBody = await res.text().catch(() => "");
          lastError = `openrouter HTTP ${res.status}: ${errBody.slice(0, 140)}`;
        }
      } catch (err) {
        lastError =
          err instanceof Error ? `openrouter: ${err.message}` : "openrouter: unknown error";
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error(lastError);
  }

  /**
   * 특정 예측 게임의 이슈 맞춤 현실 이미지를 생성해 Supabase Storage에 저장하고 metadata에 연결합니다.
   */
  public async generateAndAttachBackdropForGame(
    gameId: string,
    options?: { force?: boolean; customPromptHint?: string; timeoutMs?: number }
  ): Promise<GenerateBackdropResult> {
    if (!this.isConfigured()) {
      return { gameId, generated: false, skippedReason: "GEMINI_API_KEY_MISSING" };
    }

    const { data: game, error: fetchError } = await supabaseAdmin
      .schema("prediction")
      .from("prediction_games")
      .select("game_id, title, description, category, subcategory, metadata")
      .eq("game_id", gameId)
      .maybeSingle();

    if (fetchError || !game) {
      return {
        gameId,
        generated: false,
        error: fetchError?.message ?? "GAME_NOT_FOUND",
      };
    }

    const meta = parseMetadataRecord(game.metadata);
    const force = options?.force === true;

    // 권리신고로 내려간 이미지는 관리자 강제 재생성 외 자동 재생성 원천 차단
    if (meta.image_takedown_status === "REPLACED_BY_FALLBACK" && !force) {
      return { gameId, generated: false, skippedReason: "TAKEDOWN_LOCKED" };
    }

    if (typeof meta.backdrop_image_url === "string" && meta.backdrop_image_url && !force) {
      return {
        gameId,
        generated: false,
        skippedReason: "ALREADY_EXISTS",
        backdropUrl: meta.backdrop_image_url,
      };
    }

    const basePrompt = buildEditorialBackdropPrompt({
      title: String(game.title ?? ""),
      description: typeof game.description === "string" ? game.description : null,
      category: typeof game.category === "string" ? game.category : null,
      subcategory: typeof game.subcategory === "string" ? game.subcategory : null,
    });
    const finalPrompt = options?.customPromptHint
      ? `${basePrompt} Additional creative direction: ${options.customPromptHint.trim()}`
      : basePrompt;

    try {
      const generated = await this.generateImageBuffer(
        finalPrompt,
        options?.timeoutMs ?? 28000
      );
      const imageBuffer = Buffer.from(generated.dataBase64, "base64");
      const ext = mimeToExt(generated.mimeType);
      const versionTs = Date.now();
      const storagePath = `games/${gameId}-${versionTs}.${ext}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from(PREDICTION_BACKDROP_BUCKET)
        .upload(storagePath, imageBuffer, {
          contentType: generated.mimeType,
          cacheControl: "31536000",
          upsert: true,
        });

      if (uploadError) {
        return { gameId, generated: false, error: `STORAGE_UPLOAD: ${uploadError.message}` };
      }

      // 기존 파일이 있었다면 스토리지 정리
      const oldStoragePath =
        typeof meta.backdrop_storage_path === "string" ? meta.backdrop_storage_path : null;
      if (oldStoragePath && oldStoragePath !== storagePath) {
        await supabaseAdmin.storage
          .from(PREDICTION_BACKDROP_BUCKET)
          .remove([oldStoragePath])
          .catch(() => undefined);
      }

      const { data: publicUrlData } = supabaseAdmin.storage
        .from(PREDICTION_BACKDROP_BUCKET)
        .getPublicUrl(storagePath);

      const backdropUrl = publicUrlData.publicUrl;
      const updatedMeta: Record<string, unknown> = {
        ...meta,
        backdrop_image_url: backdropUrl,
        backdrop_storage_path: storagePath,
        backdrop_model: generated.model,
        backdrop_generated_at: new Date().toISOString(),
        image_takedown_status: "ACTIVE",
      };

      const { error: updateError } = await supabaseAdmin
        .schema("prediction")
        .from("prediction_games")
        .update({ metadata: updatedMeta })
        .eq("game_id", gameId);

      if (updateError) {
        return { gameId, generated: false, error: `DB_UPDATE: ${updateError.message}` };
      }

      return {
        gameId,
        generated: true,
        backdropUrl,
        storagePath,
        model: generated.model,
      };
    } catch (err) {
      return {
        gameId,
        generated: false,
        error: err instanceof Error ? err.message : "IMAGE_GENERATION_FAILED",
      };
    }
  }

  /**
   * 권리신고(초상권·저작권 등) 접수 시 즉시 커스텀 이미지를 내리고 안전한 카테고리 기본 실사로 교체합니다.
   */
  public async takedownAndFallbackGameBackdrop(
    input: TakedownBackdropInput
  ): Promise<TakedownBackdropResult> {
    const { data: game, error: fetchError } = await supabaseAdmin
      .schema("prediction")
      .from("prediction_games")
      .select("game_id, metadata")
      .eq("game_id", input.gameId)
      .maybeSingle();

    if (fetchError || !game) {
      return { success: false, error: "해당 예측 게임을 찾을 수 없습니다." };
    }

    const meta = parseMetadataRecord(game.metadata);
    const previousUrl =
      typeof meta.backdrop_image_url === "string" ? meta.backdrop_image_url : null;
    const previousStoragePath =
      typeof meta.backdrop_storage_path === "string" ? meta.backdrop_storage_path : null;
    const nowIso = new Date().toISOString();

    // 1. 권리신고 · 자동교체 이력 영구 기록
    const { data: reqRow, error: insertError } = await supabaseAdmin
      .schema("prediction")
      .from("image_takedown_requests")
      .insert({
        game_id: input.gameId,
        reporter_user_id: input.reporterUserId ?? null,
        reporter_contact: input.reporterContact.trim(),
        reason_type: input.reasonType,
        reason_detail: input.reasonDetail.trim(),
        previous_image_url: previousUrl,
        previous_storage_path: previousStoragePath,
        status: "AUTO_REPLACED",
        resolved_at: nowIso,
      })
      .select("id")
      .single();

    if (insertError) {
      return { success: false, error: `신고 기록 저장 실패: ${insertError.message}` };
    }

    // 2. Storage에서 원본 커스텀 이미지 즉시 삭제
    if (previousStoragePath) {
      await supabaseAdmin.storage
        .from(PREDICTION_BACKDROP_BUCKET)
        .remove([previousStoragePath])
        .catch(() => undefined);
    }

    // 3. 게임 metadata에서 커스텀 이미지 해제 및 자동 재생성 잠금 (기본 실사로 0.1초 폴백)
    const updatedMeta: Record<string, unknown> = {
      ...meta,
      backdrop_image_url: null,
      backdrop_storage_path: null,
      image_takedown_status: "REPLACED_BY_FALLBACK",
      image_takedown_reason: input.reasonType,
      image_replaced_at: nowIso,
    };

    const { error: updateError } = await supabaseAdmin
      .schema("prediction")
      .from("prediction_games")
      .update({ metadata: updatedMeta })
      .eq("game_id", input.gameId);

    if (updateError) {
      return { success: false, error: `게임 메타데이터 교체 실패: ${updateError.message}` };
    }

    return {
      success: true,
      requestId: reqRow?.id ? String(reqRow.id) : undefined,
      replacedPreviousUrl: previousUrl,
    };
  }

  /**
   * 이미지가 없는 기존 ACTIVE 예측 게임들에 이슈별 맞춤 현실 이미지를 순차 생성·부착합니다.
   */
  public async backfillMissingActiveBackdrops(options?: {
    limit?: number;
    delayMs?: number;
  }): Promise<{ totalScanned: number; generated: number; failed: number; results: GenerateBackdropResult[] }> {
    const limit = Math.max(1, Math.min(30, options?.limit ?? 15));
    const delayMs = options?.delayMs ?? 1200;

    const { data: activeRows } = await supabaseAdmin
      .schema("prediction")
      .from("prediction_games")
      .select("game_id, metadata")
      .eq("status", "ACTIVE")
      .order("created_at", { ascending: false })
      .limit(limit * 2);

    const targets = (activeRows ?? [])
      .filter((row) => {
        const meta = parseMetadataRecord(row.metadata);
        const hasUrl =
          typeof meta.backdrop_image_url === "string" && meta.backdrop_image_url.length > 0;
        const locked = meta.image_takedown_status === "REPLACED_BY_FALLBACK";
        return !hasUrl && !locked;
      })
      .slice(0, limit);

    const results: GenerateBackdropResult[] = [];
    let generated = 0;
    let failed = 0;

    for (let i = 0; i < targets.length; i += 1) {
      if (i > 0 && delayMs > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
      const res = await this.generateAndAttachBackdropForGame(String(targets[i].game_id));
      results.push(res);
      if (res.generated) generated += 1;
      else if (res.error) failed += 1;
    }

    return {
      totalScanned: targets.length,
      generated,
      failed,
      results,
    };
  }
}

export const predictionBackdropService = new PredictionBackdropService();
