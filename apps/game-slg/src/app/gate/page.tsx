"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck, Sparkles } from "lucide-react";

function GateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextPath = searchParams.get("next") || "/";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? "입장 코드 확인에 실패했습니다.");
        return;
      }
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-3">
      <label className="block text-xs font-semibold text-bronze-200" htmlFor="access-code-input">
        입장 코드 (Access Code)
      </label>
      <div className="relative">
        <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-imperial-gold/80" />
        <input
          id="access-code-input"
          type="password"
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="비공개 프리뷰 입장 코드를 입력하세요"
          className="w-full rounded-xl border border-bronze-500/40 bg-ink-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-stone-500 focus:border-imperial-gold focus:outline-none"
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-imperial-gold px-4 py-2.5 text-sm font-bold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
      >
        <ShieldCheck className="h-4 w-4" />
        {loading ? "확인 중..." : "프리뷰 월드 입장"}
      </button>
    </form>
  );
}

export default function AccessGatePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-950 p-4 text-stone-100">
      <div className="w-full max-w-md rounded-2xl border border-imperial-gold/40 bg-ink-900/95 p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-imperial-gold">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-widest">
            PosMul Game-SLG · Private Preview
          </span>
        </div>
        <h1 className="mt-2 text-xl font-bold text-white">비공개 기획 검토 입장 게이트</h1>
        <p className="mt-1.5 text-xs leading-relaxed text-bronze-300">
          이 환경은 내부 기획·UI 검토용 프리뷰입니다. 입장 후 별도 로그인 없이{" "}
          <strong className="text-imperial-gold">게스트 프리뷰(읽기 전용 · 데모 시드)</strong>로
          월드맵, 부대 편성, 공성 아레나, 가챠 연출을 둘러볼 수 있습니다.
        </p>

        <Suspense fallback={<div className="mt-5 h-28 animate-pulse rounded-xl bg-ink-950" />}>
          <GateForm />
        </Suspense>
      </div>
    </main>
  );
}
