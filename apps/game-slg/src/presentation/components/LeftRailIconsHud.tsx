"use client";

import {
  Castle,
  Compass,
  Flame,
  Gift,
  Mail,
  Package,
  Shield,
  ShieldCheck,
  Swords,
  Wrench,
} from "lucide-react";
import type { SeasonRoleId } from "@/domain/services/season-macro-policy";
import { soundEngine } from "../assets/sound-engine";

interface LeftRailIconsHudProps {
  readonly hasPlayer: boolean;
  readonly welfareBadgeCount: number;
  readonly chronicleBadgeCount?: number;
  readonly isCastleOpen: boolean;
  /** #3 · #4: 맵 탐색 중(RETURN=귀환) → 주성 도착(INNER_CASTLE=내성) → 내성 장면(EXIT_CASTLE=출성) */
  readonly castleButtonMode?: "RETURN" | "INNER_CASTLE" | "EXIT_CASTLE";
  /** #3: 현재 카메라 줌 비율(%) */
  readonly zoomPercent?: number;
  /** 《삼국지: 천하결전》 좌하단 귀환 버튼 실시간 주성 거리 수치 (멀어질수록/축소할수록 증가) */
  readonly homeDistanceTiles?: number;
  /** 주성 방향 나침반 각도(deg, 0=상단) */
  readonly homeDirectionDeg?: number;
  /** #3: 주성 주둔·대기 병력 및 상한 */
  readonly homeGarrisonTroops?: number;
  readonly homeGarrisonCap?: number;
  /** 시즌 선택 직업(공병·운송·주력·수비) 전장 1클릭 특기 버튼 */
  readonly selectedRoleId?: SeasonRoleId | null;
  readonly onOpenProfessionSkill?: () => void;
  readonly onOpenSiegeCamp?: () => void;
  readonly onOpenQaSim?: () => void;
  readonly onOpenFormation: () => void;
  readonly onOpenArenaStrategist?: () => void;
  readonly onOpenEvents: () => void;
  readonly onOpenWelfare?: () => void;
  readonly onOpenAlliancePolicy?: () => void;
  readonly onOpenCommunityLounge?: () => void;
  readonly onOpenCosmetics?: () => void;
  readonly onToggleReturnOrExitCastle: () => void;
}

const ROLE_QUICK_SKILL_META: Readonly<
  Record<
    SeasonRoleId,
    {
      readonly label: string;
      readonly title: string;
      readonly accent: string;
      readonly icon: typeof Wrench;
    }
  >
> = {
  ENGINEER: {
    label: "공병특기",
    title: "공병 직업 특기 · 도로 개척 / 전방 막사",
    accent: "border-emerald-400/75 text-emerald-200",
    icon: Wrench,
  },
  LOGISTICS: {
    label: "운송특기",
    title: "운송 직업 특기 · 충차 호위 / 긴급 보급",
    accent: "border-amber-400/75 text-amber-200",
    icon: Package,
  },
  VANGUARD: {
    label: "주력특기",
    title: "주력 직업 특기 · 관문 돌파 / 연참 전술",
    accent: "border-rose-400/75 text-rose-200",
    icon: Flame,
  },
  DEFENDER: {
    label: "수비특기",
    title: "수비 직업 특기 · 성벽 수성 / 방어선 강화",
    accent: "border-cyan-400/75 text-cyan-200",
    icon: ShieldCheck,
  },
};

/**
 * 삼국지: 천하결전 기준 좌측 슬림 아이콘 열(행군포진 · 연무·군사 · 이벤트 · 직업특기) + 좌하단 큰 원형 [귀환/내성/출성] 버튼
 * - 지도 시야 90% 확보를 위해 동맹계책·공식라운지·구독치장은 하단 [▲ 더보기] 서랍으로 통합
 */
export function LeftRailIconsHud({
  hasPlayer,
  welfareBadgeCount,
  isCastleOpen,
  castleButtonMode,
  zoomPercent = 100,
  homeDistanceTiles = 0,
  homeDirectionDeg = 0,
  homeGarrisonTroops = 0,
  homeGarrisonCap = 2000,
  selectedRoleId = null,
  onOpenProfessionSkill,
  onOpenSiegeCamp,
  onOpenQaSim,
  onOpenFormation,
  onOpenArenaStrategist,
  onOpenEvents,
  onOpenWelfare,
  onToggleReturnOrExitCastle,
}: LeftRailIconsHudProps) {
  const effectiveMode: "RETURN" | "INNER_CASTLE" | "EXIT_CASTLE" =
    castleButtonMode ?? (isCastleOpen ? "EXIT_CASTLE" : "RETURN");
  const garrisonPct =
    homeGarrisonCap > 0 ? Math.min(100, Math.round((homeGarrisonTroops / homeGarrisonCap) * 100)) : 0;
  const roleMeta = selectedRoleId ? ROLE_QUICK_SKILL_META[selectedRoleId] : null;
  const railButtons = [
    {
      id: "formation",
      label: "행군포진",
      title: "행군포진",
      icon: Swords,
      badge: 0,
      accent: "border-sky-400/55 text-sky-200",
      onClick: onOpenFormation,
    },
    ...(onOpenArenaStrategist
      ? [
          {
            id: "arena",
            label: "연무·군사",
            title: "연무·군사",
            icon: Shield,
            badge: 0,
            accent: "border-yellow-400/70 text-yellow-200",
            onClick: onOpenArenaStrategist,
          },
        ]
      : []),
    {
      id: "events",
      label: "이벤트",
      title: "이벤트",
      icon: Gift,
      badge: 0,
      accent: "border-amber-400/60 text-amber-200",
      onClick: onOpenEvents,
    },
    ...(hasPlayer && onOpenWelfare
      ? [
          {
            id: "welfare",
            label: "서신·복지",
            title: "패업 복지함 · 7일 출석 · 서신함 · 전공 상점 · 면전패",
            icon: Mail,
            badge: welfareBadgeCount,
            accent: "border-emerald-400/65 text-emerald-200",
            onClick: onOpenWelfare,
          },
        ]
      : []),
    ...(hasPlayer && roleMeta && onOpenProfessionSkill
      ? [
          {
            id: "role-skill",
            label: roleMeta.label,
            title: roleMeta.title,
            icon: roleMeta.icon,
            badge: 0,
            accent: roleMeta.accent,
            onClick: onOpenProfessionSkill,
          },
        ]
      : []),
    ...(onOpenSiegeCamp
      ? [
          {
            id: "siege-camp",
            label: "공성·주둔",
            title: "4성문 공성 주둔지 (攻城大营) & 동맹 주둔지 작전",
            icon: Castle,
            badge: 0,
            accent: "border-rose-400/75 text-rose-200",
            onClick: onOpenSiegeCamp,
          },
        ]
      : []),
    ...(onOpenQaSim
      ? [
          {
            id: "qa-sim",
            label: "30v30 QA",
            title: "30 vs 30 AI 자동 플레이 & 버그 수집 리포터",
            icon: Compass,
            badge: 0,
            accent: "border-emerald-400/70 text-emerald-200",
            onClick: onOpenQaSim,
          },
        ]
      : []),
  ] as const;

  return (
    <>
      {/* B-4. 좌측 슬림 세로 원형 아이콘 열 (좌상단 마일스톤 알약 아래로 배치해 겹침 방지) */}
      <div className="pointer-events-none fixed left-2 top-[126px] z-20 flex flex-col gap-2 sm:left-3 sm:top-[130px]">
        {railButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                btn.onClick();
              }}
              title={btn.title}
              className="pointer-events-auto group relative flex flex-col items-center focus:outline-none"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 bg-[#111824]/92 shadow-[0_4px_14px_rgba(0,0,0,0.72)] backdrop-blur-sm transition group-hover:scale-105 group-hover:bg-[#1B2638] sm:h-10 sm:w-10 ${btn.accent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-0.5 rounded bg-[#0C111A]/94 px-1.5 py-0.5 text-[9px] font-black leading-tight tracking-normal text-[#EFE7D6] shadow">
                {btn.label}
              </span>
              {btn.badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/60 bg-[#DC2626] px-1 font-mono text-[8.5px] font-black text-white shadow">
                  {btn.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* B-5 · #3 · #4: 좌하단 큰 원형 [귀환 / 내성 / 출성] 버튼 — 내성 장면(EXIT_CASTLE)에서만 z-[45], 일반 모달 위에선 z-20 유지 */}
      {hasPlayer && (
        <div
          className={`pointer-events-none fixed bottom-[138px] left-2 flex flex-col items-start gap-1.5 sm:bottom-[142px] sm:left-3 ${
            effectiveMode === "EXIT_CASTLE" ? "z-[45]" : "z-20"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onToggleReturnOrExitCastle();
            }}
            title={
              effectiveMode === "EXIT_CASTLE"
                ? "내성에서 전장 지도로 출성"
                : effectiveMode === "INNER_CASTLE"
                  ? "주성 도착 · 클릭하여 내성 장면으로 진입"
                  : "내 주성으로 귀환 및 근접 줌(155%) 이동"
            }
            className={`pointer-events-auto relative flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 shadow-[0_6px_22px_rgba(0,0,0,0.88)] transition hover:scale-105 hover:brightness-110 sm:h-[72px] sm:w-[72px] ${
              effectiveMode === "EXIT_CASTLE"
                ? "border-emerald-300 bg-gradient-to-b from-[#0E3A2F]/96 to-[#081C17]/96 text-emerald-100"
                : effectiveMode === "INNER_CASTLE"
                  ? "border-[#FACC15] bg-gradient-to-b from-[#4C3210]/96 to-[#1E1409]/96 text-[#FEF08A] ring-2 ring-amber-400/50"
                  : "border-[#F0D395] bg-gradient-to-b from-[#3A2B14]/95 to-[#18120B]/95 text-[#FEF08A]"
            }`}
          >
            {/* 《삼국지: 천하결전》 주성 방향 황금 나침반 화살표 포인터 */}
            {effectiveMode === "RETURN" && homeDistanceTiles > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[-5px] transition-transform duration-150"
                style={{ transform: `rotate(${homeDirectionDeg}deg)` }}
              >
                <span className="mx-auto block h-0 w-0 border-x-[5px] border-b-[8px] border-x-transparent border-b-[#FACC15] drop-shadow-[0_0_4px_rgba(250,204,21,0.95)]" />
              </span>
            )}
            {effectiveMode === "EXIT_CASTLE" ? (
              <Compass className="h-5 w-5 text-emerald-300" />
            ) : (
              <Castle className="h-5 w-5 text-[#FACC15]" />
            )}
            <span
              className={`mt-0.5 font-black leading-none ${
                effectiveMode === "RETURN" && homeDistanceTiles > 0
                  ? "font-mono text-[13px] tracking-tight text-[#FEF08A]"
                  : "text-[11px] tracking-wider"
              }`}
            >
              {effectiveMode === "EXIT_CASTLE"
                ? "출성"
                : effectiveMode === "INNER_CASTLE"
                  ? "내성"
                  : homeDistanceTiles > 0
                    ? homeDistanceTiles
                    : "귀환"}
            </span>
            {effectiveMode === "RETURN" && homeDistanceTiles > 0 && (
              <span className="mt-px text-[8px] font-bold leading-none text-amber-200/85">
                귀환
              </span>
            )}
          </button>
          <span
            title={`현재 줌 ${zoomPercent}% · 본성 주둔 병력 ${homeGarrisonTroops.toLocaleString()}/${homeGarrisonCap.toLocaleString()}`}
            className="whitespace-nowrap rounded-md border border-[#DFC186]/75 bg-[#080D16]/96 px-2 py-0.5 font-mono text-[10px] font-bold tracking-tight text-[#F5ECD7] shadow-[0_3px_12px_rgba(0,0,0,0.88)] backdrop-blur-md"
          >
            주둔 {garrisonPct}%
          </span>
        </div>
      )}
    </>
  );
}
