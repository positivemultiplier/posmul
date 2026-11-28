import fs from "node:fs";
import path from "node:path";

interface AssetSpec {
  readonly outRelPath: string;
  readonly prompt: string;
  readonly aspectRatio?: "1:1" | "16:9";
}

const STYLE_PORTRAIT =
  "Refined East Asian Sumi-e ink wash and gilded bronze/gold Three Kingdoms strategy SLG game portrait illustration, dark charcoal parchment atmospheric backdrop, dramatic heroic lighting, sharp painterly brushwork, full-bleed square composition, NO text, NO letters, NO watermarks, NO border frame.";

const STYLE_TILE =
  "Top-down 2D strategy map terrain tile texture in East Asian Sumi-e ink wash and muted traditional mineral pigments, seamless edge-to-edge fill for hexagonal map clipping, clean readable tactical strategy game art like Romance of the Three Kingdoms, NO text, NO grid lines, NO borders, NO UI.";

const STYLE_SCENE =
  "Grand atmospheric Three Kingdoms East Asian strategy game illustration in Sumi-e ink wash with warm bronze and gold lantern highlights, cinematic painterly concept art, rich architectural detail, NO text, NO UI, NO watermarks.";

const ASSET_SPECS: AssetSpec[] = [
  // 1. 나머지 삼국지 장수 12명 초상화 (총 24명 완성)
  {
    outRelPath: "generals/XIAHOU_DUN.jpg",
    prompt: `Xiahou Dun, fierce veteran Wei general wearing black eyepatch and dark iron-gold armor, stern unwavering gaze, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/XU_CHU.jpg",
    prompt: `Xu Chu, towering muscular bodyguard warrior in heavy bronze tiger-pelt armor, powerful fearless stance, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/GUO_JIA.jpg",
    prompt: `Guo Jia, brilliant young pale Wei strategist in dark navy silk scholar robes, sharp perceptive eyes, faint ink mist, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/HUANG_ZHONG.jpg",
    prompt: `Huang Zhong, dignified elder veteran archer general with white beard, jade and gold armor, composite bow over shoulder, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/SUN_QUAN.jpg",
    prompt: `Sun Quan, noble young ruler of Eastern Wu with royal crimson and gold imperial robe over ornate armor, commanding gaze, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/GAN_NING.jpg",
    prompt: `Gan Ning, daring pirate-turned-general of Wu with feathered crimson headband, bronze bells on sash, bold confident smirk, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/TAISHI_CI.jpg",
    prompt: `Taishi Ci, heroic stalwart archer-general in silver and crimson scale armor, resolute disciplined eyes, twin arrows behind shoulder, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/LU_XUN.jpg",
    prompt: `Lu Xun, graceful youthful grand strategist of Wu in white and crimson embroidered robes, calm sharp eyes, faint embers, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/DIAO_CHAN.jpg",
    prompt: `Diao Chan, ethereal noble beauty in flowing crimson and gold silk hanfu, moonlit ink mist, poised enigmatic expression, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/YUAN_SHAO.jpg",
    prompt: `Yuan Shao, aristocratic supreme lord in ornate gilded ceremonial armor and golden crown, proud commanding posture, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/GONGSUN_ZAN.jpg",
    prompt: `Gongsun Zan, proud northern white-cavalry commander in gleaming white-silver lamellar armor and fur cloak, fierce gaze, ${STYLE_PORTRAIT}`,
  },
  {
    outRelPath: "generals/CHEN_GONG.jpg",
    prompt: `Chen Gong, sharp-minded loyal military advisor in charcoal and bronze scholar-strategist robes holding bamboo scrolls, ${STYLE_PORTRAIT}`,
  },

  // 2. 주성 내성 & 명장 주점 대형 배경 일러스트 (16:9)
  {
    outRelPath: "scenes/castle-interior.jpg",
    aspectRatio: "16:9",
    prompt: `Bird's-eye panoramic view inside a grand ancient Chinese Three Kingdoms fortress city at golden dusk: imperial wooden palace hall with curved tiled roof in center, military barracks courtyard with banners, terraced golden farms, iron forge smithy, stone watchtowers and city wall, ${STYLE_SCENE}`,
  },
  {
    outRelPath: "scenes/tavern-bg.jpg",
    aspectRatio: "16:9",
    prompt: `Atmospheric ancient Chinese Three Kingdoms warlord recruitment hall and grand wooden tavern interior at night, warm glowing crimson lanterns, golden calligraphy banners (abstract brush strokes without readable text), ceremonial wine jars and bronze braziers, ${STYLE_SCENE}`,
  },

  // 3. 5대 기부 성채 일러스트 (16:9)
  {
    outRelPath: "cities/LUOYANG.jpg",
    aspectRatio: "16:9",
    prompt: `Luoyang imperial capital fortress of ancient China, massive layered palace gates with golden glazed tile roofs, crimson banners fluttering in mist, majestic central plains citadel, ${STYLE_SCENE}`,
  },
  {
    outRelPath: "cities/XUCHANG.jpg",
    aspectRatio: "16:9",
    prompt: `Xuchang fortified strategic stronghold on the golden plains of Henan, towering dark brick battlements, navy-gold war banners and watchtowers at sunset, ${STYLE_SCENE}`,
  },
  {
    outRelPath: "cities/CHANGAN.jpg",
    aspectRatio: "16:9",
    prompt: `Changan ancient western fortress city surrounded by rugged loess mountains, grand arched stone gatehouse and bronze beacon towers glowing at twilight, ${STYLE_SCENE}`,
  },
  {
    outRelPath: "cities/YE.jpg",
    aspectRatio: "16:9",
    prompt: `Ye northern fortress city with famous Bronze Bird Terrace multi-story wooden pavilion rising above formidable stone ramparts under cool autumn clouds, ${STYLE_SCENE}`,
  },
  {
    outRelPath: "cities/JIANYE.jpg",
    aspectRatio: "16:9",
    prompt: `Jianye southern river fortress overlooking the misty Yangtze river, crimson-trimmed wooden naval docks, dragon warships and lakeside citadel walls, ${STYLE_SCENE}`,
  },

  // 4. 월드맵 육각 타일 텍스처 9종 (1:1 풀블리드)
  {
    outRelPath: "tiles/PLAIN.jpg",
    prompt: `Ancient Chinese grassy central plains meadow with subtle dirt path and soft olive-ochre brushwork, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/FARM.jpg",
    prompt: `Lush terraced golden wheat and rice paddies with tiny traditional wooden farmhouse and water canal, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/FOREST.jpg",
    prompt: `Dense ancient East Asian pine and bamboo forest canopy in deep jade and ink green tones, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/IRON.jpg",
    prompt: `Dark slate rocky hillside with gleaming iron ore veins and a small wooden timber mine entrance, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/QUARRY.jpg",
    prompt: `Stepped pale limestone and granite stone quarry with carved stone blocks and wooden scaffolding, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/MOUNTAIN.jpg",
    prompt: `Dramatic jagged East Asian Sumi-e ink mountain peaks with swirling mist clouds, impassable alpine ridge, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/RIVER.jpg",
    prompt: `Deep teal-indigo flowing river water with subtle traditional painted wave ripples, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/PASS.jpg",
    prompt: `Strategic ancient Chinese fortress mountain pass gatehouse spanning a narrow road between cliffs with bronze banners, ${STYLE_TILE}`,
  },
  {
    outRelPath: "tiles/CITY.jpg",
    prompt: `Fortified ancient Chinese walled city from above with square stone battlements and crimson-gold tiled palace courtyard, ${STYLE_TILE}`,
  },
];

function loadApiKey(): string {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(/^GOOGLE_GEMINI_API_KEY=(.+)$/m);
    if (match?.[1]) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  const key = process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GOOGLE_GEMINI_API_KEY가 .env.local에 없습니다.");
  return key;
}

async function generateOne(apiKey: string, spec: AssetSpec): Promise<boolean> {
  const outPath = path.resolve(process.cwd(), "public/assets", spec.outRelPath);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2000) {
    console.log(`[SKIP] ${spec.outRelPath}`);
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
            imageConfig: {
              aspectRatio: spec.aspectRatio ?? "1:1",
            },
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
          };
        }>;
      };

      const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        throw new Error("응답에 이미지 데이터가 없습니다.");
      }

      const buf = Buffer.from(inline.data, "base64");
      fs.writeFileSync(outPath, buf);
      console.log(`[OK] ${spec.outRelPath} (${Math.round(buf.length / 1024)} KB)`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[RETRY ${attempt}/2] ${spec.outRelPath}: ${msg}`);
      await new Promise((r) => setTimeout(r, 1800 * attempt));
    }
  }
  return false;
}

async function main() {
  const apiKey = loadApiKey();
  console.log(`총 ${ASSET_SPECS.length}종 게임 에셋 배치 생성을 시작합니다...`);

  let okCount = 0;
  const concurrency = 4;

  for (let i = 0; i < ASSET_SPECS.length; i += concurrency) {
    const batch = ASSET_SPECS.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((spec) => generateOne(apiKey, spec)));
    okCount += results.filter(Boolean).length;
  }

  console.log(`완료: ${okCount}/${ASSET_SPECS.length}종 생성 성공`);
  if (okCount < ASSET_SPECS.length) {
    process.exitCode = 1;
  }
}

void main();
