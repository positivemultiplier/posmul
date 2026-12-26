"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  KeyRound,
  LogIn,
  MapPin,
  PlusCircle,
  Radio,
  Users,
  X,
} from "lucide-react";
import type { PlayerEntity, PrivateRoomEntity } from "@/domain/entities/game-models";
import { getSeasonFactionSpec, getSeasonRoleSpec } from "@/domain/services/season-macro-policy";
import { soundEngine } from "../assets/sound-engine";

interface MultiplayerRoomModalProps {
  readonly open: boolean;
  readonly isAuthenticated: boolean;
  readonly isGuestPreview: boolean;
  readonly myPlayer: PlayerEntity | null;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly currentRoom: PrivateRoomEntity | null;
  readonly isPending: boolean;
  readonly onCreateRoom: (name: string) => void;
  readonly onJoinRoom: (code: string) => void;
  readonly onLeaveRoom: () => void;
  readonly onOpenAuth: () => void;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

const ONLINE_WINDOW_MS = 90_000; // 최근 90초 이내 활동이면 온라인

const TWO_BROWSER_GUIDE_STEPS: ReadonlyArray<{
  readonly step: number;
  readonly title: string;
  readonly detail: string;
}> = [
  {
    step: 1,
    title: "두 브라우저(일반 창 + 시크릿 창)에서 입장 코드 통과",
    detail: "크롬 일반 창과 시크릿 창(또는 다른 브라우저)에서 https://game.posmul.com 에 접속해 입장 코드를 입력합니다.",
  },
  {
    step: 2,
    title: "각 창에서 상단 [로그인] 버튼으로 서로 다른 PosMul 계정 로그인",
    detail: "상단 자원바 우측의 [🔑 로그인] 버튼을 눌러 계정 A와 계정 B로 각각 로그인합니다. 로그인 즉시 실시즌(1x 고정)으로 전환됩니다.",
  },
  {
    step: 3,
    title: "군주명 · 세력 · 역할 · 무장 원스톱 선택 → 비중복 스폰",
    detail: "첫 참전 시 군주명과 세력(위/촉/오)·역할·무장을 고르면 서버가 두 주성을 6칸 이상 떨어뜨려 자동 배정하고 지도로 진입시킵니다.",
  },
  {
    step: 4,
    title: "비공개 전장방 개설 및 6자리 방 코드 공유",
    detail: "방장이 [멀티방] → [비공개 전장방 만들기]를 눌러 발급된 6자리 코드를 공유하면 동료 군주가 [방 코드 참가]로 바로 합류합니다.",
  },
  {
    step: 5,
    title: "참가자 목록에서 온라인 상태 확인 및 상대 본성 좌표 이동",
    detail: "양쪽 참가자 목록에 🟢 온라인 표시가 뜨며, [위치 보기]를 누르면 상대 주성·막사·세력색·병력 규모를 지도에서 바로 볼 수 있습니다.",
  },
  {
    step: 6,
    title: "행군 · 요격 · 점령 · 공유 도로 · 동맹 채팅 1회씩 교차 확인",
    detail: "계정 A가 출진하면 3초 이내에 계정 B 지도에 파란/세력색 경로선과 도착 타이머가 동기화됩니다. [행군포진]에서 요격하거나 전보를 동맹 채팅에 공유해 보세요.",
  },
  {
    step: 7,
    title: "새로고침·재접속으로 서버 영속화 & 부재 중 요약 배너 확인",
    detail: "한쪽 창을 닫았다가 다시 열면 부재 중 일어난 전투·행군 도착·지령대열 진행 내역이 상단 요약 배너로 표시됩니다.",
  },
];

/**
 * #4 비공개 테스트 시즌방 코드 생성/참가 · #5 참가자 목록(군주명·세력·역할·온라인) · #20 2브라우저 멀티 테스트 도움말
 */
export function MultiplayerRoomModal({
  open,
  isAuthenticated,
  isGuestPreview,
  myPlayer,
  players,
  currentRoom,
  isPending,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onOpenAuth,
  onFocusCoord,
  onClose,
}: MultiplayerRoomModalProps) {
  const [tab, setTab] = useState<"ROOM" | "GUIDE">("ROOM");
  const [roomNameInput, setRoomNameInput] = useState("연맹 비공개 전장방");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [copied, setCopied] = useState(false);

  const nowMs = Date.now();
  const activeRoomCode =
    !isAuthenticated || isGuestPreview
      ? null
      : (myPlayer?.roomCode ?? currentRoom?.code ?? null);

  const participantRows = useMemo(() => {
    const humans = players.filter((p) => p.factionType === "USER");
    const filtered = activeRoomCode
      ? humans.filter((p) => p.roomCode === activeRoomCode)
      : humans;
    return filtered
      .map((p) => {
        const lastMs = p.lastSeenAt ? Date.parse(p.lastSeenAt) : Date.parse(p.lastSyncedAt);
        const isOnline = p.id === myPlayer?.id || (Number.isFinite(lastMs) && nowMs - lastMs <= ONLINE_WINDOW_MS);
        const faction = p.loungeFaction ? getSeasonFactionSpec(p.loungeFaction) : null;
        const role = p.loungeRole ? getSeasonRoleSpec(p.loungeRole) : null;
        return { player: p, isOnline, faction, role };
      })
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
  }, [players, activeRoomCode, myPlayer?.id, nowMs]);

  if (!open) return null;

  const handleCopyCode = async () => {
    if (!activeRoomCode) return;
    try {
      await navigator.clipboard.writeText(activeRoomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한 없을 때는 무시
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm">
      <div className="slg-frame flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[4px] border border-[#D4AF37]/70 bg-[#101620] text-slate-100 shadow-2xl">
        {/* 수묵 황궁 군의청 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#BDA06E]/45 bg-[#121822] px-4 py-3"
          style={{
            backgroundImage: "url('/assets/scenes/multiplayer-warhall-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 50%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/68 via-[#121926]/32 to-[#1B1510]/60" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
              <Users className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
              <div className="min-w-0">
                <h2 className="text-sm font-black tracking-wide text-[#FFF7E2] drop-shadow">
                  비공개 전장방 · 참가자 현황 및 합류 안내
                </h2>
                <p className="text-[10.5px] text-[#DCE6F0]">
                  {activeRoomCode
                    ? `비공개 전장방 [${currentRoom?.name ?? "전장방"}] · 코드 ${activeRoomCode}`
                    : "공개 시즌 1x · 비공개 전장방 코드를 만들어 지인·연맹원과 함께 대전하세요"}
                </p>
              </div>
              <span className="rounded-[2px] border border-emerald-400/55 bg-emerald-950/85 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-200">
                🟢 온라인 {participantRows.filter((r) => r.isOnline).length}/{participantRows.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 탭 바 */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-700/70 bg-[#141B26] px-4 py-2 text-xs">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setTab("ROOM");
            }}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-black ${
              tab === "ROOM"
                ? "tactics-btn-gold"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            비공개 방 &amp; 참가자 ({participantRows.length}명)
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setTab("GUIDE");
            }}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-black ${
              tab === "GUIDE"
                ? "tactics-btn-gold"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            함께 즐기기 안내
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
          {tab === "ROOM" ? (
            <>
              {/* 비공개 전장방 생성 / 참가 패널 */}
              {!isAuthenticated || isGuestPreview ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-950/35 p-3">
                  <div>
                    <p className="font-black text-amber-200">
                      🔒 비공개 전장방은 로그인 전용입니다
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      방 코드 발급 및 참가는 PosMul 계정 로그인 후에만 사용할 수 있습니다. 로그인 전에는 방 코드가 발급되지 않습니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                      onOpenAuth();
                    }}
                    className="tactics-btn-gold flex items-center gap-1.5 rounded px-3.5 py-2 text-xs font-black"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    지금 로그인하기
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-lg border border-sky-400/45 bg-[#141D2A] p-3">
                  {activeRoomCode ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-sky-200">
                          🔒 현재 참여 중인 비공개 전장방: <strong>{currentRoom?.name ?? "전장방"}</strong>
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="rounded border border-amber-400/65 bg-amber-950/60 px-2.5 py-1 font-mono text-sm font-black tracking-widest text-[#FEF08A]">
                            {activeRoomCode}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyCode}
                            className="flex items-center gap-1 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-[10.5px] font-bold text-slate-200 hover:border-amber-300"
                          >
                            {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                            {copied ? "복사됨" : "코드 복사"}
                          </button>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          이 코드는 서버가 방금 생성했으며 화면에만 표시됩니다. 두 번째 계정에서 이 코드를 입력해 합류하세요.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={onLeaveRoom}
                        className="rounded border border-rose-400/60 bg-rose-950/65 px-3 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-800/75 disabled:opacity-45"
                      >
                        공개 시즌 복귀
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {/* 방 만들기 */}
                      <div className="space-y-1.5 rounded border border-slate-700 bg-slate-950/65 p-2.5">
                        <p className="flex items-center gap-1 font-black text-amber-200">
                          <PlusCircle className="h-3.5 w-3.5" /> 비공개 전장방 만들기
                        </p>
                        <input
                          type="text"
                          maxLength={24}
                          value={roomNameInput}
                          onChange={(e) => setRoomNameInput(e.target.value)}
                          placeholder="전장방 이름"
                          className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onCreateRoom(roomNameInput)}
                          className="tactics-btn-gold w-full rounded py-1.5 text-[11px] font-black disabled:opacity-45"
                        >
                          랜덤 코드로 방 생성
                        </button>
                      </div>

                      {/* 코드로 참가 */}
                      <div className="space-y-1.5 rounded border border-slate-700 bg-slate-950/65 p-2.5">
                        <p className="flex items-center gap-1 font-black text-sky-200">
                          <KeyRound className="h-3.5 w-3.5" /> 방 코드로 참가
                        </p>
                        <input
                          type="text"
                          maxLength={12}
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                          placeholder="6자리 방 코드 입력"
                          className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs uppercase tracking-widest text-white"
                        />
                        <button
                          type="button"
                          disabled={isPending || joinCodeInput.trim().length < 4}
                          onClick={() => onJoinRoom(joinCodeInput.trim())}
                          className="w-full rounded border border-sky-400/65 bg-sky-900/70 py-1.5 text-[11px] font-black text-sky-100 hover:bg-sky-800 disabled:opacity-45"
                        >
                          코드로 방 합류
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* #5: 참가자 목록 (군주명 · 세력 · 역할 · 온라인 상태 · 좌표 이동) */}
              <div className="space-y-2 rounded-lg border border-slate-700/80 bg-[#141B25] p-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h3 className="font-black text-[#F0D395]">
                    참가 군주 목록 ({participantRows.length}명 · 온라인{" "}
                    {participantRows.filter((r) => r.isOnline).length}명)
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    🟢 최근 90초 활동 시 온라인 표시
                  </span>
                </div>

                {participantRows.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-slate-400">
                    현재 방에 참가 중인 인간 군주가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {participantRows.map(({ player, isOnline, faction, role }) => {
                      const isMe = player.id === myPlayer?.id;
                      return (
                        <div
                          key={player.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-2 ${
                            isMe
                              ? "border-amber-400/55 bg-amber-950/25"
                              : "border-slate-700/75 bg-slate-900/65"
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                                isOnline
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {isOnline ? "🟢 온라인" : "⚫ 오프라인"}
                            </span>
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/40"
                              style={{ backgroundColor: player.colorHex }}
                            />
                            <strong className="text-white">
                              {player.nickname}
                              {isMe && (
                                <span className="ml-1 rounded bg-sky-500/30 px-1 text-[9px] text-sky-200">
                                  나
                                </span>
                              )}
                            </strong>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              {faction ? faction.shortName : "미선택"}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              {role ? `${role.name}${role.f2pBoosted ? " ×1.5" : ""}` : "역할 미정"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onFocusCoord(player.homeQ, player.homeR);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded border border-sky-400/50 bg-sky-950/60 px-2 py-1 font-mono text-[10px] font-bold text-sky-200 hover:bg-sky-900/75"
                          >
                            <MapPin className="h-3 w-3" />({player.homeQ},{player.homeR}) 위치
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* #20: Park 2브라우저 멀티플레이 테스트 가이드 도움말 */
            <div className="space-y-2.5">
              <div className="rounded-lg border border-emerald-400/45 bg-emerald-950/30 p-3 text-[11px] text-emerald-100">
                <p className="font-black text-emerald-200">
                  🧭 두 브라우저(일반 창 + 시크릿 창) 멀티플레이 실측 체크리스트
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-300">
                  로그인 실시즌은 공정성을 위해 1x 고정이며, 게임 보상은 PMP 활동 훅만 연결됩니다(PMC 직접 지급 없음).
                </p>
              </div>
              <ol className="space-y-2">
                {TWO_BROWSER_GUIDE_STEPS.map((item) => (
                  <li
                    key={item.step}
                    className="rounded-lg border border-slate-700/80 bg-[#141B25] p-2.5"
                  >
                    <p className="font-black text-[#FEF08A]">
                      {item.step}단계. {item.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{item.detail}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
