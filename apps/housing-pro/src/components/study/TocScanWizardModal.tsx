"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  FileText,
  Sparkles,
  X,
} from "lucide-react";
import {
  TocScanImageDropzone,
  type PendingScanImage,
} from "@/components/study/TocScanImageDropzone";
import {
  CUSTOM_SUBJECT_COLOR_PALETTE,
  getDistinctSubjectColor,
  type StudySubjectNode,
} from "@/data/study-textbooks";
import type { CustomBookSubjectInput } from "@/lib/study-curriculum-store";
import type { ParsedTocNode } from "@/app/api/books/parse-toc/route";
import {
  createDraftNode,
  draftNodesToSubjectInputs,
  parseRawLinesToDraftNodes,
  type TocDraftNode,
} from "@/components/study/toc-drag-builder";
import {
  SAMPLE_HOUSING_TOC_TEXT,
  mergeAndSortMultiPageTocBatches,
  recommendOptimalTocDepth,
  type ConcreteCheckpointDepth,
} from "@/domain/planner/toc-depth-optimizer";
import { TocDepthPreviewPanel } from "@/components/study/TocDepthPreviewPanel";
import { compressTocScanImage } from "@/lib/toc-image-compressor";

interface TocScanWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: StudySubjectNode[];
  categories: string[];
  onAddBook: (params: {
    title: string; subtitle?: string; badge?: string; coverColor: string;
    examStage?: "1차" | "2차"; category?: string; subjects?: CustomBookSubjectInput[];
  }) => string;
  onOpenLibrary?: () => void;
  onAddFirstTopicsToToday?: (items: Array<{ title: string; subjectTitle: string; subjectColor: string }>) => void;
  onCompleteNotice?: (message: string) => void;
}

export function TocScanWizardModal({
  isOpen, onClose, subjects, categories, onAddBook,
  onOpenLibrary, onAddFirstTopicsToToday, onCompleteNotice,
}: TocScanWizardModalProps) {
  const [step, setStep] = useState<"upload" | "review">("upload");
  const [images, setImages] = useState<PendingScanImage[]>([]);
  const [showTextMode, setShowTextMode] = useState(false);
  const [rawText, setRawText] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needLoginHint, setNeedLoginHint] = useState(false);
  const [alsoAddTodayTodos, setAlsoAddTodayTodos] = useState(true);

  const [bookTitle, setBookTitle] = useState("");
  const [bookCategory, setBookCategory] = useState<string>(
    categories[1] || categories[0] || "주택관리사 2차"
  );
  const [bookColor, setBookColor] = useState<string>(() =>
    getDistinctSubjectColor(subjects.length)
  );
  const [draftNodes, setDraftNodes] = useState<TocDraftNode[]>([]);
  const [selectedDepth, setSelectedDepth] = useState<ConcreteCheckpointDepth>(2);
  const [scanSummaryNote, setScanSummaryNote] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep("upload"); setImages([]); setShowTextMode(false); setRawText("");
    setErrorMsg(null); setNeedLoginHint(false); setDraftNodes([]); setBookTitle("");
    setScanSummaryNote(null);
    setBookColor(getDistinctSubjectColor(subjects.length));
  }, [isOpen, subjects.length]);

  const recommendation = useMemo(
    () => recommendOptimalTocDepth(draftNodes),
    [draftNodes]
  );

  const finalTopicCount = useMemo(() => {
    const matched = recommendation.candidates.find((c) => c.depth === selectedDepth);
    return matched?.unitCount ?? 0;
  }, [recommendation.candidates, selectedDepth]);

  if (!isOpen) return null;

  const applyParsedNodes = (nodes: TocDraftNode[], detectedTitle?: string) => {
    const rec = recommendOptimalTocDepth(nodes);
    setDraftNodes(nodes);
    setSelectedDepth(rec.recommendedDepth);
    const inferredTitle =
      detectedTitle?.trim() ||
      nodes.find((n) => n.level === 0)?.title ||
      nodes[0]?.title ||
      "새 스캔 교재";
    setBookTitle(inferredTitle);
    setStep("review");
  };

  const handleSelectFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setNeedLoginHint(false);
    const targets = Array.from(fileList).slice(0, Math.max(0, 5 - images.length));
    try {
      const loaded = await Promise.all(
        targets.map(async (file) => {
          const compressed = await compressTocScanImage(file);
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            mimeType: compressed.mimeType,
            previewUrl: compressed.previewUrl,
            base64: compressed.base64,
            sizeKb: compressed.sizeKb,
          };
        })
      );
      setImages((prev) => [...prev, ...loaded]);
    } catch {
      setErrorMsg("선택한 이미지를 압축·변환하는 중 문제가 발생했습니다.");
    }
  };

  const handleAnalyzeImages = async () => {
    if (images.length === 0) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setNeedLoginHint(false);

    const pageBatches: Array<{ nodes: TocDraftNode[]; detectedTitle?: string }> = [];
    let firstDetectedTitle = "";

    try {
      // 1장씩 초경량 순차 전송(장당 ~200KB) -> 413/504 원천 차단 후 페이지 오름차순 자동 정렬
      for (let i = 0; i < images.length; i += 1) {
        const img = images[i];
        setProgressLabel(`AI 목차 분석 중... (${i + 1}/${images.length}페이지)`);

        const res = await fetch("/api/books/parse-toc", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: img.base64, mimeType: img.mimeType,
            bookTitle: firstDetectedTitle || bookTitle.trim(),
            defaultSubjectTitle: firstDetectedTitle || bookTitle.trim() || "스캔 교재",
          }),
        });

        const rawBody = await res.text();
        let data: { success?: boolean; detectedTitle?: string; nodes?: ParsedTocNode[]; error?: string } = {};
        try { data = JSON.parse(rawBody) as typeof data; } catch { /* 비JSON 에러 응답 무시 */ }

        if (res.status === 401) {
          setNeedLoginHint(true);
          setErrorMsg("사진 AI 스캔은 로그인 후 이용할 수 있습니다. 로그인 후 다시 눌러주세요.");
          return;
        }
        if (res.status === 413) {
          setErrorMsg(`${i + 1}번째 사진 용량이 너무 큽니다. 화면을 캡처하거나 더 가벼운 사진으로 올려주세요.`);
          return;
        }
        if (res.status === 504 || res.status === 502) {
          setErrorMsg(`${i + 1}번째 페이지 분석 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.`);
          return;
        }
        if (!res.ok || !data.success) {
          setErrorMsg(
            data.error || `${i + 1}번째 페이지 목차 분석에 실패했습니다 (HTTP ${res.status}).`
          );
          return;
        }

        if (!firstDetectedTitle && data.detectedTitle) {
          firstDetectedTitle = data.detectedTitle.trim();
        }
        const pageNodes = (data.nodes || []).map((n) =>
          createDraftNode(n.level, n.title, {
            pageStart: n.pageStart,
            pageEnd: n.pageEnd,
            estimatedMinutes: n.estimatedMinutes,
          })
        );
        if (pageNodes.length > 0) {
          pageBatches.push({ nodes: pageNodes, detectedTitle: data.detectedTitle });
        }
      }

      if (pageBatches.length > 0) {
        const merged = mergeAndSortMultiPageTocBatches({
          pageBatches,
          fallbackTitle: firstDetectedTitle || bookTitle.trim() || "새 스캔 교재",
        });
        const partCount = merged.nodes.filter((n) => n.level === 1).length;
        const subjectCount = merged.nodes.filter((n) => n.level === 0).length;
        const summaryParts: string[] = [
          pageBatches.length > 1
            ? `사진 ${pageBatches.length}장 페이지 순 자동 정렬 완료`
            : "목차 AI 분석 완료",
        ];
        if (subjectCount >= 2) summaryParts.push(`과목 ${subjectCount}개 자동 분리`);
        if (partCount >= 1) summaryParts.push(`PART ${partCount}개 인식`);
        setScanSummaryNote(summaryParts.join(" · "));
        applyParsedNodes(merged.nodes, merged.detectedTitle);
      } else {
        setErrorMsg("사진에서 목차 단원을 찾지 못했습니다. 글자가 잘 보이게 가까이 촬영해 주세요.");
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      setErrorMsg(
        detail
          ? `서버 통신 중 오류가 발생했습니다 (${detail}). 인터넷 연결 확인 후 다시 시도해 주세요.`
          : "서버 통신 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setIsAnalyzing(false);
      setProgressLabel(null);
    }
  };

  const handleParseTextImmediate = (sourceText: string, fallbackTitle?: string) => {
    const clean = sourceText.trim();
    if (!clean) return;
    setErrorMsg(null);
    const localNodes = parseRawLinesToDraftNodes(clean);
    if (localNodes.length === 0) {
      setErrorMsg("목차 줄을 1개 이상 입력해 주세요.");
      return;
    }
    applyParsedNodes(localNodes, fallbackTitle || localNodes.find((n) => n.level === 0)?.title);
  };

  const handleConfirmRegister = () => {
    const title = bookTitle.trim() || "새 스캔 교재";
    const builtSubjects = draftNodesToSubjectInputs({
      nodes: draftNodes, defaultSubjectTitle: title, defaultColor: bookColor,
      category: bookCategory, checkpointDepth: selectedDepth,
    });
    if (builtSubjects.length === 0) {
      setErrorMsg("등록할 단원이 없습니다.");
      return;
    }
    onAddBook({
      title, badge: title.slice(0, 8), coverColor: bookColor,
      examStage: bookCategory.includes("1차") ? "1차" : "2차",
      category: bookCategory, subjects: builtSubjects,
    });
    if (alsoAddTodayTodos && onAddFirstTopicsToToday) {
      const firstThree = builtSubjects
        .flatMap((s) => s.units.flatMap((u) => u.topics.map((t) => ({
          title: t.title, subjectTitle: s.title, subjectColor: s.color || bookColor,
        }))))
        .slice(0, 3);
      if (firstThree.length > 0) onAddFirstTopicsToToday(firstThree);
    }
    onCompleteNotice?.(
      alsoAddTodayTodos
        ? `「${title}」 ${finalTopicCount}개 단원 등록 · 첫 3개 단원을 오늘 할 일에 담았습니다.`
        : `「${title}」 ${finalTopicCount}개 단원이 타이머·회독표에 자동 구성되었습니다.`
    );
    onClose();
  };

  const moveImageOrder = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[450px] max-h-[90vh] rounded-2xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 */}
        <div className="px-4 py-3.5 border-b border-[var(--hp-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--hp-text)] truncate">
                목차 스캔 · 자동 Depth 구성
              </h2>
              <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--hp-text-3)]">
                <span className={step === "upload" ? "text-[var(--hp-text)] font-semibold" : ""}>
                  1. 사진·목차 올리기
                </span>
                <span>→</span>
                <span className={step === "review" ? "text-[var(--hp-text)] font-semibold" : ""}>
                  2. 자동 Depth 확인·등록
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="px-2 py-1 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[10.5px] font-semibold text-[var(--hp-text-2)] hover:text-[var(--hp-text)] inline-flex items-center gap-1 transition"
              >
                <BookOpen className="w-3 h-3" />
                <span>교재 검색</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)]"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {errorMsg && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-300 space-y-1">
              <p>{errorMsg}</p>
              {needLoginHint && (
                <Link
                  href="/auth/login"
                  className="inline-block underline font-semibold text-amber-300"
                >
                  로그인하고 사진 AI 스캔 열기 →
                </Link>
              )}
            </div>
          )}

          {step === "upload" ? (
            <>
              <TocScanImageDropzone
                fileInputRef={fileInputRef}
                images={images}
                isAnalyzing={isAnalyzing}
                progressLabel={progressLabel}
                onSelectFiles={(files) => void handleSelectFiles(files)}
                onRemoveImage={(id) => setImages((prev) => prev.filter((x) => x.id !== id))}
                onMoveImageOrder={moveImageOrder}
                onAnalyzeImages={() => void handleAnalyzeImages()}
              />

              {/* 빠른 대안: 서점 목차 붙여넣기 & 1초 샘플 체험 */}
              <div className="pt-1 border-t border-[var(--hp-border)] space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTextMode((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                      showTextMode
                        ? "bg-sky-500/15 border-sky-400/45 text-sky-400"
                        : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>서점 목차 붙여넣기</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleParseTextImmediate(
                        SAMPLE_HOUSING_TOC_TEXT,
                        "공동주택관리법규 핵심 기본서"
                      )
                    }
                    className="py-2 px-2.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-emerald-400/45 text-[11px] font-semibold text-emerald-400 flex items-center justify-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>샘플 목차 1초 체험</span>
                  </button>
                </div>

                {showTextMode && (
                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder={
                        "교보문고·예스24 목차를 그대로 붙여넣으세요 (페이지 번호 자동 인식)\n예:\nPART 01 공동주택관리법 p.12\n제1장 총칙 p.14\n01. 용어의 정의 p.14"
                      }
                      className="w-full p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] text-xs text-[var(--hp-text)] font-mono leading-relaxed outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={!rawText.trim()}
                      onClick={() => handleParseTextImmediate(rawText)}
                      className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>자동 Depth 분석하기</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* STEP 2: 자동 추출 책 정보 + 자동 Depth 결정 + 실시간 미리보기 */}
              {scanSummaryNote && (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-[11px] font-semibold text-[var(--hp-success)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{scanSummaryNote}</span>
                </div>
              )}
              <div className="p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-2.5">
                <input
                  type="text"
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="교재 또는 과목 이름"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-bold text-[var(--hp-text)] outline-none focus:border-[var(--hp-border-strong)]"
                />

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <select
                    value={bookCategory}
                    onChange={(e) => setBookCategory(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[11px] font-medium text-[var(--hp-text)]"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    {CUSTOM_SUBJECT_COLOR_PALETTE.slice(0, 6).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setBookColor(hex)}
                        className={`w-4 h-4 rounded-full border transition ${
                          bookColor === hex ? "scale-115 ring-2 ring-[var(--hp-text)]" : "border-white/20"
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label="과목 색상 선택"
                      />
                    ))}
                  </div>
                </div>
              </div>

              <TocDepthPreviewPanel
                nodes={draftNodes}
                onChangeNodes={setDraftNodes}
                recommendation={recommendation}
                selectedDepth={selectedDepth}
                onSelectDepth={setSelectedDepth}
                bookTitle={bookTitle}
                bookColor={bookColor}
                bookCategory={bookCategory}
              />
            </>
          )}
        </div>

        {/* STEP 2 하단 고정 등록 CTA */}
        {step === "review" && (
          <div className="px-4 py-3 border-t border-[var(--hp-border)] bg-[var(--hp-bg)] space-y-2">
            {onAddFirstTopicsToToday && (
              <label className="flex items-center gap-2 text-[11px] text-[var(--hp-text-2)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoAddTodayTodos}
                  onChange={(e) => setAlsoAddTodayTodos(e.target.checked)}
                  className="rounded border-[var(--hp-border-strong)] accent-emerald-500"
                />
                <span>첫 3개 단원을 오늘 플래너 할 일에도 바로 담기</span>
              </label>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep("upload")}
                className="px-3 py-2.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] text-xs font-semibold text-[var(--hp-text-2)] inline-flex items-center gap-1 shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>다시 올리기</span>
              </button>
              <button
                type="button"
                disabled={finalTopicCount === 0}
                onClick={handleConfirmRegister}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] disabled:opacity-40 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-90 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>타이머 · 회독표에 {finalTopicCount}개 단원 등록</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
