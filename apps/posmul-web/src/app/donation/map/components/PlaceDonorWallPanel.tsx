"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  MapPin,
  PackageCheck,
  QrCode,
  ShieldCheck,
  Heart,
  Sparkles,
  Users,
  X,
  MessageCircleHeart,
  Send,
  Lock,
  CheckCircle2,
  Building2,
} from "lucide-react";
import type { DonorWallMember, ImpactPlaceItem } from "../data/impact-map-samples";

interface PlaceDonorWallPanelProps {
  place: ImpactPlaceItem;
  extraDonors: DonorWallMember[];
  onAddCheer: (placeId: string, message: string, isAnonymous: boolean) => void;
}

/**
 * 시각용 QR 코드 패턴 SVG (프로토타입 현장 명패 스티커용)
 */
function DecorativeQrSvg() {
  const cells = [
    [1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    [1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    [1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0],
    [1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1],
    [1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1],
    [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0],
    [1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1],
    [1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1],
  ];
  return (
    <svg viewBox="0 0 13 13" className="w-24 h-24 bg-white p-1.5 rounded-xl">
      {cells.map((row, y) =>
        row.map((on, x) =>
          on ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={0.92}
              height={0.92}
              rx={0.12}
              fill="#090d16"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function PlaceDonorWallPanel({
  place,
  extraDonors,
  onAddCheer,
}: PlaceDonorWallPanelProps) {
  const [showQrModal, setShowQrModal] = useState(false);
  const [cheerInput, setCheerInput] = useState("");
  const [asAnonymous, setAsAnonymous] = useState(false);

  const mergedDonors = [...extraDonors, ...place.donors];
  const displayDonorCount = place.donorCount + extraDonors.length;
  const isMine = place.myContributionPmc > 0 || extraDonors.length > 0;

  const handleSubmitCheer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cheerInput.trim()) return;
    onAddCheer(place.id, cheerInput.trim(), asAnonymous);
    setCheerInput("");
  };

  return (
    <div className="rounded-3xl bg-[#111520] border border-white/[0.09] p-5 sm:p-6 shadow-2xl space-y-5">
      {/* 상단: 장소 헤더 & QR 명패 버튼 */}
      <div className="space-y-3 pb-4 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                place.status === "DELIVERED"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                  : "bg-sky-500/15 text-sky-300 border-sky-400/35"
              }`}
            >
              {place.status === "DELIVERED"
                ? "✓ 전달 · 설치 인증 완료"
                : `펀딩 진행 중 (${place.fundingPct}%)`}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-bold">
              {place.category}
            </span>
            {isMine && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-black inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>내가 불 밝힌 곳</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>현장 QR 명패 미리보기</span>
          </button>
        </div>

        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-black text-white leading-snug">
            {place.name}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {place.sido} {place.sigungu} {place.dong}
            </span>
            <span>·</span>
            <span className="text-emerald-300/90 font-semibold">{place.verifiedDate}</span>
          </div>
        </div>

        {/* 보호시설 안전 마스킹 안내 배지 */}
        {place.isFuzzyLocation && (
          <div className="p-2.5 rounded-xl bg-indigo-950/50 border border-indigo-400/30 text-[11px] text-indigo-200 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span>
              <strong>아동·수혜자 보호 마스킹 적용:</strong> 안전상 상세 건물 좌표 대신 행정동({place.dong} 일대) 기준으로만 표시됩니다.
            </span>
          </div>
        )}
      </div>

      {/* 전달된 K-물품 & 스폰서 파트너 */}
      <div className="space-y-3">
        <div className="rounded-2xl bg-slate-950/75 border border-white/[0.06] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-white flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-emerald-400" />
              <span>전달된 K-물품 (국내 직배송)</span>
            </span>
            <span className="font-mono text-amber-300 font-bold">
              {place.totalAllocatedPmc.toLocaleString()} PMC 집행
            </span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-200">
            {place.deliveredItems.map((item, idx) => (
              <li key={idx} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {place.sponsorPartner && (
            <div className="pt-2 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-sky-300 font-semibold">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>함께한 파트너: {place.sponsorPartner}</span>
            </div>
          )}
        </div>

        {/* 수혜기관 감사 한마디 */}
        <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/25 p-4 space-y-1.5">
          <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
            <MessageCircleHeart className="w-4 h-4" />
            <span>수혜기관 현장 감사 편지</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            &ldquo;{place.thankYouNote}&rdquo;
          </p>
        </div>
      </div>

      {/* 명예 기부자 월 (Donor Wall — 기부자 리스트!) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-amber-400" />
            <span>이 장소의 명예 기부자 월 ({displayDonorCount}명)</span>
          </h3>
          <span className="text-[11px] text-slate-500">실명 미공개 · 닉네임/익명 선택</span>
        </div>

        <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
          {mergedDonors.map((d) => (
            <div
              key={d.id}
              className={`p-3 rounded-2xl border text-xs space-y-1 transition ${
                d.isMe
                  ? "bg-amber-500/15 border-amber-400/50 shadow-md"
                  : "bg-slate-950/70 border-white/[0.06]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`font-black truncate ${
                      d.isMe ? "text-amber-300" : "text-slate-100"
                    }`}
                  >
                    {d.isMe ? "★ " : ""}
                    {d.nickname}
                  </span>
                  {d.dnaCode && !d.isAnonymous && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px] font-bold">
                      {d.dnaCode}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-emerald-300 font-bold shrink-0">
                  {d.allocatedPmc.toLocaleString()} PMC
                </span>
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                &ldquo;{d.cheerMessage}&rdquo;
              </p>
            </div>
          ))}
        </div>

        {/* 명패 응원 한마디 남기기 체험 */}
        <form onSubmit={handleSubmitCheer} className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>이 장소 명패에 내 응원 한마디 남겨보기 (프로토타입 체험)</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={asAnonymous}
                onChange={(e) => setAsAnonymous(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900"
              />
              <span>익명으로 올리기</span>
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={cheerInput}
              onChange={(e) => setCheerInput(e.target.value)}
              placeholder="현장 QR 명패에 함께 올라갈 응원 메시지를 적어보세요..."
              className="flex-1 bg-slate-950 border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>명패 등재</span>
            </button>
          </div>
        </form>
      </div>

      {/* 하단 법무 안내 & 기부하러 가기 */}
      <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-500 inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>법인 공익예산 집행 명예 기록 (세액공제 비적용 · ADR-001)</span>
        </span>
        <Link
          href="/donation/direct"
          className="text-emerald-400 hover:text-emerald-300 font-bold inline-flex items-center gap-1"
        >
          <Heart className="w-3.5 h-3.5" />
          <span>K-물품 직접 지정하러 가기 →</span>
        </Link>
      </div>

      {/* 오프라인 현장 부착용 'QR 디지털 명패' 미리보기 모달 */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0e1320] border border-amber-400/40 rounded-3xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="space-y-0.5">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" />
                  <span>오프라인 K-물품 부착용 &apos;디지털 명패 QR&apos; &amp; 현장 스캔 미리보기</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  실제 배송되는 제습기·운동화 박스에 아래 QR 스티커를 붙이면, 현장에서 폰으로 찍어 기부자 리스트 전체를 볼 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
              {/* 좌측: 실물 물품에 붙는 방수 스티커/아크릴 현판 시안 */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-[#151c2e] to-slate-950 border-2 border-amber-400/50 p-5 flex flex-col justify-between space-y-4 shadow-xl">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-amber-400 uppercase">
                      PosMul Warmth Plaque
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      방수 QR 스티커 시안
                    </span>
                  </div>
                  <h4 className="text-base font-black text-white leading-snug">
                    이 물품은 PosMul 시민{" "}
                    <span className="text-amber-300">{displayDonorCount}명</span>의
                    지혜로 전달되었습니다
                  </h4>
                  <p className="text-xs text-slate-300">
                    전달처: <strong>{place.name}</strong>
                  </p>
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    {place.deliveredItems[0]}
                  </p>
                </div>

                <div className="flex items-center gap-4 pt-2 border-t border-white/[0.08]">
                  <DecorativeQrSvg />
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div className="font-black text-white">📱 카메라로 스캔해 보세요</div>
                    <p className="text-slate-400 leading-relaxed">
                      함께해 주신 시민 {displayDonorCount}분의 이름과 응원 메시지, 전달 인증 기록을 확인하실 수 있습니다.
                    </p>
                    <div className="font-mono text-[10px] text-sky-400">
                      posmul.com/impact/{place.id}
                    </div>
                  </div>
                </div>
              </div>

              {/* 우측: QR 스캔 시 현장에서 열리는 모바일 엔딩 크레딧 프리뷰 */}
              <div className="rounded-2xl bg-[#070a12] border border-white/[0.12] p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/[0.08]">
                  <span className="font-black text-sky-300">📱 QR 스캔 시 현장 모바일 화면</span>
                  <span className="text-slate-500">비로그인 즉시 열람</span>
                </div>

                <div className="text-center space-y-1 py-1">
                  <div className="text-[10px] text-amber-400 font-black uppercase tracking-widest">
                    THANK YOU · DONOR CREDITS
                  </div>
                  <div className="text-sm font-black text-white">{place.name}</div>
                  {place.sponsorPartner && (
                    <div className="text-[11px] text-emerald-300 font-semibold">
                      {place.sponsorPartner}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
                  {mergedDonors.map((d, idx) => (
                    <div
                      key={`qr-${d.id}`}
                      className={`px-3 py-2 rounded-xl border text-[11px] ${
                        d.isMe
                          ? "bg-amber-500/15 border-amber-400/40"
                          : "bg-slate-900/80 border-white/[0.06]"
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className={d.isMe ? "text-amber-300" : "text-slate-200"}>
                          #{idx + 1} {d.nickname}
                        </span>
                        <span className="text-[10px] text-slate-500">{d.donatedAt}</span>
                      </div>
                      <div className="text-slate-400 mt-0.5">&ldquo;{d.cheerMessage}&rdquo;</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
