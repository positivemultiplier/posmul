/**
 * 열매 아카이브(FruitMemory) & 거목 지식 베이스 내보내기 (Obsidian / Notion 호환)
 */

import type { BigTree, FruitMemory, SeedProject, StudyUnit } from "@/domain/garden/types";
import { CROP_META_MAP } from "@/domain/garden/types";

export function exportGardenArchiveToMarkdown(params: {
  exportedAtIso: string;
  projects: SeedProject[];
  units: StudyUnit[];
  trees: BigTree[];
  memories: FruitMemory[];
}): string {
  const { exportedAtIso, projects, units, trees, memories } = params;
  const dateLabel = exportedAtIso.slice(0, 10);

  const lines: string[] = [
    `# pro.posmul.com 성장 아카이브 (${dateLabel})`,
    "",
    `> *"내일 AI로 지구가 멸망해도, 오늘 나는 나의 사과나무를 심는다."*`,
    "",
    "## 1. 나의 거목 현황",
    "",
  ];

  for (const tree of trees) {
    const crop = CROP_META_MAP[tree.species];
    lines.push(
      `- **${tree.title}** (${crop.label} · Stage ${tree.stage}) — 누적 양분 \`${tree.totalNutrients}\` · 몰입 \`${tree.totalFocusMinutes}분\` · 열매 ${tree.fruitCount}개 (황금 ${tree.goldenFruitCount}개)`
    );
  }

  lines.push("", "## 2. 씨앗 프로젝트 & 회독 진도", "");
  for (const proj of projects) {
    const projUnits = units.filter((u) => u.projectId === proj.id);
    lines.push(`### ${proj.title} (${proj.category} · 목표 ${proj.targetRounds}회독)`);
    for (const u of projUnits) {
      const mark = u.masteryMark === "NONE" ? "-" : u.masteryMark;
      lines.push(
        `- [${u.completedRounds >= u.targetRounds ? "x" : " "}] ${u.title} — ${u.completedRounds}/${u.targetRounds}회독 (표시: \`${mark}\`)`
      );
    }
    lines.push("");
  }

  lines.push("## 3. 열매 아카이브 (외장 뇌 지식 카드)", "");
  if (memories.length === 0) {
    lines.push("_아직 수확된 회고 열매가 없습니다._");
  } else {
    for (const m of memories) {
      const tagStr = m.aiSummaryTags.map((t) => `#${t.replace(/\s+/g, "_")}`).join(" ");
      lines.push(
        `### ${m.grade === "GOLDEN" ? "[황금 열매] " : ""}${m.unitTitle} (${m.createdAt.slice(0, 10)})`,
        `- **정원사 질문**: ${m.aiPromptQuestion}`,
        `- **나의 사유**: ${m.userReflection}`,
        ...(tagStr ? [`- **태그**: ${tagStr}`] : []),
        ""
      );
    }
  }

  return lines.join("\n");
}

export function exportGardenArchiveToJson(params: {
  exportedAtIso: string;
  projects: SeedProject[];
  units: StudyUnit[];
  trees: BigTree[];
  memories: FruitMemory[];
}): string {
  return JSON.stringify(
    {
      schema: "pro.posmul.com/archive/v1",
      exportedAt: params.exportedAtIso,
      trees: params.trees,
      projects: params.projects,
      units: params.units,
      fruitMemories: params.memories,
    },
    null,
    2
  );
}
