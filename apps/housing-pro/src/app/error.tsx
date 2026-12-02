"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCw } from "lucide-react";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PosMul Pro Error Boundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)] flex items-center justify-center p-5">
      <div className="w-full max-w-[380px] rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] p-6 text-center space-y-4 shadow-xl">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6 text-[var(--hp-warn)]" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-bold">화면을 불러오는 중 잠시 문제가 생겼습니다</h1>
          <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">
            공부 기록과 회독 데이터는 안전하게 보관되고 있습니다.
            <br />
            다시 시도하거나 홈으로 이동해 주세요.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={reset}
            className="h-10 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>다시 시도</span>
          </button>
          <Link
            href="/"
            className="h-10 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-xs font-semibold text-[var(--hp-text)] inline-flex items-center justify-center gap-1.5 hover:bg-[var(--hp-surface-2)] transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>홈으로</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
