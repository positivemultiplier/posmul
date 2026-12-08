/**
 * PosMul Game-SLG v2 공식 에셋 배치 생성기
 * - 아트 디렉션 v2: 중국식 수묵화 완전 폐기
 *   1) 무장(generals-v2/): 현대 AAA 세미-리얼리스틱 디지털 페인팅 (역동적 반신/전신 포즈 + 시네마틱 배경, 3:4)
 *   2) 맵 프롭(map-v2/): 사실적 3D 항공/쿼터뷰 전략 지형 + 토지 레벨별(T1/T2/T3) 크기 진화 (1:1)
 *
 * 사용법 (apps/game-slg 디렉터리에서):
 *   pnpm exec tsx scripts/generate-game-assets-v2.ts --only=map
 *   pnpm exec tsx scripts/generate-game-assets-v2.ts --only=generals
 *   pnpm exec tsx scripts/generate-game-assets-v2.ts --only=all
 */
import fs from "node:fs";
import path from "node:path";

interface AssetSpecV2 {
  readonly category: "map" | "generals";
  readonly outRelPath: string;
  readonly prompt: string;
  readonly aspectRatio: "1:1" | "3:4";
}

const STYLE_MAP_3D =
  "Realistic 3D rendered top-down isometric strategy game map prop (Total War / Three Kingdoms Tactics campaign map aesthetic, muted earthy olive-green terrain tone, crisp realistic stone, wood, foliage and soft directional sunlight shadows). ABSOLUTELY NO European fantasy castle, NO cartoon style, NO Chinese ink wash, NO text, NO labels, NO UI borders. Clean flat muted olive-green meadow ground (#5E6E42) around all outer edges for seamless alpha feathering.";

const STYLE_GENERAL_AAA =
  "Modern AAA semi-realistic digital painting (polished Korean/Asian AAA strategy game key art style, realistic lighting, crisp metallic steel armor and silk textures, dramatic atmospheric background, lower third subtly darkened for clean UI overlay). ABSOLUTELY NO traditional Chinese ink wash (sumi-e), NO brush-stroke calligraphy look, NO text, NO watermarks, NO borders.";

const SPECS_V2: ReadonlyArray<AssetSpecV2> = [
  // =========================================================
  // A. 사실적 3D 쿼터뷰 맵 프롭 (지형 · 성채 · 군사시설 · 레벨별 토지 T1/T2/T3)
  // =========================================================
  {
    category: "map",
    outRelPath: "map-v2/CITY.jpg",
    aspectRatio: "1:1",
    prompt: `Ancient East Asian grand fortified walled city (강릉 스타일) centered in isometric diamond alignment with layered gray stone outer walls, corner watchtowers, four gates, courtyard dirt roads, and tiered dark-wood-and-gold-tiled central palace citadel inside. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/MOUNTAIN.jpg",
    aspectRatio: "1:1",
    prompt: `Imposing jagged rocky mountain ridge massif viewed from 45-degree isometric aerial angle, dark gray-brown granite cliffs with sparse dark pine trees along the foothills (NO snowy cartoon peak). ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/PASS.jpg",
    aspectRatio: "1:1",
    prompt: `Strategic mountain pass stone fortress gatehouse spanning a narrow valley road between two dark rocky cliffs, heavy timber gate doors, battlements and watchtowers. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/PORT.jpg",
    aspectRatio: "1:1",
    prompt: `Strategic riverfront military wooden dockyard and pier (부두) on a deep dark teal river bank, moored wooden war barges, supply crates, wooden watchtower and stone steps leading up the riverbank. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/WATCHTOWER.jpg",
    aspectRatio: "1:1",
    prompt: `Fortified military arrow watchtower (보강 화살탑) built from heavy weathered timber logs and stone base, elevated archer platform with wooden shields and burning brazier. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/BARRICADE.jpg",
    aspectRatio: "1:1",
    prompt: `Heavy military spiked wooden cheval-de-frise barricade (보강 거마) defensive line with sharpened timber stakes, sandbags and wooden shield wall. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/FORT.jpg",
    aspectRatio: "1:1",
    prompt: `Forward military camp (군사 막사) with diamond-aligned log palisade perimeter, corner watch posts, 4 canvas war tents, weapon racks and supply wagon inside. ${STYLE_MAP_3D}`,
  },

  // --- 농지 (FARM) 3단계 스케일 진화 ---
  {
    category: "map",
    outRelPath: "map-v2/FARM_T1.jpg",
    aspectRatio: "1:1",
    prompt: `SMALL low-level (Lv.1-3) farmland occupying only the center 48% of the canvas: modest golden-brown wheat strips, one tiny thatched hut, dirt trail, wide empty olive-green margin. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/FARM_T2.jpg",
    aspectRatio: "1:1",
    prompt: `MEDIUM mid-level (Lv.4-6) farmland occupying 66% of the canvas: lush golden grain fields, two wooden barns, small irrigation ditch and ox-cart path. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/FARM_T3.jpg",
    aspectRatio: "1:1",
    prompt: `GRAND high-level (Lv.7-10) agricultural manor estate occupying 84% of the canvas: expansive terraced golden wheat fields, multiple tiled-roof granary storehouses, wooden waterwheel canal, haystacks and walled courtyard. ${STYLE_MAP_3D}`,
  },

  // --- 삼림 (FOREST) 3단계 스케일 진화 ---
  {
    category: "map",
    outRelPath: "map-v2/FOREST_T1.jpg",
    aspectRatio: "1:1",
    prompt: `SMALL low-level (Lv.1-3) woodland cluster occupying only the center 48% of the canvas: a modest grove of dark pine and oak trees with a tiny woodcutter log pile, wide olive-green margin. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/FOREST_T2.jpg",
    aspectRatio: "1:1",
    prompt: `MEDIUM mid-level (Lv.4-6) timber forest occupying 66% of the canvas: dense dark green forest canopy, wooden lumberjack cabin, stacked logs and timber wagon. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/FOREST_T3.jpg",
    aspectRatio: "1:1",
    prompt: `GRAND high-level (Lv.7-10) ancient logging complex occupying 84% of the canvas: towering lush ancient conifer forest, large wooden sawmill estate with water-powered saw, timber cranes and massive stacked lumber yards. ${STYLE_MAP_3D}`,
  },

  // --- 채석장 (QUARRY) 3단계 스케일 진화 ---
  {
    category: "map",
    outRelPath: "map-v2/QUARRY_T1.jpg",
    aspectRatio: "1:1",
    prompt: `SMALL low-level (Lv.1-3) stone outcrop occupying only the center 48% of the canvas: modest pale gray granite boulders with a few cut stone blocks and hand tools, wide olive-green margin. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/QUARRY_T2.jpg",
    aspectRatio: "1:1",
    prompt: `MEDIUM mid-level (Lv.4-6) stepped stone quarry occupying 66% of the canvas: terraced gray limestone cliffs, wooden scaffolding, pulley winch and cut stone piles. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/QUARRY_T3.jpg",
    aspectRatio: "1:1",
    prompt: `GRAND high-level (Lv.7-10) monumental stone quarry massif occupying 84% of the canvas: massive multi-tiered rock excavation pit, heavy timber cranes, masonry workshop buildings, stone walls and loaded stone wagons. ${STYLE_MAP_3D}`,
  },

  // --- 철광산 (IRON) 3단계 스케일 진화 (T3는 이미 완료되어 자동 SKIP됨) ---
  {
    category: "map",
    outRelPath: "map-v2/IRON_T1.jpg",
    aspectRatio: "1:1",
    prompt: `SMALL low-level (Lv.1-3) iron ore rock deposit occupying only the center 48% of the canvas: dark metallic rocks with a tiny timber mine pit and a few ore chunks, wide olive-green margin. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/IRON_T2.jpg",
    aspectRatio: "1:1",
    prompt: `MEDIUM mid-level (Lv.4-6) iron mine occupying 66% of the canvas: dark craggy rock hill with wooden mine tunnel, rails, ore cart and small charcoal forge. ${STYLE_MAP_3D}`,
  },
  {
    category: "map",
    outRelPath: "map-v2/IRON_T3.jpg",
    aspectRatio: "1:1",
    prompt: `GRAND high-level (Lv.7-10) iron mine fortress occupying 84% of the canvas: towering dark metallic mountain massif, multi-tiered mine shafts, timber cranes, rails with ore carts and glowing stone smelter furnace. ${STYLE_MAP_3D}`,
  },

  // =========================================================
  // B. AAA 현대 SLG 무장 키아트 Batch 2 (핵심 명장 6종)
  // =========================================================
  {
    category: "generals",
    outRelPath: "generals-v2/ZHUGE_LIANG.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms supreme strategist Zhuge Liang (제갈량), refined wise handsome scholar-commander in ivory-and-emerald silk robes with gold brocade trim, holding a white feather fan calmly as wind sweeps his cloak atop a misty mountain cliff pavilion at dawn. ${STYLE_GENERAL_AAA}`,
  },
  {
    category: "generals",
    outRelPath: "generals-v2/LU_BU.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms mighty warrior Lu Bu (여포), fierce intimidating war god in ornate obsidian-crimson-and-gold demon-motif armor with twin pheasant-feather crown plumes, riding his fiery Red Hare warhorse and sweeping the Sky Piercer halberd amid blazing battlefield embers. ${STYLE_GENERAL_AAA}`,
  },
  {
    category: "generals",
    outRelPath: "generals-v2/ZHANG_FEI.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms fierce warrior Zhang Fei (장비), powerful muscular bearded general in heavy bronze-and-dark-iron beast-shoulder armor roaring defiantly while thrusting the Serpent Spear on a stone bridge surrounded by dust and charging cavalry. ${STYLE_GENERAL_AAA}`,
  },
  {
    category: "generals",
    outRelPath: "generals-v2/ZHOU_YU.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms charismatic grand admiral Zhou Yu (주유), handsome aristocratic young commander in gleaming silver-and-crimson naval general armor with flowing scarlet cape, gesturing boldly from a wooden flagship deck with blazing Red Cliffs fire ships reflected on the Yangtze river behind him. ${STYLE_GENERAL_AAA}`,
  },
  {
    category: "generals",
    outRelPath: "generals-v2/SIMA_YI.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms calculating grand strategist Sima Yi (사마의), sharp cold-eyed mature master tactician in layered dark violet-navy-and-black imperial strategist robes with silver wolf-motif pauldrons, standing on a snowy twilight fortress balcony looking down over northern armies. ${STYLE_GENERAL_AAA}`,
  },
  {
    category: "generals",
    outRelPath: "generals-v2/DIAO_CHAN.jpg",
    aspectRatio: "3:4",
    prompt: `Three Kingdoms legendary beauty Diao Chan (초선), luminous graceful young noblewoman with ornate golden phoenix hairpins wearing flowing jade-crimson-and-gold layered silk attire, turning gently under moonlight on a palace terrace with drifting cherry petals and glowing warm lanterns. ${STYLE_GENERAL_AAA}`,
  },
];

function loadApiKey(): string {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(/^(?:GOOGLE_GEMINI_API_KEY|GEMINI_API_KEY)=(.+)$/m);
    if (match?.[1]) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  const key = process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GOOGLE_GEMINI_API_KEY가 .env.local에 없습니다.");
  return key;
}

async function generateOne(apiKey: string, spec: AssetSpecV2): Promise<boolean> {
  const outPath = path.resolve(process.cwd(), "public/assets", spec.outRelPath);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2000) {
    console.log(`[SKIP] ${spec.outRelPath} (이미 존재)`);
    return true;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const model = "gemini-nano-banana-2.1";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: spec.prompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio: spec.aspectRatio },
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string } }> };
        }>;
      };
      const data = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
      if (!data) throw new Error("응답에 이미지 데이터가 없습니다.");
      const buf = Buffer.from(data, "base64");
      fs.writeFileSync(outPath, buf);
      console.log(`[OK] ${spec.outRelPath} (${Math.round(buf.length / 1024)} KB)`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[RETRY ${attempt}/2] ${spec.outRelPath}: ${msg}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  return false;
}

async function main() {
  const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "all";
  const targets =
    onlyArg === "map"
      ? SPECS_V2.filter((s) => s.category === "map")
      : onlyArg === "generals"
        ? SPECS_V2.filter((s) => s.category === "generals")
        : SPECS_V2;

  const apiKey = loadApiKey();
  console.log(`[v2] 총 ${targets.length}종 에셋 배치 생성 시작 (mode=${onlyArg})...`);

  let ok = 0;
  const concurrency = 3;
  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((s) => generateOne(apiKey, s)));
    ok += results.filter(Boolean).length;
  }

  console.log(`완료: ${ok}/${targets.length}종 성공`);
  if (ok < targets.length) process.exitCode = 1;
}

void main();
