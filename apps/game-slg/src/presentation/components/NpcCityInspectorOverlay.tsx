"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Flag,
  Gift,
  Package,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react";
import type {
  AllianceEntity,
  BattleReportEntity,
  BookmarkKind,
  CityEntity,
  HexTileEntity,
  MapBookmark,
  MarchEntity,
  PlayerEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  aggregateCitySiegeRankings,
  canAttackCity,
  getCityGarrisonStatus,
  getNpcCityProfile,
  getRemainingHoldSeconds,
  resolveCityDonationInfo,
} from "@/domain/services/city-siege-policy";
import { getCityFootprintRadius } from "@/domain/services/map-footprint-policy";
import { SIEGE_DAY2_SINK_COSTS } from "@/domain/services/player-loop-config";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import type { CreateRallyInput } from "./ChronicleAndBossModal";
import { TileBookmarkButton } from "./TileScoutAndBookmarkBar";

interface NpcCityInspectorOverlayProps {
  readonly tile: HexTileEntity;
  readonly city: CityEntity;
  readonly activeMarches?: ReadonlyArray<MarchEntity>;
  readonly isAdjacentToCity?: boolean;
  readonly roadStepCount?: number;
  readonly ownerPlayer: PlayerEntity | null;
  readonly ownerAlliance: AllianceEntity | null;
  readonly allPlayers: ReadonlyArray<PlayerEntity>;
  readonly battleReports: ReadonlyArray<BattleReportEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly isPending: boolean;
  readonly onDispatchMarch: (squadId: string, q: number, r: number, autoReturn?: boolean) => void;
  readonly onCreateRally?: (input: CreateRallyInput) => void;
  readonly onContributeCityConvoy?: (cityId: string) => void;
  readonly onFieldSupply?: (squadId: string) => void;
  readonly onOpenRecruit: () => void;
  readonly onOpenEntrust: () => void;
  readonly onOpenRallyModal: () => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onClose: () => void;
}

function formatMan(val: number): string {
  if (val >= 10_000) return `${Math.round(val / 10_000).toLocaleString()}만`;
  return val.toLocaleString();
}

/**
 * 정통 삼국지 SLG NPC 성채 전용 3단 전술 오버레이 (유양 Lv.13 레퍼런스 반영)
 * - 좌측: 성 등급·점령 동맹·6대 지표(동맹/주민 자원·주민·동원·보급·패업점수)·고유 특성·기부 성채 보너스
 * - 중앙 하단: 접이식 [첫 점령 정보] (적군 처치 랭킹 TOP3 + 공성 랭킹 TOP3) & 출진 부대 선택
 * - 우측: 5대 성 전용 세로 명령 스택 [행군 · 동원 · 징병 · 보급품 생산 · 위탁]
 */
export function NpcCityInspectorOverlay({
  tile,
  city,
  activeMarches = [],
  isAdjacentToCity = false,
  roadStepCount = 0,
  ownerPlayer,
  ownerAlliance,
  allPlayers,
  battleReports,
  myPlayer,
  mySquads,
  isPending,
  onDispatchMarch,
  onCreateRally,
  onContributeCityConvoy,
  onFieldSupply,
  onOpenRecruit,
  onOpenEntrust,
  onOpenRallyModal,
  onToggleBookmark,
  onClose,
}: NpcCityInspectorOverlayProps) {
  const [firstCaptureOpen, setFirstCaptureOpen] = useState(true);
  const dispatchableSquads = mySquads.filter(
    (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(dispatchableSquads[0]?.id ?? "");
  const activeSquad =
    dispatchableSquads.find((s) => s.id === selectedSquadId) ?? dispatchableSquads[0] ?? null;

  const profile = useMemo(() => getNpcCityProfile(city), [city]);
  const garrisonStatus = useMemo(
    () => getCityGarrisonStatus({ city, centerTile: tile, activeMarches }),
    [city, tile, activeMarches]
  );
  const footprintTiles = getCityFootprintRadius(city.tier) >= 2 ? 19 : 7;
  const playersById = useMemo(() => new Map(allPlayers.map((p) => [p.id, p])), [allPlayers]);
  const rankings = useMemo(
    () => aggregateCitySiegeRankings({ cityId: city.id, reports: battleReports, playersById }),
    [city.id, battleReports, playersById]
  );

  const attackCheck = canAttackCity(city);
  const holdRemain = getRemainingHoldSeconds(city);
  const isOwnerMine = Boolean(
    myPlayer &&
      (city.ownerPlayerId === myPlayer.id ||
        (myPlayer.allianceId && city.ownerAllianceId === myPlayer.allianceId))
  );

  const residentCount = ownerAlliance ? Math.min(profile.maxResidents, Math.max(1, ownerAlliance.memberCount)) : ownerPlayer ? 1 : 0;
  const durabilityPct = city.maxDurability > 0 ? Math.round((city.currentDurability / city.maxDurability) * 100) : 100;
  const currentSupply = Math.round(profile.maxSupply * (isOwnerMine || ownerAlliance ? 0.68 : 0.45));

  const garrisonedSupplySquad =
    activeSquad?.status === "GARRISONED"
      ? activeSquad
      : dispatchableSquads.find((s) => s.status === "GARRISONED") ?? null;

  const ownerBadgeText = ownerAlliance
    ? `[${ownerAlliance.tag}] ${ownerAlliance.name}`
    : ownerPlayer
      ? `${ownerPlayer.nickname} 군주`
      : "중립 NPC 수비군";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[68px] z-[29] flex items-end justify-center px-2.5 pb-1">
      <div className="pointer-events-auto relative grid w-full max-w-3xl grid-cols-1 items-end gap-2 md:grid-cols-12">
        {/* ============================================================
            좌측: NPC 성 정보 카드 (레벨·등급·6대 지표·고유 특성·기부)
           ============================================================ */}
        <section className="slg-frame overflow-hidden rounded-[3px] border border-[#BDA06E]/60 md:col-span-5">
          {/* 성 헤더 + 배너 */}
          <div className="relative border-b border-[#BDA06E]/35 bg-gradient-to-r from-[#27303C] via-[#1C242E] to-[#141A22] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-[#FFF3D1]">
                  {city.name} <span className="font-mono text-xs text-amber-300">Lv.{profile.level}</span>
                </span>
                <span className="rounded-[2px] border border-purple-400/60 bg-purple-950/75 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                  {profile.gradeLabel} · {footprintTiles}타일
                </span>
                {garrisonStatus.isUnderSiege && (
                  <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-orange-400/80 bg-red-950/85 px-1.5 py-0.5 text-[9.5px] font-black text-orange-200">
                    <Flame className="h-3 w-3 animate-pulse text-orange-300" />
                    공성전 진행 중
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {myPlayer && onToggleBookmark && (
                  <TileBookmarkButton
                    bookmarks={myPlayer.bookmarks ?? []}
                    q={tile.q}
                    r={tile.r}
                    defaultLabel={`${city.name} Lv.${profile.level}`}
                    defaultKind="RALLY"
                    isPending={isPending}
                    onToggleBookmark={onToggleBookmark}
                  />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded p-1 text-[#C4A874] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="mt-0.5 text-[10px] text-[#AEB9C6]">
              {city.regionName} ({tile.q}, {tile.r}) · 성문: {profile.gateLabel}
            </p>
          </div>

          <div className="max-h-[46vh] space-y-2.5 overflow-y-auto p-3 text-[11px]">
            {/* 주둔 수비군(다부대) · 성벽 내구도 · 3단계 공성 가이드 카드 */}
            <div className="space-y-2 rounded-[2px] border border-orange-400/45 bg-gradient-to-b from-[#23191A] to-[#161B23] p-2.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="flex items-center gap-1 font-black text-orange-200">
                  <Shield className="h-3.5 w-3.5 text-rose-400" />
                  성채 주둔 수비군 ({garrisonStatus.commanderTitle})
                </span>
                <span className="font-mono font-bold text-rose-200">
                  {garrisonStatus.aliveSquads}/{garrisonStatus.totalSquads} 부대 ·{" "}
                  {garrisonStatus.currentTroops.toLocaleString()}명
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/65">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-orange-400 transition-all"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, Math.round((garrisonStatus.currentTroops / Math.max(1, garrisonStatus.maxTroops)) * 100))
                    )}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[10.5px]">
                <span className="font-bold text-amber-200">🧱 성벽 내구도</span>
                <span className="font-mono font-bold text-[#FFF3D1]">
                  {city.currentDurability.toLocaleString()} / {city.maxDurability.toLocaleString()} ({durabilityPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/65">
                <div
                  className="h-full bg-gradient-to-r from-amber-700 via-amber-400 to-yellow-200 transition-all"
                  style={{ width: `${durabilityPct}%` }}
                />
              </div>

              <div className="space-y-1 rounded-[2px] border border-[#445263]/65 bg-black/35 px-2 py-1.5 text-[10px] leading-relaxed text-[#CBD6E2]">
                <div>
                  <span className="font-bold text-amber-300">공성 루프 규칙:</span>{" "}
                  ① 공병 수 비례 도로 건설 → ② 충차 도로 운송(호위 없으면 감속) → ③ 성벽 최종 1틱 공방(원거리만으로 마무리 불가, 근접 결전 필수)
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[9.5px]">
                  <span className="rounded border border-sky-400/50 bg-sky-950/70 px-1.5 py-0.5 font-bold text-sky-200">
                    {garrisonStatus.isUnderSiege || city.status === "HOLDING" || city.status === "DONATED"
                      ? "🔒 예측 마켓 마감 (공성 개시 전 마감 규칙)"
                      : "⏱ 공성 예측 마켓: 공성 개시 전 마감"}
                  </span>
                  {(() => {
                    const don = resolveCityDonationInfo(city);
                    return (
                      <span className="rounded border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-0.5 font-bold text-emerald-200">
                        🎁 {don.itemLabel} · 기부처: {don.recipientLabel}
                      </span>
                    );
                  })()}
                </div>
                {!isOwnerMine && (
                  <span className="mt-0.5 block font-semibold text-emerald-300">
                    {isAdjacentToCity
                      ? "✓ 아군 영토가 성채 외곽에 인접해 즉시 공성할 수 있습니다!"
                      : roadStepCount > 0
                        ? `🛣️ 성채까지 도로 ${roadStepCount}칸을 자동 개척하며 바로 공성 출진합니다.`
                        : "⚠ 성채 외곽까지 산맥/강이 막고 있어 인접 영토를 먼저 확보해 주세요."}
                  </span>
                )}
              </div>
            </div>

            {/* 점령 동맹 배지 */}
            <div className="flex items-center justify-between rounded-[2px] border border-amber-400/35 bg-[#1B212A] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 font-bold text-[#F4D89C]">
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                {ownerBadgeText}
              </span>
              <span className="font-mono text-[10px] text-amber-200/90">
                {garrisonStatus.phaseLabel}
              </span>
            </div>

            {/* 6대 핵심 지표 테이블 (유양 Lv.13 레퍼런스 직계) */}
            <div className="space-y-1 rounded-[2px] border border-[#323C4A] bg-[#131820]/90 px-2.5 py-2">
              <MetricRow label="동맹 전체 자원" value={`+${profile.allianceHourlyResource.toLocaleString()}/시간`} accent />
              <MetricRow label="주민 자원" value={`+${profile.residentHourlyResource.toLocaleString()}/시간`} />
              <MetricRow label="주민 수" value={`${residentCount}/${profile.maxResidents}`} />
              <MetricRow label="동원 수량" value={`${Math.min(profile.maxMobilization, Math.round(city.garrisonPower / 10))}/${profile.maxMobilization}`} />
              <MetricRow label="보급품" value={`${formatMan(currentSupply)}/${formatMan(profile.maxSupply)}`} />
              <MetricRow label="패업 점수" value={`${profile.hegemonyScore}`} accent />
            </div>

            {/* 성채 고유 특성 카드 */}
            <div className="rounded-[2px] border border-[#BDA06E]/35 bg-[#1A2029] p-2.5">
              <p className="flex items-center gap-1 text-xs font-black text-[#F0D395]">
                <ScrollText className="h-3.5 w-3.5 text-amber-300" />
                {profile.traitTitle}
              </p>
              <p className="mt-1 leading-relaxed text-[10.5px] text-[#C5CFD9]">
                {profile.traitHistoryDesc}
              </p>
              <ul className="mt-1.5 space-y-0.5 text-[10px] text-emerald-300">
                {profile.traitEffects.map((eff) => (
                  <li key={eff}>• {eff}</li>
                ))}
              </ul>
            </div>

            {/* PosMul 기부 성채 보너스 연동 */}
            {city.bounty && (
              <div className="rounded-[2px] border border-amber-400/55 bg-amber-950/35 p-2.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="flex items-center gap-1 font-bold text-amber-200">
                    <Gift className="h-3.5 w-3.5" /> 기부 성채 보상
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    {city.bounty.estimatedValueKrw.toLocaleString()}원 상당
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-bold text-white">{city.bounty.bountyTitle}</p>
                <p className="mt-0.5 text-[10px] text-amber-200/90">
                  {city.status === "HOLDING"
                    ? `수성 카운트다운 남음: ${Math.floor(holdRemain / 60)}분 ${holdRemain % 60}초`
                    : city.status === "DONATED"
                      ? `기부 확정 완료: ${city.bounty.winnerLabel ?? "완료"}`
                      : `수비군 전투력 ${city.garrisonPower.toLocaleString()} · 점령 후 수성 시 실제 기부!`}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ============================================================
            중앙 하단: 접이식 [첫 점령 정보] (처치 TOP3 · 공성 TOP3) + 부대 선택
           ============================================================ */}
        <section className="space-y-2 md:col-span-4">
          <div className="slg-frame overflow-hidden rounded-[3px] border border-[#BDA06E]/55 bg-[#191B1E]/95">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFirstCaptureOpen((v) => !v);
              }}
              className="flex w-full items-center justify-between border-b border-[#BDA06E]/30 bg-gradient-to-r from-[#3D2E1B] to-[#231E18] px-3 py-2 text-xs font-black text-[#F4D89C]"
            >
              <span>첫 점령 정보</span>
              {firstCaptureOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>

            {firstCaptureOpen && (
              <div className="space-y-2.5 p-3 text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-[#F5E0B0]">
                  <Shield className="h-3.5 w-3.5 text-amber-300" />
                  <span>{ownerBadgeText}</span>
                </div>

                {/* 적군 처치 랭킹 TOP 3 */}
                <div>
                  <p className="mb-1 border-b border-[#3A4350] pb-0.5 text-center text-[10px] font-bold text-[#AEB9C6]">
                    적군 처치 랭킹
                  </p>
                  {rankings.killTop3.length > 0 ? (
                    <ul className="space-y-1">
                      {rankings.killTop3.map((r, i) => (
                        <li key={r.playerId} className="flex items-center justify-between">
                          <span className="truncate font-semibold text-[#EFE7D6]">
                            <span className="mr-1 font-mono text-amber-300">{i + 1}.</span>
                            {r.nickname}
                          </span>
                          <span className="font-mono font-bold text-[#DFC186]">
                            {r.score.toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-center text-[10px] text-slate-400">
                      아직 공성 전투 기록 없음 · 첫 처치 MVP에 도전하세요!
                    </p>
                  )}
                </div>

                {/* 공성 랭킹 TOP 3 */}
                <div>
                  <p className="mb-1 border-b border-[#3A4350] pb-0.5 text-center text-[10px] font-bold text-[#AEB9C6]">
                    공성 랭킹
                  </p>
                  {rankings.siegeTop3.length > 0 ? (
                    <ul className="space-y-1">
                      {rankings.siegeTop3.map((r, i) => (
                        <li key={r.playerId} className="flex items-center justify-between">
                          <span className="truncate font-semibold text-[#EFE7D6]">
                            <span className="mr-1 font-mono text-amber-300">{i + 1}.</span>
                            {r.nickname}
                          </span>
                          <span className="font-mono font-bold text-emerald-300">
                            {r.score.toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-center text-[10px] text-slate-400">
                      성벽 파괴 기여 TOP 3가 기부 명패에 함께 기록됩니다!
                    </p>
                  )}
                </div>

                {/* 마지막 일격(막타) 영웅 배지 */}
                {rankings.lastHitPlayer && (
                  <div className="flex items-center justify-between rounded-[2px] border border-amber-400/50 bg-amber-950/45 px-2 py-1 text-[10px]">
                    <span className="font-bold text-amber-300">👑 마지막 일격</span>
                    <span className="font-black text-[#FFF7E2]">
                      {rankings.lastHitPlayer.nickname}{" "}
                      <span className="font-mono text-amber-300">
                        (-{rankings.lastHitPlayer.score.toLocaleString()})
                      </span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 출진할 부대 빠른 선택 바 */}
          {myPlayer && (
            <div className="slg-frame rounded-[3px] border border-[#465567]/70 p-2 text-[11px]">
              {dispatchableSquads.length > 0 ? (
                <div className="flex items-center gap-2">
                  <span className="shrink-0 font-bold text-[#DFC186]">출진 부대</span>
                  <select
                    value={activeSquad?.id ?? ""}
                    onChange={(e) => setSelectedSquadId(e.target.value)}
                    className="w-full rounded border border-[#516174] bg-[#121820] px-2 py-1 text-[11px] font-semibold text-[#FFF7E2]"
                  >
                    {dispatchableSquads.map((sq) => (
                      <option key={sq.id} value={sq.id}>
                        {sq.name} ({TROOP_LABELS[sq.troopType]} · {sq.troopsCount.toLocaleString()}명)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="text-center text-[10px] text-amber-200/90">
                  출진 가능한 부대가 없습니다 (편성에서 병력 100+ 배치 필요)
                </p>
              )}
            </div>
          )}
        </section>

        {/* ============================================================
            우측: 5대 성 전용 세로 명령 스택 [행군 · 동원 · 징병 · 보급품 생산 · 위탁]
           ============================================================ */}
        <section className="flex flex-row gap-1.5 overflow-x-auto md:col-span-3 md:flex-col">
          <CityCommandButton
            icon={
              garrisonStatus.isUnderSiege ? (
                <Flame className="h-4 w-4 text-orange-300" />
              ) : (
                <Swords className="h-4 w-4 text-amber-300" />
              )
            }
            label={isOwnerMine ? "성채 주둔" : "공성 출진"}
            sub={
              isOwnerMine
                ? "성채 방어 주둔 이동"
                : !attackCheck.ok
                  ? "보호막 대기"
                  : isAdjacentToCity
                    ? `수비 ${garrisonStatus.aliveSquads}부대 즉시 공격`
                    : roadStepCount > 0
                      ? `도로 ${roadStepCount}칸 자동 연결 공성`
                      : "인접 영토 필요"
            }
            disabled={isPending || !activeSquad || (!isOwnerMine && !attackCheck.ok)}
            highlight
            onClick={() => {
              if (!activeSquad) return;
              soundEngine.playMarchCavalry();
              onDispatchMarch(activeSquad.id, city.centerQ, city.centerR, false);
            }}
          />
          {onContributeCityConvoy && (
            <CityCommandButton
              icon={<Flame className="h-4 w-4 text-orange-300" />}
              label="충차 호위 보급"
              sub={`${city.convoyProgress ?? 0}/${city.convoyTarget ?? 100} · 식${SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.food.toLocaleString()}·목${SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.wood}·철${SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.iron.toLocaleString()}`}
              disabled={isPending || !myPlayer}
              onClick={() => {
                soundEngine.playWarDrum();
                onContributeCityConvoy(city.id);
              }}
            />
          )}
          <CityCommandButton
            icon={<Flag className="h-4 w-4 text-emerald-300" />}
            label="동원"
            sub={myPlayer?.allianceId ? "동맹 공성 집결" : "동맹 가입 필요"}
            disabled={isPending || !myPlayer}
            onClick={() => {
              soundEngine.playRallyHorn();
              if (myPlayer?.allianceId && onCreateRally && activeSquad) {
                onCreateRally({
                  squadId: activeSquad.id,
                  targetQ: tile.q,
                  targetR: tile.r,
                  targetName: city.name,
                  targetCityId: city.id,
                });
              } else {
                onOpenRallyModal();
              }
            }}
          />
          <CityCommandButton
            icon={<Users className="h-4 w-4 text-sky-300" />}
            label="징병"
            sub="병영 즉시 징병"
            disabled={!myPlayer}
            onClick={() => {
              soundEngine.playClick();
              onOpenRecruit();
            }}
          />
          <CityCommandButton
            icon={<Package className="h-4 w-4 text-amber-200" />}
            label="보급품 생산"
            sub={garrisonedSupplySquad && onFieldSupply ? "주둔 부대 야전 보급" : "내정 보급 · 징병 관리"}
            disabled={isPending || !myPlayer}
            onClick={() => {
              soundEngine.playClick();
              if (garrisonedSupplySquad && onFieldSupply) {
                onFieldSupply(garrisonedSupplySquad.id);
              } else {
                onOpenRecruit();
              }
            }}
          />
          <CityCommandButton
            icon={<Sparkles className="h-4 w-4 text-purple-300" />}
            label="위탁"
            sub="관직 · 자동 위탁"
            disabled={!myPlayer}
            onClick={() => {
              soundEngine.playClick();
              onOpenEntrust();
            }}
          />
        </section>
      </div>
    </div>
  );
}

function MetricRow({
  label,
  value,
  accent = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[#AEB9C6]">{label}</span>
      <span className={`font-mono font-bold ${accent ? "text-amber-300" : "text-[#EFE7D6]"}`}>
        {value}
      </span>
    </div>
  );
}

function CityCommandButton({
  icon,
  label,
  sub,
  disabled,
  highlight = false,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly sub: string;
  readonly disabled?: boolean;
  readonly highlight?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-w-[108px] flex-1 items-center gap-2.5 rounded-[3px] border px-3 py-2.5 text-left shadow-lg transition md:min-w-0 md:flex-none ${
        highlight
          ? "border-[#E8CFA0]/80 bg-gradient-to-r from-[#3C2F1C]/95 via-[#28241C]/95 to-[#161B22]/95 text-[#FFF3D1] hover:brightness-115"
          : "border-[#566478]/65 bg-gradient-to-r from-[#232B36]/95 to-[#141A22]/95 text-[#EFE7D6] hover:border-[#DFC186]/75"
      } disabled:opacity-45`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#BDA06E]/35 bg-black/45">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-black tracking-wide">{label}</p>
        <p className="truncate text-[9.5px] text-[#AEB9C6]">{sub}</p>
      </div>
    </button>
  );
}
