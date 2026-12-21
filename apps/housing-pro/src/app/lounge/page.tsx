"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import {
  getLoungeSnapshotAction,
  submitDailyPledgeAction,
  toggleLoungeCheerAction,
  updateLoungeProfileAction,
  type LoungeSnapshot,
} from "@/app/actions/lounge.actions";
import {
  LOUNGE_LEAGUE_SPECS,
  LOUNGE_SCORE_WEIGHTS,
  formatWeekRemainingLabel,
  getWeekRemainingMs,
  type LoungeLeague,
} from "@/domain/lounge/ranking-policy";
import {
  PrimaryButton,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";
import { LoungeLeaderboardCard } from "@/components/lounge/lounge-leaderboard-card";
import { LoungePledgeFeed } from "@/components/lounge/lounge-pledge-feed";

export default function PacemakerLoungePage() {
  const [selectedLeague, setSelectedLeague] = useState<LoungeLeague>("WORKER");
  const [hasExplicitLeagueSelection, setHasExplicitLeagueSelection] = useState(false);
  const [snapshot, setSnapshot] = useState<LoungeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [remainingLabel, setRemainingLabel] = useState<string>(() =>
    formatWeekRemainingLabel(getWeekRemainingMs())
  );

  // 프로필 설정 패널 상태
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [nicknameInput, setNicknameInput] = useState("");
  const [leagueInput, setLeagueInput] = useState<LoungeLeague>("WORKER");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const loadSnapshot = useCallback(
    async (leagueOverride?: LoungeLeague) => {
      setLoading(true);
      try {
        const data = await getLoungeSnapshotAction(leagueOverride);
        setSnapshot(data);
        setSelectedLeague(data.selectedLeague);
        if (data.myProfile) {
          setNicknameInput(data.myProfile.nickname);
          setLeagueInput(data.myProfile.league);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadSnapshot(hasExplicitLeagueSelection ? selectedLeague : undefined);
  }, [hasExplicitLeagueSelection, selectedLeague, loadSnapshot]);

  // 주간 종료(차주 월요일 04:00 KST) 실시간 카운트다운
  useEffect(() => {
    const tick = () => {
      setRemainingLabel(formatWeekRemainingLabel(getWeekRemainingMs(new Date())));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSelectLeagueTab = (league: LoungeLeague) => {
    setHasExplicitLeagueSelection(true);
    setSelectedLeague(league);
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    const res = await updateLoungeProfileAction({
      league: leagueInput,
      nickname: nicknameInput,
    });
    setProfileFeedback({ ok: res.success, text: res.message });
    setSavingProfile(false);
    if (res.success && res.profile) {
      setHasExplicitLeagueSelection(true);
      setSelectedLeague(res.profile.league);
      await loadSnapshot(res.profile.league);
    }
  };

  const handleSubmitPledge = async (message: string) => {
    const res = await submitDailyPledgeAction({ message });
    if (res.success) {
      await loadSnapshot(selectedLeague);
    }
    return { success: res.success, message: res.message };
  };

  const handleToggleCheer = async (
    targetType: "PLEDGE" | "FEED",
    targetId: string
  ) => {
    const res = await toggleLoungeCheerAction({ targetType, targetId });
    if (!res.success) return;

    setSnapshot((prev) => {
      if (!prev) return prev;
      if (targetType === "PLEDGE") {
        return {
          ...prev,
          pledges: prev.pledges.map((p) =>
            p.id === targetId
              ? { ...p, cheeredByMe: res.cheered, cheerCount: res.cheerCount }
              : p
          ),
        };
      }
      return {
        ...prev,
        activityFeed: prev.activityFeed.map((f) =>
          f.id === targetId
            ? { ...f, cheeredByMe: res.cheered, cheerCount: res.cheerCount }
            : f
        ),
      };
    });
  };

  return (
    <MobileAppShell>
      <div className="px-4 py-4 space-y-5">
        {/* 상단 헤더: 리그 토글 · 주간 카운트다운 · 프로필 설정 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <StatusPill tone="success">
                <Users className="w-3 h-3 stroke-[2]" />
                <span>이번 주 {snapshot?.totalWeeklyParticipants ?? 0}명 참여</span>
              </StatusPill>
              <span className="inline-flex items-center gap-1 text-[11.5px] hp-tabular text-[var(--hp-text-2)]">
                <Clock className="w-3.5 h-3.5 stroke-[1.75] text-[var(--hp-text-3)]" />
                <span>마감 {remainingLabel}</span>
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void loadSnapshot(selectedLeague)}
                className="w-8 h-8 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-center text-[var(--hp-text-2)] hover:text-[var(--hp-text)] transition"
                aria-label="새로고침"
                title="최신 순위 새로고침"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 stroke-[1.75] ${loading ? "animate-spin" : ""}`}
                />
              </button>
              {snapshot?.isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileFeedback(null);
                    setSettingsOpen((prev) => !prev);
                  }}
                  className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-medium flex items-center gap-1 transition ${
                    settingsOpen
                      ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)] text-[var(--hp-brand)]"
                      : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>내 리그</span>
                </button>
              )}
            </div>
          </div>

          {/* 리그 세그먼트 토글 */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
            {(["WORKER", "FULLTIME"] as const).map((leagueKey) => {
              const active = selectedLeague === leagueKey;
              return (
                <button
                  key={leagueKey}
                  type="button"
                  onClick={() => handleSelectLeagueTab(leagueKey)}
                  className={`py-2 px-3 rounded-lg text-[13px] font-semibold transition ${
                    active
                      ? "bg-[var(--hp-brand)] text-white"
                      : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  {LOUNGE_LEAGUE_SPECS[leagueKey].label}
                </button>
              );
            })}
          </div>

          {/* 인라인 내 리그·닉네임 설정 패널 */}
          {settingsOpen && snapshot?.myProfile && (
            <SurfaceCard className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--hp-text)]">
                  내 리그 · 익명 닉네임 설정
                </span>
                <span className="text-[11px] text-[var(--hp-text-3)]">
                  {snapshot.myProfile.canChangeLeagueNow
                    ? "리그 주 1회 변경 가능"
                    : `${snapshot.myProfile.leagueCooldownDays}일 후 리그 변경 가능`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(["WORKER", "FULLTIME"] as const).map((lk) => {
                  const chosen = leagueInput === lk;
                  const disabled =
                    !snapshot.myProfile?.canChangeLeagueNow &&
                    lk !== snapshot.myProfile?.league;
                  return (
                    <button
                      key={lk}
                      type="button"
                      disabled={disabled}
                      onClick={() => setLeagueInput(lk)}
                      className={`p-2.5 rounded-xl border text-left transition disabled:opacity-45 ${
                        chosen
                          ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)]"
                          : "bg-[var(--hp-surface-2)] border-[var(--hp-border)]"
                      }`}
                    >
                      <div className="text-[12.5px] font-semibold text-[var(--hp-text)]">
                        {LOUNGE_LEAGUE_SPECS[lk].label}
                      </div>
                      <div className="text-[11px] text-[var(--hp-text-3)] mt-0.5">
                        {LOUNGE_LEAGUE_SPECS[lk].description}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nicknameInput}
                  maxLength={12}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="익명 닉네임 (1~12자)"
                  className="flex-1 h-10 px-3 rounded-xl bg-[var(--hp-surface-2)] border border-[var(--hp-border)] text-[13px] text-[var(--hp-text)] outline-none focus:border-[var(--hp-brand)]"
                />
                <PrimaryButton
                  type="button"
                  disabled={savingProfile || nicknameInput.trim().length < 1}
                  onClick={() => void handleSaveProfile()}
                  className="h-10 px-3.5 text-[12.5px] shrink-0"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2]" />
                  <span>저장</span>
                </PrimaryButton>
              </div>

              {profileFeedback && (
                <div
                  className={`text-[12px] px-3 py-2 rounded-lg ${
                    profileFeedback.ok
                      ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                      : "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)]"
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}
            </SurfaceCard>
          )}
        </section>

        {/* 블록 A + B: 내 순위·추격 카드 & 주간 Top 10 리더보드 */}
        <LoungeLeaderboardCard
          selectedLeague={selectedLeague}
          isAuthenticated={snapshot?.isAuthenticated ?? false}
          myProfile={snapshot?.myProfile ?? null}
          myStanding={snapshot?.myStanding ?? null}
          leaderboard={snapshot?.leaderboard ?? []}
          leagueParticipants={snapshot?.leagueParticipants ?? 0}
        />

        {/* 블록 C + D: 오늘의 한 줄 다짐 & 실시간 활동 피드 */}
        <LoungePledgeFeed
          key={snapshot?.myTodayPledge ?? "empty"}
          isAuthenticated={snapshot?.isAuthenticated ?? false}
          logicalDate={snapshot?.logicalDate ?? ""}
          myTodayPledge={snapshot?.myTodayPledge ?? null}
          pledges={snapshot?.pledges ?? []}
          activityFeed={snapshot?.activityFeed ?? []}
          onSubmitPledge={handleSubmitPledge}
          onToggleCheer={handleToggleCheer}
        />

        {/* 점수 규칙 및 경제 불변식 안내 */}
        <SurfaceCard className="p-3.5 space-y-1.5 text-[11.5px] text-[var(--hp-text-3)]">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--hp-text-2)]">
            <ShieldCheck className="w-3.5 h-3.5 stroke-[1.8] text-[var(--hp-brand)]" />
            <span>페이스메이커 점수 · 경제 원칙</span>
          </div>
          <p className="hp-tabular leading-relaxed">
            약점 O/X 졸업 +{LOUNGE_SCORE_WEIGHTS.OX_GRADUATED} · 69단원 회독 +
            {LOUNGE_SCORE_WEIGHTS.ROUND_DONE} · AI 스캔 +{LOUNGE_SCORE_WEIGHTS.PAGE_SCAN} ·
            오늘의 다짐 +{LOUNGE_SCORE_WEIGHTS.DAILY_PLEDGE} (매주 월요일 04:00 KST 초기화)
          </p>
          <p className="leading-relaxed">
            한 줄 다짐 첫 작성 및 3일 연속 스트릭 보너스(+10 PMP)는 기존 일일 300 PMP 상한을
            공유하며, PMC 직접 지급은 지원하지 않습니다.
          </p>
        </SurfaceCard>
      </div>
    </MobileAppShell>
  );
}
