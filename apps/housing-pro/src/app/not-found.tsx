import Link from "next/link";
import { BookOpen, CalendarCheck2, Home } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)] flex items-center justify-center p-5">
      <div className="w-full max-w-[380px] rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] p-6 text-center space-y-4 shadow-xl">
        <div className="text-3xl font-black hp-tabular text-[var(--hp-text-3)]">404</div>
        <div className="space-y-1.5">
          <h1 className="text-base font-bold">찾으시는 페이지가 없습니다</h1>
          <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">
            주소가 변경되었거나 삭제된 화면입니다. 아래 메뉴에서 바로 이어서 공부하세요.
          </p>
        </div>
        <div className="space-y-2 pt-1">
          <Link
            href="/"
            className="w-full h-10 rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>타이머 홈으로 이동</span>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/study/planner"
              className="h-9 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-semibold text-[var(--hp-text)] inline-flex items-center justify-center gap-1"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 text-[var(--hp-info)]" />
              <span>10분 플래너</span>
            </Link>
            <Link
              href="/study/solve"
              className="h-9 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] text-xs font-semibold text-[var(--hp-text)] inline-flex items-center justify-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--hp-success)]" />
              <span>기출·볼트</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
