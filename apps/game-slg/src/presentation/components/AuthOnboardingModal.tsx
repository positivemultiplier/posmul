"use client";

import { useState } from "react";
import { AlertCircle, Crown, LogIn, LogOut, ShieldCheck, Sparkles, Swords, X } from "lucide-react";
import { devQuickEnterAction, emailAuthServerAction } from "@/app/actions/dev-harness.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { STARTER_GENERAL_CHOICES } from "@/domain/services/player-loop-config";
import {
  SEASON_FACTION_CHOICES,
  SEASON_ROLE_CHOICES,
  type SeasonFactionId,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import {
  createBrowserSupabaseClient,
  purgeDuplicateHostOnlySupabaseCookies,
} from "@/infrastructure/supabase/client";
import { buildPosmulSocialLoginUrl } from "@/infrastructure/supabase/sso-cookie";

export interface JoinSeasonFormPayload {
  readonly nickname: string;
  readonly loungeFaction: SeasonFactionId;
  readonly loungeRole: SeasonRoleId;
  readonly starterGeneralCode: string;
}

interface AuthOnboardingModalProps {
  readonly isAuthenticated: boolean;
  readonly actorEmail: string | null;
  readonly hasPlayer: boolean;
  readonly playerNickname?: string | null;
  readonly isPending: boolean;
  readonly onJoinSeason: (payload: JoinSeasonFormPayload) => void;
  readonly onAuthSuccess: () => void;
  readonly onAuthSnapshotReady?: (snapshot: WorldSnapshotDto, email: string | null) => void;
  readonly onClose?: () => void;
}

function mapSupabaseAuthError(raw: string): string {
  const low = raw.toLowerCase();
  if (low.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 일치하지 않습니다. PosMul 계정을 다시 확인해 주세요.";
  }
  if (low.includes("email not confirmed")) {
    return "이메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 먼저 눌러 주세요.";
  }
  if (low.includes("user already registered")) {
    return "이미 가입된 이메일입니다. [로그인] 탭에서 기존 비밀번호로 로그인해 주세요.";
  }
  if (low.includes("anonymous sign-ins are disabled") || low.includes("anonymous_provider_disabled")) {
    return "현재 빠른 게스트 입장이 일시적으로 제한되어 있습니다. PosMul 이메일 계정으로 로그인해 주세요.";
  }
  if (low.includes("rate limit")) {
    return "요청이 너무 많습니다. 잠시(약 1분) 후 다시 시도해 주세요.";
  }
  if (low.includes("password")) {
    return "비밀번호는 6자 이상으로 입력해 주세요.";
  }
  return `인증 실패: ${raw}`;
}

export function AuthOnboardingModal({
  isAuthenticated,
  actorEmail,
  hasPlayer,
  playerNickname = null,
  isPending,
  onJoinSeason,
  onAuthSuccess,
  onAuthSnapshotReady,
  onClose,
}: AuthOnboardingModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [selectedFaction, setSelectedFaction] = useState<SeasonFactionId>("SHU");
  const [selectedRole, setSelectedRole] = useState<SeasonRoleId>("ENGINEER");
  const [authLoading, setAuthLoading] = useState<"idle" | "anon" | "email" | "google" | "naver" | "logout">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setAuthLoading("email");
    try {
      purgeDuplicateHostOnlySupabaseCookies();
      const res = await emailAuthServerAction({
        mode,
        email: email.trim(),
        password,
      });
      if (!res.ok) {
        setErrorMsg(mapSupabaseAuthError(res.error));
        return;
      }
      if (res.data.needsEmailConfirm) {
        setInfoMsg("가입 확인 메일이 발송되었습니다. 이메일 인증 후 로그인해 주세요.");
        return;
      }
      if (res.data.snapshot && onAuthSnapshotReady) {
        onAuthSnapshotReady(res.data.snapshot, res.data.email);
      } else {
        onAuthSuccess();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "알 수 없는 오류";
      setErrorMsg(mapSupabaseAuthError(msg));
    } finally {
      setAuthLoading("idle");
    }
  };

  const handleAnonymousGuestSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setAuthLoading("anon");
    try {
      purgeDuplicateHostOnlySupabaseCookies();
      const devRes = await devQuickEnterAction();
      if (devRes.ok) {
        if (onAuthSnapshotReady) {
          onAuthSnapshotReady(devRes.data.snapshot, devRes.data.email);
        } else {
          onAuthSuccess();
        }
        return;
      }
      if (devRes.error.includes("라이브 프로덕션")) {
        const supabase = createBrowserSupabaseClient();
        const { error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
        onAuthSuccess();
        return;
      }
      setErrorMsg(mapSupabaseAuthError(devRes.error));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "알 수 없는 오류";
      setErrorMsg(mapSupabaseAuthError(msg));
    } finally {
      setAuthLoading("idle");
    }
  };

  const handleSocialLogin = (provider: "google" | "naver") => {
    if (typeof window === "undefined") return;
    setErrorMsg(null);
    setInfoMsg(null);
    setAuthLoading(provider);
    purgeDuplicateHostOnlySupabaseCookies();
    window.location.href = buildPosmulSocialLoginUrl(
      provider,
      window.location.origin,
      window.location.hostname
    );
  };

  const handleLogout = async () => {
    setErrorMsg(null);
    setAuthLoading("logout");
    try {
      purgeDuplicateHostOnlySupabaseCookies();
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      purgeDuplicateHostOnlySupabaseCookies();
      onAuthSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "로그아웃 중 오류가 발생했습니다.");
    } finally {
      setAuthLoading("idle");
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto break-keep rounded-2xl border border-imperial-gold/55 bg-[#101620] p-4 text-slate-100 shadow-2xl sm:p-5">
        {/* 수묵 천하 개막 궁문 키아트 헤더 */}
        <div
          className="relative -mx-4 -mt-4 mb-4 overflow-hidden rounded-t-2xl border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-4 sm:-mx-5 sm:-mt-5 sm:px-5"
          style={{
            backgroundImage: "url('/assets/scenes/onboarding-dawn-gate-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 42%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/54 via-[#121926]/16 to-[#1B1510]/46" />
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Crown className="h-5 w-5 shrink-0 text-[#F0D395] drop-shadow" />
              <div>
                <h2 className="text-base font-black text-[#FFF7E2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  {!isAuthenticated
                    ? "PosMul 통합 계정 로그인"
                    : hasPlayer
                      ? "로그인 계정 · 세션 관리"
                      : "시즌 참전 · 세력 선택"}
                </h2>
                <p className="mt-1 inline-block rounded bg-black/42 px-2 py-0.5 text-[11px] font-medium text-[#F4F8FC] backdrop-blur-[2px]">
                  {!isAuthenticated
                    ? "PosMul 계정 로그인 또는 1클릭 빠른 참전으로 실시간 천하 전장에 바로 합류할 수 있습니다."
                    : hasPlayer
                      ? `${actorEmail?.trim() || "게스트 군주"} · 군주 [${playerNickname ?? "참전 중"}] (정규 시즌)`
                      : `${actorEmail?.trim() || "게스트 군주"} 입장 완료! 소속 세력을 고르면 주성 배치 후 즉시 전장으로 진입합니다.`}
                </p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className="shrink-0 rounded-lg border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* 상태 1: 비로그인 → PosMul 로그인 / 신규 가입 */}
        {!isAuthenticated ? (
          <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/35 p-3">
              <p className="text-[11px] font-semibold text-emerald-200">
                이메일 가입 없이 즉시 참전하여 <strong>실시간 천하 전장</strong>을 체험할 수 있습니다.
              </p>
              <button
                type="button"
                disabled={authLoading !== "idle"}
                onClick={handleAnonymousGuestSignIn}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/60 bg-emerald-500/90 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {authLoading === "anon" ? "전장 입장 중..." : "빠른 참전 (즉시 시작)"}
              </button>
            </div>

            {/* PosMul 통합 SSO 소셜 로그인 (Google · 네이버) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={authLoading !== "idle"}
                onClick={() => handleSocialLogin("google")}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300/80 bg-white py-2.5 text-xs font-black text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>{authLoading === "google" ? "이동 중..." : "Google 로그인"}</span>
              </button>
              <button
                type="button"
                disabled={authLoading !== "idle"}
                onClick={() => handleSocialLogin("naver")}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#03C75A] bg-[#03C75A] py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[#02b351] disabled:opacity-50"
              >
                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#FFFFFF" d="M16.273 12.845 7.376 0H0v24h7.727V11.155L16.624 24H24V0h-7.727v12.845z" />
                </svg>
                <span>{authLoading === "naver" ? "이동 중..." : "네이버 로그인"}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <span className="h-px flex-1 bg-slate-800" />
              <span>또는 PosMul 이메일 계정</span>
              <span className="h-px flex-1 bg-slate-800" />
            </div>

            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-md py-1.5 font-black ${
                  mode === "signin" ? "bg-imperial-gold text-slate-950" : "text-slate-300"
                }`}
              >
                PosMul 로그인
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-md py-1.5 font-black ${
                  mode === "signup" ? "bg-imperial-gold text-slate-950" : "text-slate-300"
                }`}
              >
                신규 계정 가입
              </button>
            </div>

            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="PosMul 이메일 주소"
              className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500"
            />
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호 (6자 이상)"
              className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500"
            />

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-400/60 bg-rose-950/75 px-3 py-2 text-xs font-semibold text-rose-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{errorMsg}</span>
              </div>
            )}
            {infoMsg && (
              <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
                {infoMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading !== "idle"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-imperial-gold py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {authLoading === "email"
                ? "인증 처리 중..."
                : mode === "signin"
                  ? "로그인하고 멀티플레이 입장"
                  : "신규 계정 생성 후 입장"}
            </button>
          </form>
        ) : hasPlayer ? (
          /* 상태 2: 로그인 완료 + 이미 참전 중 → 계정 정보 & 로그아웃 */
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-3.5 text-xs">
              <p className="font-black text-emerald-200">🟢 실시간 시즌 전장 접속 중</p>
              <p className="mt-1 text-slate-200">
                계정: <span className="font-mono text-white">{actorEmail?.trim() || "게스트 군주"}</span>
              </p>
              <p className="mt-0.5 text-slate-200">
                군주명: <strong className="text-amber-300">{playerNickname ?? "참전 군주"}</strong>
              </p>
              <p className="mt-1 text-[10.5px] text-slate-400">
                모든 자원·행군·전투·동맹 기록은 자동으로 안전하게 저장되며, 로그아웃하면 로그인 화면으로 돌아갑니다.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-400/60 bg-rose-950/75 px-3 py-2 text-xs font-semibold text-rose-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  지도로 돌아가기
                </button>
              )}
              <button
                type="button"
                disabled={authLoading !== "idle"}
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg border border-rose-400/65 bg-rose-950/75 px-4 py-2 text-xs font-black text-rose-100 hover:bg-rose-800/80 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                {authLoading === "logout" ? "로그아웃 중..." : "로그아웃"}
              </button>
            </div>
          </div>
        ) : (
          /* 상태 3: 로그인 완료 + 군주 미생성 → 정통 SLG 원스톱 시즌 참가 (군주명 + 소속 세력 + 역할, 초기 부대 자동 지급) */
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nickname.trim().length >= 2) {
                onJoinSeason({
                  nickname: nickname.trim(),
                  loungeFaction: selectedFaction,
                  loungeRole: selectedRole,
                  starterGeneralCode: STARTER_GENERAL_CHOICES[0]!.code,
                });
              }
            }}
            className="mt-3 space-y-3 text-xs"
          >
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-2.5 text-[11px] text-emerald-200">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-4 w-4" />
                비중복 서버 스폰 + 1,000 공정 스케일 초기 부대 자동 지급
              </div>
              <p className="mt-0.5 text-[10.5px] opacity-85">
                다른 군주와 최소 6칸 이상 떨어진 빈 평야에 주성이 배정되며, 선택 즉시 지도로 진입합니다.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-black text-amber-200">1. 군주명 (2~14자)</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={14}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="군주명 입력 (예: 한중왕 유비)"
                className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div>
              <p className="mb-1 text-[11px] font-black text-amber-200">2. 소속 세력 선택</p>
              <div className="grid grid-cols-3 gap-1.5">
                {SEASON_FACTION_CHOICES.map((f) => {
                  const active = selectedFaction === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFaction(f.id)}
                      className={`rounded-lg border p-2 text-left transition ${
                        active
                          ? "border-amber-300 bg-amber-950/45 text-white"
                          : "border-slate-700 bg-slate-900/80 text-slate-300"
                      }`}
                    >
                      <p className="font-black">{f.name}</p>
                      <p className="mt-0.5 text-[9.5px] text-slate-400">{f.motto}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[11px] font-black text-amber-200">3. 시즌 역할 선택 (공병·운송 무과금 ×1.5 우대)</p>
              <div className="grid grid-cols-2 gap-1.5">
                {SEASON_ROLE_CHOICES.map((r) => {
                  const active = selectedRole === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRole(r.id)}
                      className={`rounded-lg border p-2 text-left transition ${
                        active
                          ? "border-emerald-300 bg-emerald-950/45 text-white"
                          : "border-slate-700 bg-slate-900/80 text-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black">{r.name}</span>
                        <span className="text-[9.5px] font-bold text-emerald-300">{r.badgeLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>


            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={authLoading !== "idle"}
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                다른 계정
              </button>
              <button
                type="submit"
                disabled={isPending || nickname.trim().length < 2}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-imperial-gold py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-50"
              >
                <Swords className="h-4 w-4" />
                {isPending ? "스폰 배정 및 지도 진입 중..." : "세력 확정 · 스폰 배정 후 지도 진입"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
