#!/usr/bin/env node
/**
 * Gemini API (Nano Banana 3 `svg_layering`) 쿼터 세이프 · 무중단 체크포인트 샘플 생성기
 *
 * 설계 원칙:
 * 1. 기본 `--max-calls=1` 하드 캡으로 유료 API 쿼터를 극소량만 사용.
 * 2. `public/assets/layers/vg-checkpoint.json`에 진행 상태를 기록해 중간 정지·재실행 시 멱등적으로 스킵.
 * 3. API 키 부재 · 429 쿼터 소진 · 모델 미지원 오류 발생 시 크래시 없이 상태를 저장하고
 *    내장 AAA 다층 SVG(동적 드롭섀도우 + 금속 광택 + 시맨틱 <g> 그룹) 폴백으로 즉시 완주.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(APP_ROOT, "public", "assets", "layers", "vg");
const CHECKPOINT_PATH = path.join(APP_ROOT, "public", "assets", "layers", "vg-checkpoint.json");

const MAX_CALLS_ARG = process.argv.find((a) => a.startsWith("--max-calls="));
const MAX_CALLS = Math.max(0, Math.min(3, Number(MAX_CALLS_ARG?.split("=")[1] ?? "1")));
const FORCE_FALLBACK = process.argv.includes("--fallback-only");

function loadApiKey() {
  if (process.env.GOOGLE_GEMINI_API_KEY) return process.env.GOOGLE_GEMINI_API_KEY.trim();
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (process.env.GOOGLE_API_KEY) return process.env.GOOGLE_API_KEY.trim();
  const candidates = [
    path.join(APP_ROOT, ".env.local"),
    path.join(APP_ROOT, ".env"),
    path.resolve(APP_ROOT, "..", "..", ".env.local"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(
        /^\s*(?:GOOGLE_GEMINI_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)\s*=\s*(.+)\s*$/
      );
      if (m && m[1]) {
        return m[1].replace(/^["']|["']$/g, "").trim();
      }
    }
  }
  return null;
}

const SAMPLES = [
  {
    id: "imperial_seal_crest",
    file: "imperial_seal_crest.svg",
    label: "천하 황성 19타일 황금 옥새 문장",
    prompt:
      "Generate a sleek AAA Three Kingdoms imperial golden dragon seal crest emblem for a grand strategy game HUD badge. Clean layered SVG vector graphics with semantic groups: dark obsidian octagonal shield base, brushed antique gold dragon ring, crimson imperial seal center, and soft scene-aware contact drop shadow underneath. Transparent background, centered, crisp vector geometry, no gibberish text.",
    fallbackSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <filter id="vg-contact-shadow" x="-25%" y="-20%" width="150%" height="160%">
      <feDropShadow dx="0" dy="7" stdDeviation="5.5" flood-color="#04070D" flood-opacity="0.72"/>
      <feDropShadow dx="0" dy="2" stdDeviation="1.8" flood-color="#000000" flood-opacity="0.55"/>
    </filter>
    <linearGradient id="gold-bevel" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#F59E0B"/>
      <stop offset="72%" stop-color="#B45309"/>
      <stop offset="100%" stop-color="#FEF08A"/>
    </linearGradient>
    <radialGradient id="obsidian-core" cx="45%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#293548"/>
      <stop offset="65%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#050810"/>
    </radialGradient>
    <linearGradient id="crimson-jade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#DC2626"/>
      <stop offset="100%" stop-color="#7F1D1D"/>
    </linearGradient>
  </defs>
  <g id="layer-contact-shadow" opacity="0.55">
    <ellipse cx="64" cy="112" rx="38" ry="9" fill="#030712"/>
  </g>
  <g id="layer-shield-body" filter="url(#vg-contact-shadow)">
    <polygon points="64,10 104,26 116,64 104,102 64,116 24,102 12,64 24,26" fill="url(#obsidian-core)" stroke="url(#gold-bevel)" stroke-width="5" stroke-linejoin="round"/>
    <polygon points="64,19 97,32 107,64 97,96 64,108 31,96 21,64 31,32" fill="none" stroke="#FDE68A" stroke-opacity="0.45" stroke-width="1.5"/>
  </g>
  <g id="layer-imperial-emblem">
    <circle cx="64" cy="63" r="30" fill="url(#crimson-jade)" stroke="url(#gold-bevel)" stroke-width="3.5"/>
    <path d="M46 74 L50 48 L64 57 L78 48 L82 74 Z" fill="url(#gold-bevel)" stroke="#451A03" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="50" cy="44" r="3.5" fill="#FEF08A"/>
    <circle cx="64" cy="40" r="4.5" fill="#FFFBEB"/>
    <circle cx="78" cy="44" r="3.5" fill="#FEF08A"/>
    <rect x="44" y="76" width="40" height="6" rx="2.5" fill="url(#gold-bevel)"/>
  </g>
  <g id="layer-specular-highlight" opacity="0.32">
    <path d="M28 30 L64 14 L100 30 L64 46 Z" fill="#FFFFFF"/>
  </g>
</svg>`,
  },
  {
    id: "halberd_musou_crest",
    file: "halberd_musou_crest.svg",
    label: "무쌍 방천화극 고유전법 문장",
    prompt:
      "Generate a crisp Three Kingdoms strategy game skill icon in layered SVG vector graphics: crossed crimson-and-gold ancient sky-piercing halberd blade bursting with golden ember arcs inside an octagonal bronze medallion, with soft realistic drop shadow. Transparent background, centered, no text.",
    fallbackSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <filter id="vg-skill-shadow" x="-25%" y="-20%" width="150%" height="160%">
      <feDropShadow dx="0" dy="6" stdDeviation="4.5" flood-color="#09050B" flood-opacity="0.78"/>
    </filter>
    <linearGradient id="blade-steel" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="50%" stop-color="#94A3B8"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="ember-gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="55%" stop-color="#F97316"/>
      <stop offset="100%" stop-color="#991B1B"/>
    </linearGradient>
    <radialGradient id="crimson-bg" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#7F1D1D"/>
      <stop offset="70%" stop-color="#2A0A10"/>
      <stop offset="100%" stop-color="#0B060D"/>
    </radialGradient>
  </defs>
  <g id="layer-contact-shadow" opacity="0.5">
    <ellipse cx="64" cy="112" rx="34" ry="8" fill="#050308"/>
  </g>
  <g id="layer-medallion" filter="url(#vg-skill-shadow)">
    <circle cx="64" cy="62" r="48" fill="url(#crimson-bg)" stroke="url(#ember-gold)" stroke-width="5"/>
    <circle cx="64" cy="62" r="41" fill="none" stroke="#FDBA74" stroke-opacity="0.4" stroke-width="1.4" stroke-dasharray="6 4"/>
  </g>
  <g id="layer-halberd-blade" filter="url(#vg-skill-shadow)">
    <path d="M64 18 L70 36 L67 104 L61 104 L58 36 Z" fill="url(#blade-steel)" stroke="#0F172A" stroke-width="1.5"/>
    <path d="M67 36 C86 38 92 52 84 68 C80 57 74 52 67 52 Z" fill="url(#blade-steel)" stroke="#0F172A" stroke-width="1.5"/>
    <path d="M61 36 C42 38 36 52 44 68 C48 57 54 52 61 52 Z" fill="url(#blade-steel)" stroke="#0F172A" stroke-width="1.5"/>
    <circle cx="64" cy="46" r="5.5" fill="url(#ember-gold)"/>
  </g>
  <g id="layer-crimson-aura">
    <path d="M28 74 C40 94 88 94 100 74" fill="none" stroke="url(#ember-gold)" stroke-width="3.5" stroke-linecap="round" opacity="0.88"/>
    <path d="M36 86 C48 98 80 98 92 86" fill="none" stroke="#FEF08A" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>
  </g>
</svg>`,
  },
];

function loadCheckpoint() {
  if (!fs.existsSync(CHECKPOINT_PATH)) {
    return { updatedAt: null, quotaExhausted: false, items: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(CHECKPOINT_PATH, "utf8"));
  } catch {
    return { updatedAt: null, quotaExhausted: false, items: {} };
  }
}

function saveCheckpoint(cp) {
  fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });
  cp.updatedAt = new Date().toISOString();
  fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(cp, null, 2), "utf8");
}

function extractSvgFromResponse(json) {
  const candidates = json?.candidates ?? [];
  for (const c of candidates) {
    const parts = c?.content?.parts ?? [];
    for (const part of parts) {
      const mime = part?.inlineData?.mimeType ?? part?.inline_data?.mime_type ?? "";
      const data = part?.inlineData?.data ?? part?.inline_data?.data ?? "";
      if (mime.includes("svg") && data) {
        return Buffer.from(data, "base64").toString("utf8");
      }
      if (typeof part?.text === "string" && part.text.includes("<svg")) {
        const m = part.text.match(/<svg[\s\S]*?<\/svg>/i);
        if (m) return m[0];
      }
    }
  }
  return null;
}

async function tryNanoBanana3SvgLayering(apiKey, prompt) {
  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: {
            task: "svg_layering",
            imageSize: "1K",
          },
          thinkingConfig: {
            thinkingLevel: "MEDIUM",
          },
        },
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // ignore non-json
    }
    if (!res.ok) {
      const status = res.status;
      const errMsg = json?.error?.message ?? text.slice(0, 220);
      const isQuota =
        status === 429 || /quota|RESOURCE_EXHAUSTED|rate/i.test(errMsg);
      return { ok: false, status, isQuota, error: errMsg };
    }
    const svg = extractSvgFromResponse(json);
    if (!svg) {
      return { ok: false, status: 200, isQuota: false, error: "SVG payload not found in response" };
    }
    return { ok: true, svg };
  } catch (err) {
    return { ok: false, status: 0, isQuota: false, error: String(err) };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cp = loadCheckpoint();
  const apiKey = FORCE_FALLBACK ? null : loadApiKey();
  let callsUsed = 0;

  console.log(
    `[VG-Sample] 시작 (maxCalls=${MAX_CALLS}, hasApiKey=${Boolean(apiKey)}, prevQuotaExhausted=${Boolean(cp.quotaExhausted)})`
  );

  for (const sample of SAMPLES) {
    const outFile = path.join(OUT_DIR, sample.file);
    const prev = cp.items[sample.id];

    // 이미 API 생성 성공 파일이 있으면 스킵 (멱등 재개)
    if (prev?.source === "gemini-nano-banana-3" && fs.existsSync(outFile)) {
      console.log(`[VG-Sample] SKIP (이미 API 생성 완료): ${sample.id}`);
      continue;
    }

    let generatedByApi = false;
    let lastNote = "fallback";

    if (apiKey && !cp.quotaExhausted && callsUsed < MAX_CALLS) {
      callsUsed += 1;
      console.log(`[VG-Sample] API 시도 (${callsUsed}/${MAX_CALLS}): ${sample.id} -> gemini-nano-banana-3 svg_layering`);
      const result = await tryNanoBanana3SvgLayering(apiKey, sample.prompt);
      if (result.ok && result.svg) {
        fs.writeFileSync(outFile, result.svg, "utf8");
        cp.items[sample.id] = {
          file: `/assets/layers/vg/${sample.file}`,
          source: "gemini-nano-banana-3",
          status: "API_SUCCESS",
          updatedAt: new Date().toISOString(),
        };
        saveCheckpoint(cp);
        console.log(`[VG-Sample] API SUCCESS: ${outFile} (${result.svg.length} bytes)`);
        generatedByApi = true;
      } else {
        lastNote = `HTTP ${result.status}: ${result.error}`;
        console.log(`[VG-Sample] API 미적용 (${lastNote}) -> 안전 폴백 VG 적용`);
        if (result.isQuota) {
          cp.quotaExhausted = true;
        }
      }
    } else {
      lastNote = !apiKey
        ? "API key missing"
        : cp.quotaExhausted
          ? "Quota exhausted checkpoint"
          : `Max calls (${MAX_CALLS}) cap reached`;
    }

    if (!generatedByApi) {
      fs.writeFileSync(outFile, sample.fallbackSvg, "utf8");
      cp.items[sample.id] = {
        file: `/assets/layers/vg/${sample.file}`,
        source: "vg-fallback",
        status: "FALLBACK_READY",
        note: lastNote,
        updatedAt: new Date().toISOString(),
      };
      saveCheckpoint(cp);
      console.log(`[VG-Sample] FALLBACK READY: ${outFile}`);
    }
  }

  console.log(`[VG-Sample] 완료 (API 호출 ${callsUsed}회, 체크포인트: ${CHECKPOINT_PATH})`);
}

main().catch((err) => {
  console.error("[VG-Sample] Unexpected error:", err);
  process.exitCode = 1;
});
