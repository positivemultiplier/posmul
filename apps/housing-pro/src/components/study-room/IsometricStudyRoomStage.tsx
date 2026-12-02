"use client";

import { motion } from "framer-motion";
import { Coffee, Sparkles } from "lucide-react";
import {
  CozyAtmosphereLayer,
  type AtmosphereMode,
} from "@/components/garden/CozyAtmosphereLayer";
import type { StudyRoomMeta } from "@/domain/garden/types";
import {
  STUDY_CONE_STAGES,
  type StudyConeProgressSnapshot,
} from "@/domain/study-room/study-cone-evolution";
import type { StudyRoomCompanion } from "@/domain/study-room/room-companions";

export type StudyRoomPeer = StudyRoomCompanion;

interface IsometricStudyRoomStageProps {
  room: StudyRoomMeta;
  peers: StudyRoomPeer[];
  myStatus: "focusing" | "resting" | "achieved";
  myNickname: string;
  myFocusMinutes: number;
  myRank?: number;
  coneProgress: StudyConeProgressSnapshot;
  fireflyBurstKey: number;
  onSendFirefly: (peer: StudyRoomPeer) => void;
  onEmitAmbientFirefly: () => void;
}

interface RoomVisualSpec {
  artSrc: string;
  atmosphere: AtmosphereMode;
  lampPos: { left: string; top: string };
  tintClass: string;
  peerSpots: Array<{ left: string; top: string }>;
}

const ROOM_VISUALS: Record<StudyRoomMeta["sceneTone"], RoomVisualSpec> = {
  forest: {
    artSrc: "/art/study-room-cozy.jpg",
    atmosphere: "rain",
    lampPos: { left: "44.5%", top: "35.5%" },
    tintClass: "from-emerald-950/25 via-transparent to-black/55",
    peerSpots: [
      { left: "14%", top: "64%" },
      { left: "86%", top: "63%" },
      { left: "56%", top: "32%" },
    ],
  },
  greenhouse: {
    artSrc: "/art/study-room-cozy.jpg",
    atmosphere: "rain",
    lampPos: { left: "44.5%", top: "35.5%" },
    tintClass: "from-teal-950/30 via-transparent to-black/55",
    peerSpots: [
      { left: "14%", top: "64%" },
      { left: "86%", top: "63%" },
      { left: "56%", top: "32%" },
    ],
  },
  campfire: {
    artSrc: "/art/study-room-campfire.jpg",
    atmosphere: "campfire",
    lampPos: { left: "49.5%", top: "64%" },
    tintClass: "from-indigo-950/25 via-transparent to-black/55",
    peerSpots: [
      { left: "38%", top: "48%" },
      { left: "34%", top: "74%" },
      { left: "64%", top: "78%" },
    ],
  },
  night: {
    artSrc: "/art/study-room-night.jpg",
    atmosphere: "night",
    lampPos: { left: "37%", top: "46%" },
    tintClass: "from-indigo-950/35 via-transparent to-black/55",
    peerSpots: [
      { left: "76%", top: "44%" },
      { left: "22%", top: "54%" },
      { left: "60%", top: "38%" },
    ],
  },
  solo: {
    artSrc: "/art/study-room-night.jpg",
    atmosphere: "night",
    lampPos: { left: "37%", top: "46%" },
    tintClass: "from-slate-950/35 via-transparent to-black/60",
    peerSpots: [],
  },
};

export function IsometricStudyRoomStage({
  room,
  peers,
  myStatus,
  myNickname,
  myFocusMinutes,
  myRank,
  coneProgress,
  fireflyBurstKey,
  onSendFirefly,
  onEmitAmbientFirefly,
}: IsometricStudyRoomStageProps) {
  const visual = ROOM_VISUALS[room.sceneTone];
  const otherPeers = room.roomType === "SOLO" ? [] : peers.filter((p) => !p.isMe).slice(0, 3);
  const cone = coneProgress.current;

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] shadow-xl bg-[#161412]">
      <div className="relative aspect-[16/10] w-full overflow-hidden">
        <img
          src={visual.artSrc}
          alt={`2.5D 코지 스터디룸 - ${room.title}`}
          className="w-full h-full object-cover object-center scale-[1.01] transition-all duration-700 select-none"
        />

        <div className={`absolute inset-0 bg-gradient-to-b ${visual.tintClass} pointer-events-none`} />
        <CozyAtmosphereLayer mode={visual.atmosphere} />

        {/* 램프/모닥불 숨 쉬는 온기 글로우 */}
        {myStatus === "focusing" && (
          <motion.div
            style={{ left: visual.lampPos.left, top: visual.lampPos.top }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full bg-amber-300/40 blur-2xl pointer-events-none"
            animate={{ opacity: [0.45, 0.9, 0.45], scale: [0.94, 1.1, 0.94] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        {/* 동시간대 접속 이웃 부엉이 아바타 + 상태 칩 */}
        {otherPeers.map((peer, idx) => {
          const spot = visual.peerSpots[idx];
          if (!spot) return null;
          const peerCone =
            STUDY_CONE_STAGES.find((st) => st.level === peer.coneLevel) ?? STUDY_CONE_STAGES[0];
          return (
            <button
              key={peer.id}
              type="button"
              style={{ left: spot.left, top: spot.top }}
              onClick={() => onSendFirefly(peer)}
              className="absolute -translate-x-1/2 -translate-y-1/2 pl-1 pr-2 py-0.5 rounded-full bg-black/70 hover:bg-amber-400 hover:text-slate-950 backdrop-blur-md border border-amber-200/40 text-[10px] font-semibold text-amber-100 flex items-center gap-1.5 shadow-lg transition"
              title={`${peer.nickname} (${peer.subjectLabel}) · 클릭하여 반딧불이 보내기`}
            >
              <img
                src={peerCone.artSrc}
                alt={peer.nickname}
                className="w-5 h-5 rounded-full object-cover border"
                style={{ borderColor: peerCone.ringColor }}
              />
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  peer.status === "focusing"
                    ? "bg-emerald-400 animate-pulse"
                    : peer.status === "achieved"
                      ? "bg-amber-300"
                      : "bg-sky-300"
                }`}
              />
              <span>{peer.nickname.slice(0, 6)}</span>
            </button>
          );
        })}

        {/* 좌하단: 서재 책상 위 실시간 진화 스터디콘 유리구슬 배지 */}
        <motion.div
          key={cone.level}
          initial={{ scale: 0.8, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
          className="absolute left-3 bottom-3 flex items-center gap-2 pr-3 pl-1 py-1 rounded-full bg-black/68 backdrop-blur-md border border-amber-200/40 shadow-xl"
        >
          <div className="relative w-10 h-10 shrink-0">
            <img
              src={cone.artSrc}
              alt={cone.title}
              className="w-10 h-10 rounded-full object-cover border-2 shadow"
              style={{ borderColor: cone.ringColor }}
            />
            <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-slate-950 text-[8.5px] font-bold text-amber-200 border border-amber-300/60">
              Lv.{cone.level}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10.5px] font-bold text-amber-100">
              {myStatus === "focusing" ? (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              ) : myStatus === "achieved" ? (
                <Sparkles className="w-3 h-3 text-amber-300" />
              ) : (
                <Coffee className="w-3 h-3 text-sky-300" />
              )}
              <span className="truncate max-w-[92px]">{myNickname}</span>
            </div>
            <p className="text-[9.5px] text-amber-200/85 hp-tabular">
              {cone.title} · {myFocusMinutes}분
            </p>
          </div>
        </motion.div>

        {/* 우하단: 언제든 서재에 따뜻한 빛을 띄우는 반딧불이 버튼 */}
        <button
          type="button"
          onClick={onEmitAmbientFirefly}
          className="absolute right-3 bottom-3 px-2.5 py-1.5 rounded-full bg-black/62 hover:bg-amber-300 hover:text-slate-950 backdrop-blur-md border border-amber-300/40 text-[10.5px] font-semibold text-amber-200 flex items-center gap-1 shadow-lg transition"
        >
          <Sparkles className="w-3 h-3" />
          <span>반딧불이</span>
        </button>

        {/* 반딧불이 응원 파티클 */}
        {fireflyBurstKey > 0 && (
          <motion.div
            key={fireflyBurstKey}
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0, y: -64 }}
            transition={{ duration: 1.6, ease: "easeOut" }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 pointer-events-none flex gap-3"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_14px_#FDE047]" />
            <span className="w-2 h-2 rounded-full bg-lime-300 shadow-[0_0_12px_#BEF264] mt-3" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-200 shadow-[0_0_14px_#FDE047]" />
            <span className="w-1.5 h-1.5 rounded-full bg-yellow-200 shadow-[0_0_10px_#FDE047] mt-1" />
          </motion.div>
        )}

        {/* 상단 실시간 랭킹 & 동행 인원 바 */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-[11px] text-slate-100 font-medium border border-white/15">
            {room.title}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[11px] text-amber-200 font-semibold border border-amber-300/35">
            {room.roomType === "SOLO"
              ? "나만의 조용한 서재"
              : myRank
                ? `현재 ${myRank}위 · ${Math.max(1, peers.length)}명 경쟁 몰입 중`
                : `지금 함께 몰입 중 ${Math.max(1, peers.length)}명`}
          </span>
        </div>
      </div>
    </div>
  );
}
