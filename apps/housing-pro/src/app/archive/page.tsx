"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Check,
  Download,
  FileCode2,
  FileText,
  GitBranch,
  Home,
  ImageDown,
  Search,
  Share2,
  Sparkles,
  Trees,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { CozyAtmosphereLayer } from "@/components/garden/CozyAtmosphereLayer";
import { downloadProofPosterPng } from "@/lib/proof-card-canvas";
import { useProGarden } from "@/lib/pro-garden-store";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { CROP_META_MAP, type FruitMemory } from "@/domain/garden/types";
import { computeTreeStageProgress } from "@/domain/garden/garden-rules";
import {
  exportGardenArchiveToJson,
  exportGardenArchiveToMarkdown,
} from "@/domain/archive/exporter";
import { getHealingRoomUrl, getPredictionMarketUrl } from "@/lib/posmul-urls";

function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ArchiveAndStatsPage() {
  const { profile } = useStudyAuth();
  const { trees, activeTree, archivedTrees, projects, units, memories } = useProGarden();
  const { studySessions, roundsByTopic } = useStudyCurriculum();
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState<"ALL" | "GOLDEN" | "NORMAL">("ALL");
  const [selectedMemory, setSelectedMemory] = useState<FruitMemory | null>(null);
  const [copiedProof, setCopiedProof] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const filteredMemories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((m) => {
      if (gradeFilter !== "ALL" && m.grade !== gradeFilter) return false;
      if (!q) return true;
      return (
        m.unitTitle.toLowerCase().includes(q) ||
        m.userReflection.toLowerCase().includes(q) ||
        m.aiSummaryTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [memories, gradeFilter, query]);

  const totalFruits = useMemo(
    () => trees.reduce((sum, t) => sum + t.fruitCount, 0),
    [trees]
  );
  const totalFocusMinutes = useMemo(() => {
    const gardenMins = trees.reduce((sum, t) => sum + t.totalFocusMinutes, 0);
    const sessionMins = Math.round(
      studySessions.reduce((sum, s) => sum + s.seconds, 0) / 60
    );
    return Math.max(gardenMins, sessionMins);
  }, [studySessions, trees]);

  const totalReviewRounds = useMemo(
    () =>
      Object.values(roundsByTopic).reduce(
        (sum, list) =>
          sum + list.filter((r) => r.status === "done" || r.status === "review").length,
        0
      ),
    [roundsByTopic]
  );

  const stageInfo = useMemo(
    () => computeTreeStageProgress(activeTree.totalNutrients),
    [activeTree.totalNutrients]
  );

  const posterArtSrc =
    stageInfo.stage >= 3 || activeTree.goldenFruitCount > 0
      ? "/art/garden-worldtree.jpg"
      : "/art/garden-lush.jpg";

  const handleDownloadProofPng = async () => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    try {
      await downloadProofPosterPng({
        displayName: profile.displayName || "사과나무 수험생",
        stage: stageInfo.stage,
        stageLabel: stageInfo.stageLabel,
        totalFocusMinutes,
        totalReviewRounds,
        totalFruits,
        goldenFruits: trees.reduce((sum, t) => sum + t.goldenFruitCount, 0),
        memoriesCount: memories.length,
        pmpBalance: profile.pmpBalance,
        artImageUrl: posterArtSrc,
        dateLabel: new Date().toISOString().slice(0, 10),
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleCopyProofSummary = async () => {
    const summary = `[pro.posmul.com 인간 노력 증명서]\n• 정원 주인: ${profile.displayName || "사과나무 수험생"}\n• 거목 단계: Stage ${stageInfo.stage} (${stageInfo.stageLabel})\n• 누적 순공시간: ${totalFocusMinutes}분 | 누적 회독: ${totalReviewRounds}회독\n• 수확 열매: ${totalFruits}개 (사유 아카이브 ${memories.length}건)\n• 채굴 PMP: ${profile.pmpBalance.toLocaleString()} PMP\n"내일 AI로 지구가 멸망해도, 오늘 나는 나의 사과나무를 심는다."`;
    await navigator.clipboard.writeText(summary);
    setCopiedProof(true);
    window.setTimeout(() => setCopiedProof(false), 1800);
  };

  const handleExportMarkdown = () => {
    const nowIso = new Date().toISOString();
    const md = exportGardenArchiveToMarkdown({
      exportedAtIso: nowIso,
      projects,
      units,
      trees,
      memories,
    });
    triggerTextDownload(
      `pro-posmul-archive-${nowIso.slice(0, 10)}.md`,
      md,
      "text/markdown;charset=utf-8"
    );
  };

  const handleExportJson = () => {
    const nowIso = new Date().toISOString();
    const json = exportGardenArchiveToJson({
      exportedAtIso: nowIso,
      projects,
      units,
      trees,
      memories,
    });
    triggerTextDownload(
      `pro-posmul-archive-${nowIso.slice(0, 10)}.json`,
      json,
      "application/json;charset=utf-8"
    );
  };

  return (
    <MobileAppShell>
      <div className="px-3.5 pt-3 pb-6 space-y-4">
        {/* 프리미엄 비주얼 포스터: 인간 노력 증명서 (Proof of Human Effort) */}
        <section className="relative overflow-hidden rounded-2xl border border-amber-300/40 shadow-xl bg-[#1A211B]">
          <img
            src={posterArtSrc}
            alt="인간 노력 증명서 배경"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-[1.03] select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/62 via-black/45 to-black/88" />
          <CozyAtmosphereLayer mode="golden" />

          <div className="relative p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-amber-300/20 border border-amber-300/45 text-[10px] font-bold tracking-wider text-amber-200 flex items-center gap-1">
                <Award className="w-3 h-3" />
                PROOF OF HUMAN EFFORT
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isExportingPng}
                  onClick={() => void handleDownloadProofPng()}
                  className="px-2.5 py-1 rounded-full bg-amber-300/95 hover:bg-amber-200 text-slate-950 text-[10.5px] font-bold flex items-center gap-1 shadow transition disabled:opacity-60"
                >
                  <ImageDown className="w-3 h-3" />
                  <span>{isExportingPng ? "생성 중..." : "PNG 저장"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyProofSummary()}
                  className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-[10.5px] font-semibold flex items-center gap-1 transition"
                >
                  {copiedProof ? <Check className="w-3 h-3 text-emerald-300" /> : <Share2 className="w-3 h-3" />}
                  <span>{copiedProof ? "복사됨" : "복사"}</span>
                </button>
              </div>
            </div>

            <div>
              <h1 className="text-base font-bold text-white tracking-tight">
                {profile.displayName || "사과나무 수험생"}의 사과나무 과수원
              </h1>
              <p className="text-[11px] text-amber-100/85 mt-0.5 italic">
                &ldquo;내일 AI로 지구가 멸망해도, 오늘 나는 나의 사과나무를 심는다.&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="p-2 rounded-xl bg-black/45 backdrop-blur-md border border-white/15">
                <p className="text-[9.5px] text-white/70">누적 순공</p>
                <p className="text-xs font-bold text-white hp-tabular mt-0.5">
                  {totalFocusMinutes}분
                </p>
              </div>
              <div className="p-2 rounded-xl bg-black/45 backdrop-blur-md border border-white/15">
                <p className="text-[9.5px] text-white/70">누적 회독</p>
                <p className="text-xs font-bold text-emerald-300 hp-tabular mt-0.5">
                  {totalReviewRounds}R
                </p>
              </div>
              <div className="p-2 rounded-xl bg-black/45 backdrop-blur-md border border-white/15">
                <p className="text-[9.5px] text-white/70">수확 열매</p>
                <p className="text-xs font-bold text-amber-300 hp-tabular mt-0.5">
                  {totalFruits}개
                </p>
              </div>
              <div className="p-2 rounded-xl bg-black/45 backdrop-blur-md border border-white/15">
                <p className="text-[9.5px] text-white/70">거목 등급</p>
                <p className="text-xs font-bold text-sky-300 hp-tabular mt-0.5">
                  Lv.{stageInfo.stage}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={getPredictionMarketUrl()}
                target="_blank"
                rel="noreferrer"
                className="p-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/45 text-amber-100 flex items-center justify-between text-xs font-semibold backdrop-blur-md transition"
              >
                <div>
                  <p className="text-[10px] opacity-80">노력 → 예측 → PMC 기부</p>
                  <p className="font-bold">{profile.pmpBalance.toLocaleString()} PMP 출전</p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>
              <a
                href={getHealingRoomUrl()}
                target="_blank"
                rel="noreferrer"
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-between text-xs font-semibold backdrop-blur-md transition"
              >
                <div>
                  <p className="text-[10px] opacity-80">정체성 · AI 음악</p>
                  <p className="font-bold flex items-center gap-1">
                    <Home className="w-3.5 h-3.5 text-amber-300" />
                    힐링룸 오두막
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>
        </section>

        {/* Obsidian / Notion 지식 베이스 원클릭 Export */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
          <h2 className="text-xs font-bold flex items-center gap-1.5">
            <Download className="w-4 h-4 text-emerald-400" />
            외장 뇌 지식 베이스 내보내기 (Obsidian · Notion)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="py-2 px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-emerald-400/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <FileText className="w-4 h-4 text-emerald-400" />
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="py-2 px-3 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-amber-400/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <FileCode2 className="w-4 h-4 text-amber-400" />
              JSON (.json)
            </button>
          </div>
        </section>

        {/* 기존 수험 분석 & 기출 지식 그래프 */}
        <section className="grid grid-cols-2 gap-2">
          <Link
            href="/study/stats"
            className="p-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] hover:border-emerald-400/45 flex items-center gap-2.5 transition"
          >
            <BarChart3 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">합격 ROI · 회독 통계</p>
              <p className="text-[10.5px] text-[var(--hp-text-2)] truncate">69단원 정밀 분석</p>
            </div>
          </Link>
          <Link
            href="/study/graph"
            className="p-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] hover:border-amber-400/45 flex items-center gap-2.5 transition"
          >
            <GitBranch className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">기출 지식 그래프</p>
              <p className="text-[10.5px] text-[var(--hp-text-2)] truncate">꼬리물기 외장 뇌</p>
            </div>
          </Link>
        </section>

        {/* 열매 아카이브(FruitMemory) 검색 & 카드 */}
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold">수확한 열매 카드 ({filteredMemories.length})</h2>
            <div className="flex gap-1">
              {(["ALL", "GOLDEN", "NORMAL"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border ${
                    gradeFilter === g
                      ? "bg-amber-400 text-slate-950 border-amber-300"
                      : "bg-[var(--hp-bg)] text-[var(--hp-text-2)] border-[var(--hp-border)]"
                  }`}
                >
                  {g === "ALL" ? "전체" : g === "GOLDEN" ? "황금" : "일반"}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--hp-text-3)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="단원명, 사유 문장, 태그 검색..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs"
            />
          </div>

          {filteredMemories.length === 0 ? (
            <div className="rounded-xl bg-[var(--hp-bg)] border border-dashed border-[var(--hp-border)] p-5 text-center space-y-2">
              <Sparkles className="w-5 h-5 text-amber-400 mx-auto" />
              <p className="text-xs font-medium">아직 수확된 열매 회고가 없습니다.</p>
              <p className="text-[11px] text-[var(--hp-text-2)]">
                스터디룸 집중 종료 후 또는 AI 정원사 탭에서 첫 황금 열매를 남겨보세요.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredMemories.map((mem) => {
                const crop = CROP_META_MAP[mem.cropSpecies];
                return (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => setSelectedMemory(mem)}
                    className={`w-full text-left p-3 rounded-xl border transition ${
                      mem.grade === "GOLDEN"
                        ? "bg-amber-500/10 border-amber-400/35 hover:border-amber-300"
                        : "bg-[var(--hp-bg)] border-[var(--hp-border)] hover:border-emerald-400/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">
                        {mem.grade === "GOLDEN" ? "[황금 열매] " : ""}
                        {mem.unitTitle}
                      </span>
                      <span className="text-[10px] text-[var(--hp-text-3)] shrink-0">
                        {crop.label} · {mem.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--hp-text-2)] mt-1 line-clamp-2">
                      {mem.userReflection}
                    </p>
                    {mem.aiSummaryTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {mem.aiSummaryTags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded bg-[var(--hp-surface)] text-[10px] text-emerald-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {archivedTrees.length > 0 && (
          <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2">
            <h2 className="text-xs font-bold flex items-center gap-1.5">
              <Trees className="w-4 h-4 text-emerald-400" />
              나의 숲 ({archivedTrees.length}그루 완주)
            </h2>
            <div className="space-y-1.5">
              {archivedTrees.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] flex items-center justify-between text-xs"
                >
                  <span className="font-semibold truncate">{t.title}</span>
                  <span className="text-[11px] text-emerald-300 shrink-0">
                    양분 {t.totalNutrients} · 열매 {t.fruitCount}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {selectedMemory && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
            onClick={() => setSelectedMemory(null)}
          >
            <div
              className="w-full max-w-[420px] rounded-2xl bg-[var(--hp-surface)] border border-amber-400/40 p-4 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold truncate">{selectedMemory.unitTitle}</h3>
                <button
                  type="button"
                  onClick={() => setSelectedMemory(null)}
                  className="text-xs text-[var(--hp-text-3)]"
                >
                  닫기
                </button>
              </div>
              <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1">
                <p className="text-[10.5px] text-amber-300 font-semibold">정원사 AI 질문</p>
                <p className="text-xs text-[var(--hp-text-2)]">{selectedMemory.aiPromptQuestion}</p>
              </div>
              <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3 space-y-1">
                <p className="text-[10.5px] text-emerald-300 font-semibold">나의 사유 기록</p>
                <p className="text-xs leading-relaxed whitespace-pre-wrap">
                  {selectedMemory.userReflection}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </MobileAppShell>
  );
}
