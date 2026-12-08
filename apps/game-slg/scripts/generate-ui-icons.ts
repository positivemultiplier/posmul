/**
 * PosMul Game-SLG AAA 다크 & 브론즈·골드 벡터(SVG) UI 아이콘 18종 생성기
 * - 병종 6종 (기병·방패병·궁병·창병·공성병기·내 영웅 친위대)
 * - 자원 & 시스템 7종 (식량·목재·철·석재·금화·배수진·단독 징병대)
 * - 세력 문장 & 기부 성채 5종 (위·촉·오·군웅·기부 성채 황금 인장)
 * - 확장성 100% 벡터 SVG (레티나/모바일/Canvas 어디서나 무손실)
 */
import fs from "node:fs";
import path from "node:path";

const GOLD_DEFS = `<defs>
  <linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#F7E3A3"/>
    <stop offset="50%" stop-color="#D4A64A"/>
    <stop offset="100%" stop-color="#8C6223"/>
  </linearGradient>
  <linearGradient id="gSteel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#E2E8F0"/>
    <stop offset="55%" stop-color="#94A3B8"/>
    <stop offset="100%" stop-color="#475569"/>
  </linearGradient>
  <linearGradient id="gBg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#272420"/>
    <stop offset="100%" stop-color="#141210"/>
  </linearGradient>
</defs>`;

function wrapBadge(inner: string, accent = "#D4A64A"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
${GOLD_DEFS}
  <rect x="3" y="3" width="58" height="58" rx="12" fill="url(#gBg)" stroke="${accent}" stroke-width="2"/>
  <rect x="6.5" y="6.5" width="51" height="51" rx="9" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="1"/>
  ${inner}
</svg>
`;
}

const ICONS: Record<string, string> = {
  // === 1. 병종 6종 ===
  "units/unit-cavalry.svg": wrapBadge(
    `<path d="M18 46c2-9 7-15 12-19l-3-6 7-5c4 1 8 4 11 8l-3 5-5-2c-1 5 2 9 7 12l-3 7H18z" fill="url(#gGold)" stroke="#1C1917" stroke-width="1.5"/>
     <path d="M36 16l8-3-3 6" fill="#F7E3A3"/>
     <circle cx="38" cy="23" r="1.6" fill="#1C1917"/>
     <path d="M15 48h34" stroke="url(#gGold)" stroke-width="2.5" stroke-linecap="round"/>`,
    "#D97706"
  ),
  "units/unit-shield.svg": wrapBadge(
    `<path d="M32 12l17 6v14c0 11-7.5 18-17 22-9.5-4-17-11-17-22V18l17-6z" fill="url(#gSteel)" stroke="url(#gGold)" stroke-width="2.2"/>
     <path d="M32 17v31M20 26h24" stroke="url(#gGold)" stroke-width="2.2" stroke-linecap="round"/>
     <circle cx="32" cy="26" r="4" fill="url(#gGold)"/>`,
    "#3B82F6"
  ),
  "units/unit-archer.svg": wrapBadge(
    `<path d="M22 14c14 5 18 18 18 18s-4 13-18 18" fill="none" stroke="url(#gGold)" stroke-width="3.2" stroke-linecap="round"/>
     <line x1="22" y1="15" x2="22" y2="49" stroke="#CBD5E1" stroke-width="1.4"/>
     <line x1="15" y1="32" x2="48" y2="32" stroke="url(#gSteel)" stroke-width="2.4" stroke-linecap="round"/>
     <polygon points="50,32 42,27 44,32 42,37" fill="url(#gGold)"/>
     <path d="M14 29l4 3-4 3" fill="none" stroke="#F59E0B" stroke-width="1.8"/>`,
    "#10B981"
  ),
  "units/unit-spear.svg": wrapBadge(
    `<line x1="16" y1="48" x2="44" y2="20" stroke="#A16207" stroke-width="3.2" stroke-linecap="round"/>
     <polygon points="50,14 39,19 45,25" fill="url(#gSteel)" stroke="url(#gGold)" stroke-width="1.2"/>
     <path d="M37 22c-2 3-1 6 2 8-4 0-7-2-8-6z" fill="#DC2626"/>
     <circle cx="42" cy="22" r="2.2" fill="url(#gGold)"/>`,
    "#EAB308"
  ),
  "units/unit-siege.svg": wrapBadge(
    `<rect x="16" y="38" width="32" height="6" rx="2" fill="url(#gGold)"/>
     <circle cx="22" cy="46" r="5" fill="#1C1917" stroke="url(#gGold)" stroke-width="2.4"/>
     <circle cx="42" cy="46" r="5" fill="#1C1917" stroke="url(#gGold)" stroke-width="2.4"/>
     <line x1="24" y1="38" x2="44" y2="18" stroke="url(#gGold)" stroke-width="3.2" stroke-linecap="round"/>
     <path d="M39 14c4-2 8 1 9 5l-7 3-2-8z" fill="url(#gSteel)"/>
     <circle cx="45" cy="17" r="4" fill="#F97316"/>`,
    "#EF4444"
  ),
  "units/unit-royal-guard.svg": wrapBadge(
    `<path d="M16 42l4-18 12 8 12-8 4 18H16z" fill="url(#gGold)" stroke="#FEF08A" stroke-width="1.4"/>
     <circle cx="20" cy="21" r="2.5" fill="#FEF08A"/>
     <circle cx="32" cy="16" r="3" fill="#FEF08A"/>
     <circle cx="44" cy="21" r="2.5" fill="#FEF08A"/>
     <path d="M22 47h20" stroke="url(#gGold)" stroke-width="3" stroke-linecap="round"/>
     <path d="M32 28l4 8h-8l4-8z" fill="#7C3AED"/>`,
    "#A855F7"
  ),

  // === 2. 자원 & 시스템 7종 ===
  "resources/res-food.svg": wrapBadge(
    `<path d="M32 50V18" stroke="url(#gGold)" stroke-width="2.4" stroke-linecap="round"/>
     <ellipse cx="26" cy="24" rx="5" ry="2.6" transform="rotate(-32 26 24)" fill="#FACC15"/>
     <ellipse cx="38" cy="24" rx="5" ry="2.6" transform="rotate(32 38 24)" fill="#FACC15"/>
     <ellipse cx="25" cy="32" rx="5.5" ry="2.8" transform="rotate(-32 25 32)" fill="#EAB308"/>
     <ellipse cx="39" cy="32" rx="5.5" ry="2.8" transform="rotate(32 39 32)" fill="#EAB308"/>
     <ellipse cx="26" cy="40" rx="5" ry="2.6" transform="rotate(-32 26 40)" fill="#CA8A04"/>
     <ellipse cx="38" cy="40" rx="5" ry="2.6" transform="rotate(32 38 40)" fill="#CA8A04"/>`,
    "#EAB308"
  ),
  "resources/res-wood.svg": wrapBadge(
    `<rect x="14" y="34" width="36" height="10" rx="5" fill="#92400E" stroke="#D97706" stroke-width="1.6"/>
     <circle cx="19" cy="39" r="4" fill="#FDE68A" stroke="#78350F" stroke-width="1.2"/>
     <rect x="18" y="22" width="32" height="10" rx="5" fill="#B45309" stroke="#F59E0B" stroke-width="1.6"/>
     <circle cx="23" cy="27" r="4" fill="#FEF3C7" stroke="#78350F" stroke-width="1.2"/>`,
    "#B45309"
  ),
  "resources/res-iron.svg": wrapBadge(
    `<polygon points="16,44 22,22 38,18 48,34 42,46" fill="url(#gSteel)" stroke="#E2E8F0" stroke-width="1.6"/>
     <polygon points="22,22 38,18 33,33 18,34" fill="#CBD5E1" fill-opacity="0.45"/>
     <path d="M26 30l8-3-3 9" stroke="#38BDF8" stroke-width="1.6" fill="none"/>`,
    "#64748B"
  ),
  "resources/res-stone.svg": wrapBadge(
    `<polygon points="14,44 19,27 33,24 39,44" fill="#9CA3AF" stroke="#E5E7EB" stroke-width="1.5"/>
     <polygon points="31,45 36,20 49,26 50,45" fill="#6B7280" stroke="#D1D5DB" stroke-width="1.5"/>
     <line x1="21" y1="33" x2="31" y2="33" stroke="#374151" stroke-width="1.4"/>`,
    "#9CA3AF"
  ),
  "resources/res-gold.svg": wrapBadge(
    `<circle cx="32" cy="32" r="18" fill="url(#gGold)" stroke="#FEF08A" stroke-width="2"/>
     <circle cx="32" cy="32" r="13.5" fill="none" stroke="#92400E" stroke-width="1.4"/>
     <rect x="27" y="27" width="10" height="10" rx="1" fill="#1C1917" stroke="#FEF08A" stroke-width="1.4"/>`,
    "#F59E0B"
  ),
  "system/icon-last-stand.svg": wrapBadge(
    `<path d="M32 12c6 6 12 10 12 20a12 12 0 1 1-24 0c0-5 2-9 5-13 0 4 2 6 4 6 0-5 1-9 3-13z" fill="#EF4444" stroke="#FDE047" stroke-width="1.6"/>
     <path d="M32 24l9 4v7c0 6-4 10-9 12-5-2-9-6-9-12v-7l9-4z" fill="url(#gGold)" fill-opacity="0.92"/>`,
    "#EF4444"
  ),
  "system/icon-conscript.svg": wrapBadge(
    `<circle cx="25" cy="24" r="5" fill="url(#gGold)"/>
     <path d="M16 44c0-6 4-10 9-10s9 4 9 10" fill="url(#gGold)"/>
     <circle cx="40" cy="26" r="4" fill="url(#gSteel)"/>
     <path d="M33 44c0-5 3-8 7-8s7 3 7 8" fill="url(#gSteel)"/>
     <path d="M44 15v8M40 19h8" stroke="#22C55E" stroke-width="2.6" stroke-linecap="round"/>`,
    "#22C55E"
  ),

  // === 3. 세력 문장 & 기부 성채 5종 ===
  "factions/faction-wei.svg": wrapBadge(
    `<polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#1E3A8A" stroke="url(#gGold)" stroke-width="2.2"/>
     <text x="32" y="39" text-anchor="middle" font-family="serif" font-weight="900" font-size="22" fill="#FDE68A">魏</text>`,
    "#3B82F6"
  ),
  "factions/faction-shu.svg": wrapBadge(
    `<polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#14532D" stroke="url(#gGold)" stroke-width="2.2"/>
     <text x="32" y="39" text-anchor="middle" font-family="serif" font-weight="900" font-size="22" fill="#FDE68A">蜀</text>`,
    "#22C55E"
  ),
  "factions/faction-wu.svg": wrapBadge(
    `<polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#7F1D1D" stroke="url(#gGold)" stroke-width="2.2"/>
     <text x="32" y="39" text-anchor="middle" font-family="serif" font-weight="900" font-size="22" fill="#FDE68A">吳</text>`,
    "#EF4444"
  ),
  "factions/faction-qun.svg": wrapBadge(
    `<polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#4C1D95" stroke="url(#gGold)" stroke-width="2.2"/>
     <text x="32" y="39" text-anchor="middle" font-family="serif" font-weight="900" font-size="22" fill="#FDE68A">群</text>`,
    "#A855F7"
  ),
  "system/badge-donation-city.svg": wrapBadge(
    `<path d="M16 46V28l6-4v-6h6v6h8v-6h6v6l6 4v18H16z" fill="url(#gGold)" stroke="#FEF08A" stroke-width="1.4"/>
     <path d="M32 38s-6-3.8-6-7.6c0-2 1.6-3.4 3.4-3.4 1.1 0 2.1.6 2.6 1.5.5-.9 1.5-1.5 2.6-1.5 1.8 0 3.4 1.4 3.4 3.4 0 3.8-6 7.6-6 7.6z" fill="#DC2626"/>`,
    "#F59E0B"
  ),
};

const uiRoot = path.resolve(process.cwd(), "public/assets/ui");
for (const [rel, svg] of Object.entries(ICONS)) {
  const out = path.join(uiRoot, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, svg, "utf8");
}
console.log(`[UI SVG OK] 총 ${Object.keys(ICONS).length}종 벡터 아이콘 생성 완료 -> ${uiRoot}`);
