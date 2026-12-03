"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Square,
  Store,
  Trophy,
  Users,
} from "lucide-react";
import { useStudyGroupsStore } from "@/lib/study-groups-store";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { useGlobalUx } from "@/components/mobile/global-ux-provider";
import { getStudySecondsForDate } from "@/lib/study-metrics";
import { formatClockHHMMSS, getMutedSubjectColor } from "@/lib/study-theme";
import {
  StudyConeAvatar,
  getStudyConeStageMeta,
  resolveStudyConeFamily,
} from "@/components/study/group/StudyConeAvatar";
import { StudyGroupCreateWizard } from "@/components/mobile/study-group-create-wizard";
import { FreeStudyConeStoreModal } from "@/components/study-room/FreeStudyConeStoreModal";
import {
  UnifiedRoomSubViews,
  type RoomSubTab,
  type UnifiedSeat,
} from "@/components/study-room/UnifiedRoomSubViews";
import {
  FREE_STUDY_CONE_SYNC_EVENT,
  findFreeStudyConeById,
  isFreeStudyConeUnlocked,
  readEquippedFreeConeId,
  writeEquippedFreeConeId,
  type FreeStudyConeItem,
} from "@/domain/study-room/free-study-cones";

const PEER_CONE_POOL = [
  "auto-evolution",
  "free-cozy-gardener",
  "free-campfire-owl",
  "CLASSIC_FLAME",
  "FIRE_OWL",
  "BLUE_DRAGON",
  "LUCKY_CAT",
  "GOLD_LION",
] as const;

export function UnifiedGroupStudyRoom() {
  const {
    joinedRooms, rooms, activeRoomId, profilesByRoomId, setActiveRoomId,
    createAndJoinRoom, joinRoomWithProfile, updateRoomProfile, addGroupChat,
  } = useStudyGroupsStore();
  const { isLoggedIn, profile } = useStudyAuth();
  const { todayISO, subjects, studySessions } = useStudyCurriculum();
  const {
    quickTimer, startQuickTimer, openTimerOverlay, toggleQuickTimerPause, stopAndSaveQuickTimer,
  } = useGlobalUx();

  const [subTab, setSubTab] = useState<RoomSubTab>("seats");
  const [rankPeriod, setRankPeriod] = useState<"day" | "week">("day");
  const [isAddView, setIsAddView] = useState(false);
  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const [equippedConeId, setEquippedConeId] = useState<string>("auto-evolution");
  const [ambientTick, setAmbientTick] = useState(0);
  const [chatDraft, setChatDraft] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [wizardState, setWizardState] = useState<{
    open: boolean;
    mode: "create" | "join" | "profile";
    studyType: "general" | "cam";
    targetRoomId?: string;
  }>({ open: false, mode: "create", studyType: "general" });

  useEffect(() => {
    setEquippedConeId(readEquippedFreeConeId());
    const syncCone = () => setEquippedConeId(readEquippedFreeConeId());
    window.addEventListener(FREE_STUDY_CONE_SYNC_EVENT, syncCone);
    return () => window.removeEventListener(FREE_STUDY_CONE_SYNC_EVENT, syncCone);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setAmbientTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  const roomList = useMemo(
    () => (joinedRooms.length > 0 ? joinedRooms : rooms.slice(0, 2)),
    [joinedRooms, rooms]
  );
  const currentRoomIdx = useMemo(() => {
    const idx = roomList.findIndex((r) => r.id === activeRoomId);
    return idx >= 0 ? idx : 0;
  }, [roomList, activeRoomId]);
  const activeRoom = !isAddView ? roomList[currentRoomIdx] || roomList[0] || null : null;

  const baseTodaySeconds = useMemo(
    () => getStudySecondsForDate(studySessions, todayISO),
    [studySessions, todayISO]
  );
  const liveMyTodaySeconds =
    baseTodaySeconds + (quickTimer.active ? quickTimer.elapsedSeconds : 0);

  const defaultNickname = isLoggedIn ? profile.displayName || "나" : "나";
  const myRoomNickname =
    (activeRoom && profilesByRoomId[activeRoom.id]?.nickname) || defaultNickname;
  const equippedConeSpec = useMemo(() => findFreeStudyConeById(equippedConeId), [equippedConeId]);
  const myConeStage = useMemo(
    () => getStudyConeStageMeta(liveMyTodaySeconds),
    [liveMyTodaySeconds]
  );

  const seats = useMemo<UnifiedSeat[]>(() => {
    if (!activeRoom) return [];
    const meRaw = {
      id: "me",
      nickname: myRoomNickname,
      subject: quickTimer.active ? quickTimer.subjectTitle : "대기 중",
      color: quickTimer.active ? quickTimer.subjectColor : "#2FA87E",
      coneFamily: resolveStudyConeFamily(equippedConeId, "me"),
      coneId: equippedConeId,
      todaySeconds: liveMyTodaySeconds,
      weeklySeconds: [Math.max(3600, liveMyTodaySeconds), Math.max(5400, liveMyTodaySeconds), liveMyTodaySeconds, 0, 0, 0, 0],
      isStudying: quickTimer.active && !quickTimer.paused,
      isMe: true,
    };

    const othersRaw = (activeRoom.members || [])
      .filter((m) => !m.isMe)
      .slice(0, 11)
      .map((m, idx) => ({
        id: m.id,
        nickname: m.nickname,
        subject: m.subject || "자습",
        color: getMutedSubjectColor(m.subject || "", undefined, idx + 1),
        coneFamily: resolveStudyConeFamily(m.emoji, m.id),
        coneId: PEER_CONE_POOL[idx % PEER_CONE_POOL.length],
        todaySeconds: m.todaySeconds + (m.isStudying ? ambientTick : 0),
        weeklySeconds: m.weeklySeconds,
        isStudying: m.isStudying,
        isMe: false,
      }));

    return [meRaw, ...othersRaw]
      .sort((a, b) => {
        if (b.todaySeconds !== a.todaySeconds) return b.todaySeconds - a.todaySeconds;
        if (a.isStudying !== b.isStudying) return a.isStudying ? -1 : 1;
        return a.isMe ? -1 : 1;
      })
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [activeRoom, ambientTick, equippedConeId, liveMyTodaySeconds, myRoomNickname, quickTimer]);

  const rankedByPeriod = useMemo(() => {
    return [...seats].sort((a, b) => {
      const aVal =
        rankPeriod === "day" ? a.todaySeconds : a.weeklySeconds.reduce((s, v) => s + v, 0);
      const bVal =
        rankPeriod === "day" ? b.todaySeconds : b.weeklySeconds.reduce((s, v) => s + v, 0);
      return bVal - aVal;
    });
  }, [seats, rankPeriod]);

  const maxPeriodSeconds = useMemo(() => {
    const first = rankedByPeriod[0];
    if (!first) return 1;
    return Math.max(
      1,
      rankPeriod === "day" ? first.todaySeconds : first.weeklySeconds.reduce((s, v) => s + v, 0)
    );
  }, [rankedByPeriod, rankPeriod]);

  const myRank = seats.find((s) => s.isMe)?.rank || 1;
  const studyingCount = seats.filter((s) => s.isStudying).length;

  const wizardTargetRoom = useMemo(
    () =>
      wizardState.targetRoomId
        ? rooms.find((r) => r.id === wizardState.targetRoomId)
        : activeRoom || undefined,
    [rooms, wizardState.targetRoomId, activeRoom]
  );

  const handleEquipCone = (item: FreeStudyConeItem) => {
    if (!isFreeStudyConeUnlocked(item, liveMyTodaySeconds)) {
      const remainMin = Math.max(1, Math.ceil((item.unlockFocusSeconds - liveMyTodaySeconds) / 60));
      setToastMsg(`오늘 ${remainMin}분 더 집중하면 무료 해금됩니다.`);
      return;
    }
    writeEquippedFreeConeId(item.id);
    setEquippedConeId(item.id);
    if (activeRoom) updateRoomProfile(activeRoom.id, { nickname: myRoomNickname, coneEmoji: item.id });
    setIsStoreOpen(false);
    setToastMsg(`"${item.name}" 장착 완료`);
  };

  const handleStartStudyHere = () => {
    if (quickTimer.active) { openTimerOverlay(); return; }
    const firstSubj = subjects[0];
    const firstTopic = firstSubj?.units[0]?.topics[0];
    startQuickTimer({
      id: firstTopic?.id || firstSubj?.id || "room-study", subjectId: firstSubj?.id, topicId: firstTopic?.id,
      subjectTitle: firstSubj?.shortTitle || firstSubj?.title || "집중 학습",
      subjectColor: firstSubj?.color, title: firstTopic?.title || firstSubj?.title || "집중 학습",
    });
  };

  const handleSendChat = () => {
    const clean = chatDraft.trim();
    if (!clean || !activeRoom) return;
    addGroupChat(activeRoom.id, {
      id: `chat-${Date.now()}`, sender: myRoomNickname, emoji: equippedConeId,
      text: clean, timeLabel: new Date().toTimeString().slice(0, 5), isMe: true,
    });
    setChatDraft("");
  };

  const stepRoom = (delta: -1 | 1) => {
    setIsAddView(false);
    if (roomList.length === 0) return;
    const nextIdx = (currentRoomIdx + delta + roomList.length) % roomList.length;
    setActiveRoomId(roomList[nextIdx].id);
  };

  return (
    <div className="px-4 pt-3 pb-6 space-y-3">
      {/* 1. 가입 방 스위처 + 방 추가 + 12종 무료 콘 상점 */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
          {roomList.map((room) => {
            const selected = !isAddView && activeRoom?.id === room.id;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => {
                  setIsAddView(false);
                  setActiveRoomId(room.id);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border shrink-0 transition ${
                  selected
                    ? "hp-cta-brand border-transparent"
                    : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                }`}
              >
                {room.title}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsAddView((v) => !v)}
            className={`px-2 py-1.5 rounded-xl text-xs font-semibold border shrink-0 inline-flex items-center gap-0.5 transition ${
              isAddView
                ? "bg-[var(--hp-surface-2)] border-[var(--hp-border-strong)] text-[var(--hp-text)]"
                : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)]"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>방</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsStoreOpen(true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-[var(--hp-brand-border)] bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] inline-flex items-center gap-1 shrink-0 transition"
        >
          <Store className="w-3.5 h-3.5" />
          <span>콘 상점</span>
        </button>
      </div>

      {/* 2. 전역 타이머 연동 + 내 스터디콘 1줄 카드 */}
      <section className="rounded-2xl hp-hero-card border border-[var(--hp-border-strong)] p-3.5">
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setIsStoreOpen(true)}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <StudyConeAvatar
              family={resolveStudyConeFamily(equippedConeId, "me")}
              coneId={equippedConeId}
              seconds={liveMyTodaySeconds}
              isStudying={quickTimer.active && !quickTimer.paused}
              size={44}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--hp-text)] truncate">
                {myRoomNickname} · {equippedConeSpec.name.replace(" (추천)", "")}
              </div>
              <div className="text-[11px] hp-tabular text-[var(--hp-text-2)] flex items-center gap-1.5 mt-0.5">
                <span>오늘 {formatClockHHMMSS(liveMyTodaySeconds)}</span>
                <span>·</span>
                <span className="text-[var(--hp-brand)] font-semibold">
                  {myConeStage.hourLabel} ({myRank}위)
                </span>
              </div>
            </div>
          </button>

          {quickTimer.active ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleQuickTimerPause}
                className="w-8 h-8 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] flex items-center justify-center"
                aria-label={quickTimer.paused ? "재개" : "일시정지"}
              >
                {quickTimer.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={openTimerOverlay}
                className="h-8 px-2.5 rounded-lg hp-cta-brand text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Maximize2 className="w-3 h-3" />
                <span>집중방</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = stopAndSaveQuickTimer();
                  setToastMsg(res.savedSeconds >= 5 ? "순공 기록 완료" : "타이머 종료");
                }}
                className="w-8 h-8 rounded-lg border border-rose-500/40 text-[var(--hp-danger)] flex items-center justify-center"
                aria-label="타이머 종료"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartStudyHere}
              className="h-9 px-3 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>집중 시작</span>
            </button>
          )}
        </div>
      </section>

      {toastMsg && (
        <div className="px-3 py-2 rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] text-xs font-semibold text-[var(--hp-brand)] text-center">
          {toastMsg}
        </div>
      )}

      {isAddView || !activeRoom ? (
        <section className="space-y-3">
          <div className="p-4 rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] space-y-3 text-center">
            <div className="text-sm font-bold">새 스터디방 만들기</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWizardState({ open: true, mode: "create", studyType: "general" })}
                className="h-10 rounded-xl hp-cta-brand text-xs font-bold"
              >
                + 일반 스터디 개설
              </button>
              <button
                type="button"
                onClick={() => setWizardState({ open: true, mode: "create", studyType: "cam" })}
                className="h-10 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] text-xs font-semibold"
              >
                + 캠 스터디 개설
              </button>
            </div>
          </div>

          {rooms.filter((r) => !roomList.some((jr) => jr.id === r.id)).length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[var(--hp-text-3)] px-1">
                공개 스터디방 바로 참여
              </div>
              {rooms
                .filter((r) => !roomList.some((jr) => jr.id === r.id))
                .slice(0, 5)
                .map((room) => (
                  <div
                    key={room.id}
                    className="p-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{room.title}</div>
                      <div className="text-[11px] text-[var(--hp-text-3)] hp-tabular mt-0.5">
                        목표 {room.goalHours}h · {room.memberCount}/{room.capacity}명 · 출석{" "}
                        {room.attendancePct}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardState({ open: true, mode: "join", studyType: room.studyType, targetRoomId: room.id })}
                      className="px-3 py-1.5 rounded-lg hp-cta-brand text-[11px] font-bold shrink-0"
                    >
                      참여
                    </button>
                  </div>
                ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => stepRoom(-1)}
                className="w-7 h-7 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-center text-[var(--hp-text-2)]"
                aria-label="이전 방"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{activeRoom.title}</div>
                <div className="text-[10.5px] hp-tabular text-[var(--hp-text-3)]">
                  집중 {studyingCount}/{seats.length} · 목표 {activeRoom.goalHours}h
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => stepRoom(1)}
              className="w-7 h-7 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] flex items-center justify-center text-[var(--hp-text-2)]"
              aria-label="다음 방"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[11px]">
            {(
              [
                { id: "seats", label: "좌석", icon: Users },
                { id: "rank", label: "순위", icon: Trophy },
                { id: "attendance", label: "출석부", icon: CalendarDays },
                { id: "chat", label: "대화", icon: MessageSquare },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition ${
                    active
                      ? "hp-cta-brand font-bold"
                      : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <UnifiedRoomSubViews
            subTab={subTab}
            seats={seats}
            rankedByPeriod={rankedByPeriod}
            maxPeriodSeconds={maxPeriodSeconds}
            rankPeriod={rankPeriod}
            myRank={myRank}
            chats={activeRoom.chats}
            chatDraft={chatDraft}
            onChangeRankPeriod={setRankPeriod}
            onChangeChatDraft={setChatDraft}
            onSendChat={handleSendChat}
            onOpenConeStore={() => setIsStoreOpen(true)}
          />
        </section>
      )}

      <FreeStudyConeStoreModal
        open={isStoreOpen}
        equippedConeId={equippedConeId}
        todayFocusSeconds={liveMyTodaySeconds}
        onEquipCone={handleEquipCone}
        onClose={() => setIsStoreOpen(false)}
      />

      <StudyGroupCreateWizard
        isOpen={wizardState.open}
        mode={wizardState.mode}
        initialStudyType={wizardState.studyType}
        targetRoomTitle={wizardTargetRoom?.title}
        targetRoomNicknameRule={wizardTargetRoom?.nicknameRule}
        targetRoomPassword={wizardTargetRoom?.password}
        defaultNickname={myRoomNickname}
        defaultConeEmoji={equippedConeId}
        myTodaySeconds={liveMyTodaySeconds}
        onClose={() => setWizardState((prev) => ({ ...prev, open: false }))}
        onCreateComplete={(input) => {
          createAndJoinRoom(input);
          setIsAddView(false);
          setSubTab("seats");
          setWizardState((prev) => ({ ...prev, open: false }));
          setToastMsg(`"${input.title}" 개설 완료`);
        }}
        onProfileComplete={(prof) => {
          const targetId = wizardState.targetRoomId || activeRoom?.id;
          if (targetId) {
            if (wizardState.mode === "join") joinRoomWithProfile(targetId, prof);
            else updateRoomProfile(targetId, prof);
          }
          setIsAddView(false);
          setSubTab("seats");
          setWizardState((prev) => ({ ...prev, open: false }));
        }}
      />
    </div>
  );
}
