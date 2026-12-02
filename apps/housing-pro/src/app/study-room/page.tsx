"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Store } from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import {
  IsometricStudyRoomStage,
  type StudyRoomPeer,
} from "@/components/study-room/IsometricStudyRoomStage";
import { StudyConeEvolutionCard } from "@/components/study-room/StudyConeEvolutionCard";
import { StudyRoomNeighborsGrid } from "@/components/study-room/StudyRoomNeighborsGrid";
import { FreeStudyConeStoreModal } from "@/components/study-room/FreeStudyConeStoreModal";
import {
  DewGuestbookPanel,
  PostFocusReflectionModal,
  StudyTimerControlCard,
  type StudyFocusPlanOption,
} from "@/components/study-room/StudyRoomPanels";
import { useProGarden } from "@/lib/pro-garden-store";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { createClient } from "@/lib/supabase/client";
import { StudyAmbientAudioEngine, type AmbientSoundTrack } from "@/lib/study-ambient-audio";
import { STUDY_ROOM_CATALOG, type StudyRoomDewNote, type StudyRoomType } from "@/domain/garden/types";
import type { StudyConeStageLevel } from "@/domain/study-room/study-cone-evolution";
import {
  FREE_STUDY_CONE_STORAGE_KEY,
  STUDY_ROOM_SOCRATIC_QUESTIONS,
  isFreeStudyConeUnlocked,
  resolveEquippedFreeConeProgress,
  type FreeStudyConeItem,
} from "@/domain/study-room/free-study-cones";
import {
  buildMergedRoomCompanions,
  computeStudyRoomLeaderboard,
  type StudyRoomCompanion,
} from "@/domain/study-room/room-companions";
import {
  listStudyRoomDewNotesAction,
  postStudyRoomDewNoteAction,
  recordStudyRoomSessionAction,
} from "@/app/actions/study-room.actions";
import { getStudySecondsForDate } from "@/lib/study-metrics";
import { isCellHarvested } from "@/domain/garden/garden-rules";

interface PresenceEntry {
  nickname?: string;
  status?: StudyRoomPeer["status"];
  subjectLabel?: string;
  coneLevel?: StudyConeStageLevel;
  focusSeconds?: number;
}

function StudyRoomContent() {
  const searchParams = useSearchParams();
  const cellParam = searchParams.get("cell");
  const { profile } = useStudyAuth();
  const { todayISO, activeTree, dailyField, harvestCell, saveFruitReflection } = useProGarden();
  const { subjects, todos, studySessions, roundsByTopic, recordFocusSession, toggleTodo } =
    useStudyCurriculum();

  const [roomType, setRoomType] = useState<StudyRoomType>("SAME_TREE");
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(() => {
    const parsed = cellParam ? Number(cellParam) : NaN;
    return Number.isInteger(parsed) && parsed >= 0 ? `cell-${parsed}` : null;
  });
  const [isRunning, setIsRunning] = useState(false);
  const [isResting, setIsResting] = useState(false);
  const [focusModeMin, setFocusModeMin] = useState<0 | 25 | 50>(25);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ambientTickSec, setAmbientTickSec] = useState(0);
  const [previewConeLevel, setPreviewConeLevel] = useState<StudyConeStageLevel | null>(null);
  const [equippedConeId, setEquippedConeId] = useState<string>("auto-evolution");
  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const [bgmTrack, setBgmTrack] = useState<AmbientSoundTrack>("none");
  const [realtimePeers, setRealtimePeers] = useState<StudyRoomCompanion[]>([]);
  const [fireflyBurstKey, setFireflyBurstKey] = useState(0);
  const [firefliesSent, setFirefliesSent] = useState(0);
  const [roomToast, setRoomToast] = useState<string | null>(null);
  const [dewNotes, setDewNotes] = useState<StudyRoomDewNote[]>([]);
  const [dewInput, setDewInput] = useState("");
  const [showReflectionModal, setShowReflectionModal] = useState(false);
  const [reflectionAnswer, setReflectionAnswer] = useState("");
  const [reflectionTags, setReflectionTags] = useState("핵심개념, 몰입");
  const [lastSessionId, setLastSessionId] = useState<string | null>(null);
  const [lastFocusedMinutes, setLastFocusedMinutes] = useState(0);

  const audioRef = useRef<StudyAmbientAudioEngine | null>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const prevConeLevelRef = useRef<number>(1);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(FREE_STUDY_CONE_STORAGE_KEY);
    if (saved) setEquippedConeId(saved);
  }, []);

  const activeRoom = useMemo(
    () => STUDY_ROOM_CATALOG.find((r) => r.roomType === roomType) ?? STUDY_ROOM_CATALOG[0],
    [roomType]
  );
  const myNickname = profile.displayName || "파워J 수험생";
  const myStatus: StudyRoomCompanion["status"] = isRunning
    ? isResting
      ? "resting"
      : "focusing"
    : elapsedSec >= 60
      ? "achieved"
      : "resting";

  const planOptions = useMemo<StudyFocusPlanOption[]>(() => {
    const todoOpts: StudyFocusPlanOption[] = todos
      .filter((t) => t.dueDate === todayISO)
      .map((t) => ({
        id: `todo-${t.id}`,
        kind: "todo",
        title: t.title,
        badge: t.subjectTitle ? `플래너 · ${t.subjectTitle}` : "오늘 플래너",
        color: t.subjectColor || "#10B981",
        completed: t.completed,
        todoId: t.id,
        subjectId: t.subjectId,
        subjectTitle: t.subjectTitle,
      }));
    const cellOpts: StudyFocusPlanOption[] = dailyField.cells
      .filter((c) => c.status !== "EMPTY")
      .map((c) => ({
        id: `cell-${c.index}`,
        kind: "cell",
        title: c.title,
        badge: c.cellType === "WEED_REVIEW" ? `정원 ${c.index + 1}칸 · 잡초복습` : `정원 ${c.index + 1}칸`,
        color: c.cellType === "WEED_REVIEW" ? "#F97316" : "#34D399",
        completed: isCellHarvested(c),
        cellIndex: c.index,
      }));
    return [...todoOpts, ...cellOpts];
  }, [dailyField.cells, todayISO, todos]);

  const selectedPlan = useMemo(
    () => planOptions.find((p) => p.id === selectedPlanId) ?? null,
    [planOptions, selectedPlanId]
  );
  const socraticQuestion = useMemo(
    () => STUDY_ROOM_SOCRATIC_QUESTIONS[new Date().getDate() % STUDY_ROOM_SOCRATIC_QUESTIONS.length],
    []
  );
  const todayBaseSeconds = useMemo(
    () => getStudySecondsForDate(studySessions, todayISO),
    [studySessions, todayISO]
  );
  const effectiveConeSeconds = todayBaseSeconds + elapsedSec;
  const coneProgress = useMemo(
    () =>
      resolveEquippedFreeConeProgress({
        effectiveSeconds: effectiveConeSeconds,
        equippedConeId,
        previewLevel: previewConeLevel,
      }),
    [effectiveConeSeconds, equippedConeId, previewConeLevel]
  );

  useEffect(() => {
    const id = window.setInterval(() => setAmbientTickSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const myTodayRounds = useMemo(() => {
    let todayDone = 0;
    for (const recs of Object.values(roundsByTopic || {})) {
      for (const r of recs) {
        if (r.status === "done" && r.dateISO === todayISO) todayDone += 1;
      }
    }
    return Math.max(todayDone, dailyField.cells.filter(isCellHarvested).length);
  }, [dailyField.cells, roundsByTopic, todayISO]);

  useEffect(() => {
    if (!roomToast) return;
    const id = window.setTimeout(() => setRoomToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [roomToast]);

  const mergedCompanions = useMemo<StudyRoomCompanion[]>(() => {
    const myCompanion: StudyRoomCompanion = {
      id: profile.userId || "me", nickname: myNickname, handle: "me",
      regionLabel: "나의 동네", status: myStatus,
      subjectLabel: selectedPlan?.title || activeTree.title,
      baseFocusSeconds: effectiveConeSeconds, todayRounds: myTodayRounds,
      coneLevel: coneProgress.current.level, isLiveRealtime: true, isMe: true,
    };
    return buildMergedRoomCompanions({ roomType: activeRoom.roomType, realtimePeers, myCompanion });
  }, [
    activeRoom.roomType, activeTree.title, coneProgress.current.level, effectiveConeSeconds,
    myNickname, myStatus, myTodayRounds, profile.userId, realtimePeers, selectedPlan?.title,
  ]);

  const myLiveRank = useMemo(
    () =>
      computeStudyRoomLeaderboard({
        companions: mergedCompanions,
        tickOffsetSeconds: ambientTickSec,
        sortBy: "focus",
      }).myRank,
    [ambientTickSec, mergedCompanions]
  );

  useEffect(() => {
    if (previewConeLevel !== null) return;
    const curLv = coneProgress.current.level;
    if (curLv > prevConeLevelRef.current && elapsedSec > 0) {
      setFireflyBurstKey((k) => k + 1);
      setRoomToast(`스터디콘 진화! Lv.${curLv} "${coneProgress.current.title}" 달성`);
    }
    prevConeLevelRef.current = curLv;
  }, [coneProgress.current.level, coneProgress.current.title, elapsedSec, previewConeLevel]);

  useEffect(() => {
    if (!isRunning || isResting) return;
    const id = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRunning, isResting]);

  useEffect(() => {
    if (!audioRef.current) audioRef.current = new StudyAmbientAudioEngine();
    audioRef.current.play(bgmTrack, 0.5);
    return () => {
      audioRef.current?.stop();
    };
  }, [bgmTrack]);

  useEffect(() => {
    if (activeRoom.roomType === "SOLO") {
      setRealtimePeers([]);
      return;
    }
    const supabase = createClient();
    const presenceKey = profile.userId || `guest-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase.channel(`pro-study-room:${activeRoom.roomId}`, {
      config: { presence: { key: presenceKey } },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, PresenceEntry[]>;
        const list: StudyRoomCompanion[] = [];
        for (const [key, entries] of Object.entries(state)) {
          const latest = entries[entries.length - 1];
          if (!latest) continue;
          list.push({
            id: key, nickname: latest.nickname || "이웃", handle: key.slice(0, 8),
            regionLabel: "실시간 동행", status: latest.status || "focusing",
            subjectLabel: latest.subjectLabel || "집중 중",
            baseFocusSeconds: latest.focusSeconds ?? 600, todayRounds: 2,
            coneLevel: latest.coneLevel ?? 2, isLiveRealtime: true, isMe: key === presenceKey,
          });
        }
        setRealtimePeers(list);
      })
      .on("broadcast", { event: "firefly" }, (payload: { payload?: { from?: string } }) => {
        setFireflyBurstKey((k) => k + 1);
        setRoomToast(`${String(payload.payload?.from || "이웃")}님이 반딧불이 응원을 보냈습니다.`);
      })
      .subscribe((status: string) => {
        if (status === "SUBSCRIBED") {
          void channel.track({
            nickname: myNickname, status: myStatus,
            subjectLabel: selectedPlan?.title || activeTree.title,
            coneLevel: coneProgress.current.level, focusSeconds: effectiveConeSeconds,
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [
    activeRoom.roomId, activeRoom.roomType, activeTree.title, coneProgress.current.level,
    effectiveConeSeconds, myNickname, myStatus, profile.userId, selectedPlan?.title,
  ]);

  useEffect(() => {
    let cancelled = false;
    void listStudyRoomDewNotesAction(activeRoom.roomId, todayISO).then((notes) => {
      if (!cancelled) setDewNotes(notes);
    });
    return () => {
      cancelled = true;
    };
  }, [activeRoom.roomId, todayISO]);

  const handleEquipFreeCone = (item: FreeStudyConeItem) => {
    const unlocked = isFreeStudyConeUnlocked(item, effectiveConeSeconds);
    if (!unlocked && item.linkedStageLevel) {
      setPreviewConeLevel(item.linkedStageLevel);
      setIsStoreOpen(false);
      const remainMin = Math.max(1, Math.ceil((item.unlockFocusSeconds - effectiveConeSeconds) / 60));
      setRoomToast(`"${item.name}" 미리보기 중 · 오늘 ${remainMin}분 더 집중하면 무료 해금!`);
      return;
    }
    setPreviewConeLevel(null);
    setEquippedConeId(item.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(FREE_STUDY_CONE_STORAGE_KEY, item.id);
    }
    setIsStoreOpen(false);
    setRoomToast(`무료 스터디콘 "${item.name}"을 장착했습니다.`);
  };

  const emitFirefly = (targetLabel?: string) => {
    setFireflyBurstKey((k) => k + 1);
    setFirefliesSent((c) => c + 1);
    void channelRef.current?.send({ type: "broadcast", event: "firefly", payload: { from: myNickname } });
    setRoomToast(
      targetLabel ? `${targetLabel}님에게 반딧불이 응원을 보냈습니다.` : "서재에 반딧불이 응원을 띄웠습니다."
    );
  };

  const handleTogglePlanDone = (opt: StudyFocusPlanOption) => {
    if (opt.kind === "todo" && opt.todoId) {
      toggleTodo(opt.todoId);
      if (!opt.completed) {
        const nextCell = dailyField.cells.findIndex((c) => c.status === "PLANTED");
        if (nextCell !== -1) void harvestCell(nextCell);
      }
    } else if (opt.kind === "cell" && typeof opt.cellIndex === "number" && !opt.completed) {
      void harvestCell(opt.cellIndex);
    }
  };

  const handleFinishSession = async () => {
    const savedSec = elapsedSec;
    setIsRunning(false);
    setIsResting(false);
    setBgmTrack("none");
    setLastFocusedMinutes(Math.max(1, Math.round(savedSec / 60)));

    if (savedSec >= 5) {
      const matchedSubject =
        (selectedPlan?.subjectId ? subjects.find((s) => s.id === selectedPlan.subjectId) : undefined) ||
        subjects[0];
      recordFocusSession({
        subjectId: matchedSubject?.id || "study-room-focus",
        subjectTitle: selectedPlan?.subjectTitle || matchedSubject?.shortTitle || activeRoom.title,
        subjectColor: selectedPlan?.color || matchedSubject?.color || "#F59E0B",
        title: selectedPlan?.title || `${activeRoom.title} 집중`,
        seconds: savedSec,
        todoId: selectedPlan?.todoId,
        startedAtMs: Date.now() - savedSec * 1000,
      });

      const res = await recordStudyRoomSessionAction({
        roomId: activeRoom.roomId, roomType: activeRoom.roomType,
        targetCellIndex: selectedPlan?.cellIndex ?? null,
        durationSeconds: savedSec, bgmTrackId: bgmTrack, firefliesSent,
      });
      setLastSessionId(res.sessionId ?? null);
    }

    setElapsedSec(0);
    setShowReflectionModal(true);
  };

  const handleSaveReflection = async (alsoCompletePlan: boolean) => {
    if (reflectionAnswer.trim().length > 0) {
      const tags = reflectionTags.split(",").map((t) => t.trim()).filter(Boolean);
      await saveFruitReflection({
        unitTitle: selectedPlan?.title || activeTree.title,
        aiPromptQuestion: socraticQuestion, userReflection: reflectionAnswer,
        tags: tags.length > 0 ? tags : ["몰입회고"], grade: "GOLDEN",
        focusMinutes: lastFocusedMinutes, focusSessionId: lastSessionId,
      });
    }
    if (alsoCompletePlan && selectedPlan && !selectedPlan.completed) handleTogglePlanDone(selectedPlan);
    setReflectionAnswer("");
    setShowReflectionModal(false);
    setRoomToast("학습 회고가 아카이브에 저장되었습니다.");
  };

  const handlePostDewNote = async () => {
    if (!dewInput.trim()) return;
    const res = await postStudyRoomDewNoteAction({
      roomId: activeRoom.roomId, logicalDate: todayISO,
      authorNickname: myNickname, message: dewInput.trim(),
    });
    if (res.success && res.note) {
      setDewNotes((prev) => [res.note!, ...prev]);
      setDewInput("");
      setRoomToast("이슬 방명록에 한 줄을 남겼습니다.");
    } else if (res.error) setRoomToast(res.error);
  };

  const isDeepFocus = isRunning && !isResting;
  const focusProgressPct =
    focusModeMin > 0
      ? Math.min(100, Math.round((elapsedSec / (focusModeMin * 60)) * 100))
      : Math.min(100, Math.round((elapsedSec / 3600) * 100));

  return (
    <MobileAppShell>
      <div className="px-3.5 pt-3 pb-6 space-y-3.5">
        {/* 룸 스위처 + 무료 스터디콘 상점 퀵 버튼 */}
        <div
          className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 transition-opacity duration-500 ${
            isDeepFocus ? "opacity-45 hover:opacity-100" : "opacity-100"
          }`}
        >
          {STUDY_ROOM_CATALOG.map((room) => (
            <button
              key={room.roomId}
              type="button"
              onClick={() => setRoomType(room.roomType)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 transition ${
                roomType === room.roomType
                  ? "bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)]"
                  : "bg-[var(--hp-surface)] text-[var(--hp-text-2)] border-[var(--hp-border)] hover:text-[var(--hp-text)]"
              }`}
            >
              {room.title}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setIsStoreOpen(true)}
            className="ml-auto px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-emerald-500/40 bg-emerald-500/12 text-[var(--hp-success)] hover:bg-emerald-500/20 inline-flex items-center gap-1 shrink-0 transition"
          >
            <Store className="w-3.5 h-3.5" />
            <span>콘 상점</span>
          </button>
        </div>

        <IsometricStudyRoomStage
          room={activeRoom}
          peers={mergedCompanions}
          myStatus={myStatus}
          myNickname={myNickname}
          myFocusMinutes={Math.floor(effectiveConeSeconds / 60)}
          myRank={myLiveRank}
          coneProgress={coneProgress}
          fireflyBurstKey={fireflyBurstKey}
          onSendFirefly={(peer) => emitFirefly(peer.nickname)}
          onEmitAmbientFirefly={() => emitFirefly()}
        />

        {roomToast && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3 py-2 text-xs text-[var(--hp-warn)] font-medium flex items-center justify-between gap-2">
            <span>{roomToast}</span>
            <button type="button" onClick={() => setRoomToast(null)} className="text-[11px] shrink-0">
              닫기
            </button>
          </div>
        )}

        <StudyTimerControlCard
          planOptions={planOptions}
          selectedPlanId={selectedPlanId}
          fallbackTitle={activeTree.title}
          elapsedSec={elapsedSec}
          focusModeMin={focusModeMin}
          focusProgressPct={focusProgressPct}
          isRunning={isRunning}
          isResting={isResting}
          isDeepFocus={isDeepFocus}
          bgmTrack={bgmTrack}
          onSelectPlan={setSelectedPlanId}
          onTogglePlanDone={handleTogglePlanDone}
          onSelectMode={setFocusModeMin}
          onStart={() => {
            setPreviewConeLevel(null);
            setIsRunning(true);
            setIsResting(false);
          }}
          onToggleRest={() => setIsResting((r) => !r)}
          onFinish={() => void handleFinishSession()}
          onSelectBgm={setBgmTrack}
        />

        {activeRoom.roomType !== "SOLO" && (
          <StudyRoomNeighborsGrid
            companions={mergedCompanions}
            tickOffsetSeconds={ambientTickSec}
            onSendFirefly={(peer) => emitFirefly(peer.nickname)}
          />
        )}

        <StudyConeEvolutionCard
          progress={coneProgress}
          isFocusing={isDeepFocus}
          previewLevel={previewConeLevel}
          onSelectPreview={setPreviewConeLevel}
          onOpenStore={() => setIsStoreOpen(true)}
        />

        <div className={`transition-opacity duration-500 ${isDeepFocus ? "opacity-40 hover:opacity-100" : "opacity-100"}`}>
          <DewGuestbookPanel
            notes={dewNotes}
            inputValue={dewInput}
            onChangeInput={setDewInput}
            onSubmit={() => void handlePostDewNote()}
          />
        </div>

        <FreeStudyConeStoreModal
          open={isStoreOpen}
          equippedConeId={equippedConeId}
          todayFocusSeconds={effectiveConeSeconds}
          onEquipCone={handleEquipFreeCone}
          onClose={() => setIsStoreOpen(false)}
        />

        <PostFocusReflectionModal
          open={showReflectionModal}
          focusedMinutes={lastFocusedMinutes}
          question={socraticQuestion}
          answer={reflectionAnswer}
          tags={reflectionTags}
          hasTargetCell={Boolean(selectedPlan && !selectedPlan.completed)}
          onChangeAnswer={setReflectionAnswer}
          onChangeTags={setReflectionTags}
          onSave={(alsoComplete) => void handleSaveReflection(alsoComplete)}
          onClose={() => setShowReflectionModal(false)}
        />
      </div>
    </MobileAppShell>
  );
}

export default function StudyRoomPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-center">스터디룸을 여는 중...</div>}>
      <StudyRoomContent />
    </Suspense>
  );
}
