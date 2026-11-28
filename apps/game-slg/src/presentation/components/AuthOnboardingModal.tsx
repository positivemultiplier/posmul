"use client";

import { useState } from "react";
import { Crown, LogIn, ShieldCheck, X } from "lucide-react";
import { createBrowserSupabaseClient } from "@/infrastructure/supabase/client";

interface AuthOnboardingModalProps {
  readonly isAuthenticated: boolean;
  readonly actorEmail: string | null;
  readonly hasPlayer: boolean;
  readonly isPending: boolean;
  readonly onJoinSeason: (nickname: string) => void;
  readonly onAuthSuccess: () => void;
  readonly onClose?: () => void;
}

export function AuthOnboardingModal({
  isAuthenticated,
  actorEmail,
  hasPlayer,
  isPending,
  onJoinSeason,
  onAuthSuccess,
  onClose,
}: AuthOnboardingModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setAuthLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onAuthSuccess();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          onAuthSuccess();
        } else {
          setInfoMsg("가입 확인 메일이 발송되었습니다. 이메일 인증 후 로그인해 주세요.");
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "인증에 실패했습니다.");
    } finally {
      setAuthLoading(false);
    }
  };

  if (isAuthenticated && hasPlayer) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-imperial-gold/45 bg-ink-900 p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-imperial-gold" />
            <div>
              <h2 className="text-base font-bold text-imperial-gold">
                {isAuthenticated ? "중원 출사표 · 군주명 등록" : "PosMul 통합 계정 로그인"}
              </h2>
              <p className="text-[11px] text-bronze-300">
                {isAuthenticated
                  ? `${actorEmail ?? "인증 계정"}으로 시즌 0 테스트 월드에 합류합니다.`
                  : "기존 PosMul 계정으로 바로 로그인하거나 새 테스트 계정을 만드세요."}
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-bronze-300 hover:bg-ink-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!isAuthenticated ? (
          <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
            <div className="flex rounded-lg border border-bronze-500/30 bg-ink-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`flex-1 rounded-md py-1.5 font-bold ${
                  mode === "signin" ? "bg-imperial-gold text-ink-950" : "text-bronze-300"
                }`}
              >
                로그인
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`flex-1 rounded-md py-1.5 font-bold ${
                  mode === "signup" ? "bg-imperial-gold text-ink-950" : "text-bronze-300"
                }`}
              >
                신규 가입
              </button>
            </div>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="이메일 주소"
              className="w-full rounded-xl border border-bronze-500/35 bg-ink-950 px-3 py-2.5 text-sm text-white placeholder:text-stone-500"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호 (6자 이상)"
              className="w-full rounded-xl border border-bronze-500/35 bg-ink-950 px-3 py-2.5 text-sm text-white placeholder:text-stone-500"
            />

            {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
            {infoMsg && <p className="text-xs text-emerald-300">{infoMsg}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-imperial-gold py-2.5 text-sm font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {authLoading ? "처리 중..." : mode === "signin" ? "로그인하고 중원 입장" : "회원가입"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nickname.trim().length >= 2) onJoinSeason(nickname.trim());
            }}
            className="mt-4 space-y-3"
          >
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-4 w-4" />
                초기 정착 지원 패키지 자동 지급
              </div>
              <p className="mt-1 text-[11px] opacity-85">
                주성 + 인접 영토 7칸 · 스타터 장수 6명(관우·장비·손상향·곽가·태사자·진궁) · 선봉대 1,800명 & 공성대 1,200명 즉시 출진 가능!
              </p>
            </div>

            <input
              type="text"
              required
              minLength={2}
              maxLength={14}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="군주명 입력 (예: 한중왕 유비)"
              className="w-full rounded-xl border border-bronze-500/40 bg-ink-950 px-3 py-2.5 text-sm text-white placeholder:text-stone-500"
            />
            <button
              type="submit"
              disabled={isPending || nickname.trim().length < 2}
              className="w-full rounded-xl bg-imperial-gold py-2.5 text-sm font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {isPending ? "주성 건설 중..." : "출사표 올리고 게임 시작"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
