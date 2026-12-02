"use client";

import type { RefObject } from "react";
import { ImagePlus, Loader2, Sparkles, Upload, X } from "lucide-react";

export interface PendingScanImage {
  id: string;
  name: string;
  mimeType: string;
  previewUrl: string;
  base64: string;
  sizeKb?: number;
}

interface TocScanImageDropzoneProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  images: PendingScanImage[];
  isAnalyzing: boolean;
  progressLabel?: string | null;
  onSelectFiles: (files: FileList | null) => void;
  onRemoveImage: (id: string) => void;
  onMoveImageOrder: (idx: number, delta: -1 | 1) => void;
  onAnalyzeImages: () => void;
}

export function TocScanImageDropzone({
  fileInputRef,
  images,
  isAnalyzing,
  progressLabel,
  onSelectFiles,
  onRemoveImage,
  onMoveImageOrder,
  onAnalyzeImages,
}: TocScanImageDropzoneProps) {
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          onSelectFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full rounded-2xl border-2 border-dashed border-[var(--hp-border-strong)] hover:border-amber-400/65 bg-[var(--hp-surface)] p-5 text-center space-y-2 transition group"
      >
        <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/35 mx-auto flex items-center justify-center group-hover:scale-105 transition">
          <Upload className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <p className="text-xs font-bold text-[var(--hp-text)]">
            교재 목차 사진을 촬영하거나 올려주세요
          </p>
          <p className="text-[11px] text-[var(--hp-text-3)] mt-0.5">
            최대 5장 연속 인식 · 페이지 번호·단원 깊이(Depth) 자동 계산
          </p>
        </div>
      </button>

      {images.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--hp-text-2)]">
            <span className="font-semibold">선택된 목차 사진 ({images.length}/5장)</span>
            {images.length < 5 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-amber-400 font-semibold inline-flex items-center gap-1"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>사진 더 추가</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="relative w-20 h-24 rounded-xl overflow-hidden border border-[var(--hp-border-strong)] shrink-0 bg-black/20"
              >
                <img
                  src={img.previewUrl}
                  alt={`목차 ${idx + 1}페이지`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 left-1 px-1.5 py-0.2 rounded bg-black/70 text-white text-[9.5px] font-bold">
                  {idx + 1}p
                </span>
                {images.length > 1 && (
                  <div className="absolute bottom-1 right-1 flex items-center gap-0.5">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => onMoveImageOrder(idx, -1)}
                        className="w-4 h-4 rounded bg-black/75 text-white text-[9px] font-bold"
                        title="앞으로 이동"
                      >
                        ‹
                      </button>
                    )}
                    {idx < images.length - 1 && (
                      <button
                        type="button"
                        onClick={() => onMoveImageOrder(idx, 1)}
                        className="w-4 h-4 rounded bg-black/75 text-white text-[9px] font-bold"
                        title="뒤로 이동"
                      >
                        ›
                      </button>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveImage(img.id)}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                  aria-label="사진 제거"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onAnalyzeImages}
            className="w-full py-2.5 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-90 disabled:opacity-50 transition"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{progressLabel || "AI가 목차 계층과 페이지를 분석 중..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>사진 {images.length}장 AI 자동 구조화 시작</span>
              </>
            )}
          </button>
        </div>
      )}
    </>
  );
}
