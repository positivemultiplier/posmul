"use client";

import React, { useState } from "react";
import {
  Lock,
  CheckCircle2,
  BarChart3,
  Users,
  Sparkles,
  ShieldCheck,
  Gift,
  ArrowRight,
  FileBarChart2,
} from "lucide-react";
import { SponsorYoutubePlayer } from "./SponsorYoutubePlayer";

interface FeatureOption {
  id: string;
  label: string;
  spec: string;
  baseVotes: number;
}

const PRODUCT_FEATURES: FeatureOption[] = [
  { id: "weight", label: "초경량 980g 휴대성", spec: "기존 동급 대비 22% 경량화", baseVotes: 168 },
  { id: "battery", label: "48시간 초장시간 배터리", spec: "1회 충전 2박 3일 사용", baseVotes: 214 },
  { id: "design", label: "미니멀 알루미늄 디자인", spec: "3종 매트 컬러 마감", baseVotes: 89 },
  { id: "price", label: "출시가 19만 원대 가성비", spec: "경쟁작 대비 30% 낮은 가격", baseVotes: 142 },
];

export function DraftBPredictiveSurvey() {
  const [unlocked, setUnlocked] = useState(false);
  const [myOpinionId, setMyOpinionId] = useState<string | null>(null);
  const [brandLift, setBrandLift] = useState<"UP" | "SAME" | "DOWN">("UP");
  const [crowdPickId, setCrowdPickId] = useState<string | null>(null);
  const [stakePmp, setStakePmp] = useState(300);
  const [confidence, setConfidence] = useState(75);
  const [consentChecked, setConsentChecked] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const totalVotes =
    PRODUCT_FEATURES.reduce((sum, f) => sum + f.baseVotes, 0) + (submitted ? 1 : 0);

  const getVoteCount = (id: string) => {
    const base = PRODUCT_FEATURES.find((f) => f.id === id)?.baseVotes ?? 0;
    return submitted && myOpinionId === id ? base + 1 : base;
  };

  const handleSubmit = () => {
    if (!unlocked || !myOpinionId || !crowdPickId || !consentChecked) return;
    setSubmitted(true);
  };

  const handleReset = () => {
    setUnlocked(false);
    setMyOpinionId(null);
    setCrowdPickId(null);
    setSubmitted(false);
  };

  const myOpinionLabel =
    PRODUCT_FEATURES.find((f) => f.id === myOpinionId)?.label ?? "";
  const crowdPickLabel =
    PRODUCT_FEATURES.find((f) => f.id === crowdPickId)?.label ?? "";

  return (
    <div className="space-y-6">
      {/* 상단: YouTube 광고 플레이어 + 3줄 균형 제품 브리핑 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <SponsorYoutubePlayer
            defaultVideoId="dQw4w9WgXcQ"
            requiredSeconds={30}
            rewardPmp={50}
            sponsorName="B전자 신제품팀"
            donationCause="시민 500명 참여 달성 시 보육원 국산 K-물품 직배송 + GRI 413 증빙"
            unlocked={unlocked}
            onUnlock={() => setUnlocked(true)}
            onReset={handleReset}
          />
        </div>

        {/* 우측 5컬럼: 3줄 제품 균형 브리핑 + B2B 3-in-1 구조 안내 */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-[#111520] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-300 text-[11px] font-black">
                2-Step 예측형 설문 (3-in-1)
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                현재 {totalVotes}명 참여 중
              </span>
            </div>

            <h2 className="text-lg font-black text-white leading-snug break-keep">
              "B전자 신제품 런칭! 내 솔직한 평가와 대중 1위 기능을 모두 맞혀라"
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-emerald-950/35 border border-emerald-500/25 space-y-1">
                <div className="font-black text-emerald-300">핵심 강점 (제조사 발표)</div>
                <p className="text-slate-300">
                  • 980g 초경량 바디 + 48시간 배터리 지속시간 동시 구현
                </p>
                <p className="text-slate-300">
                  • 19만 원대 공격적 출시가로 입문자 진입장벽 대폭 인하
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/25 space-y-1">
                <div className="font-black text-amber-300">소비자 체크 포인트 (균형 시각)</div>
                <p className="text-slate-300">
                  • 초경량 설계로 방수 등급은 생활방수(IPX4) 수준, 전용 액세서리 별매
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-white/[0.06] p-3.5 text-[11px] text-slate-400 space-y-1">
              <div className="text-slate-200 font-bold flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5 text-emerald-400" />
                <span>왜 설문 + 예측이 결합되었나요?</span>
              </div>
              <p className="leading-relaxed">
                Step 1에서 내 취향을 솔직히 답하고, Step 2에서 &apos;전체 시민 1위&apos;를 맞히면 적중자에게 스폰서 공익 풀에서 <strong className="text-emerald-300">PMC(기부 지정권)</strong>가 지급됩니다.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 하단: 2-Step 인터랙티브 카드 */}
      {!unlocked ? (
        <div className="rounded-3xl bg-amber-950/35 border border-amber-500/30 p-8 text-center space-y-2">
          <Lock className="w-6 h-6 text-amber-400 mx-auto" />
          <div className="text-sm font-black text-amber-200">
            상단 신제품 광고를 30초 시청하면 Step 1 & Step 2가 열립니다!
          </div>
          <p className="text-xs text-slate-400">
            상단 영상 아래 &apos;데모 즉시 완료&apos; 버튼을 누르면 30초를 기다리지 않고 바로 2-Step 체험이 가능합니다.
          </p>
        </div>
      ) : !submitted ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Step 1: 내 솔직한 평가 (설문 파트) */}
          <div className="rounded-3xl bg-[#111520] border border-sky-500/30 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 text-[11px] font-black">
                STEP 1 · 내 솔직한 평가 (설문)
              </span>
              {myOpinionId && (
                <span className="text-[11px] text-emerald-400 font-bold">✓ 선택 완료</span>
              )}
            </div>

            <h3 className="text-base font-black text-white">
              영상을 본 당신이 가장 매력적으로 느낀 포인트 1가지는?
            </h3>

            <div className="space-y-2.5">
              {PRODUCT_FEATURES.map((feat) => {
                const active = myOpinionId === feat.id;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setMyOpinionId(feat.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition flex items-center justify-between gap-3 ${
                      active
                        ? "bg-sky-500/20 border-sky-400 text-white shadow-md"
                        : "bg-slate-950/60 border-white/[0.08] text-slate-300 hover:border-sky-400/40"
                    }`}
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-black">{feat.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{feat.spec}</div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                        active ? "border-sky-400 bg-sky-400" : "border-slate-600"
                      }`}
                    >
                      {active && <div className="w-2 h-2 rounded-full bg-slate-950" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 광고 브리핑 후 관심도 변화 (Persuasion Lift 측정) */}
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              <div className="text-xs font-bold text-slate-300">
                광고·브리핑을 본 뒤 이 제품에 대한 구매 관심이 변했나요?
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "UP" as const, label: "관심 높아짐 ↑" },
                  { key: "SAME" as const, label: "비슷함 ─" },
                  { key: "DOWN" as const, label: "아쉬움 ↓" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setBrandLift(opt.key)}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      brandLift === opt.key
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                        : "bg-slate-950/60 border-white/[0.08] text-slate-400"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2: 대중 1위 맞히기 (예측 게임 파트) */}
          <div className="rounded-3xl bg-[#111520] border border-amber-500/30 p-5 sm:p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30 text-[11px] font-black">
                  STEP 2 · 대중 1위 예측 (적중 시 PMC)
                </span>
                <span className="text-[11px] text-slate-400">내 취향과 달라도 OK!</span>
              </div>

              <h3 className="text-base font-black text-white">
                그렇다면 전체 참여자 중 가장 많은 표를 받을 1위 포인트는?
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                {PRODUCT_FEATURES.map((feat) => {
                  const active = crowdPickId === feat.id;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => setCrowdPickId(feat.id)}
                      className={`p-3.5 rounded-2xl border text-left transition ${
                        active
                          ? "bg-amber-500 text-slate-950 border-amber-400 font-black shadow-lg"
                          : "bg-slate-950/60 border-white/[0.08] text-slate-300 hover:border-amber-400/40"
                      }`}
                    >
                      <div className="text-xs font-black">{feat.label}</div>
                      <div
                        className={`text-[10px] mt-1 ${
                          active ? "text-slate-800" : "text-slate-500"
                        }`}
                      >
                        1위 득표 예측
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 참여 PMP + 확신도 */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold">참여 PMP</span>
                  <div className="flex gap-1.5">
                    {[100, 300, 500, 1000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setStakePmp(v)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                          stakePmp === v
                            ? "bg-amber-400 text-slate-950 border-amber-300"
                            : "bg-slate-900 text-slate-400 border-white/[0.08]"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold">내 확신도 (메타인지)</span>
                  <div className="flex gap-1.5">
                    {[60, 75, 90].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setConfidence(c)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                          confidence === c
                            ? "bg-sky-400 text-slate-950 border-sky-300"
                            : "bg-slate-900 text-slate-400 border-white/[0.08]"
                        }`}
                      >
                        {c}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-3">
              {/* ADR-007 제로파티 익명 통계 동의 */}
              <label className="flex items-start gap-2 text-[11px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-900 text-emerald-500"
                />
                <span>
                  개인 식별 없이 <strong className="text-slate-200">익명 집계 통계</strong>로만 리서치 리포트에 활용됨에 동의합니다. (정치/토론 로그 미연동)
                </span>
              </label>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!myOpinionId || !crowdPickId || !consentChecked}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-sm shadow-xl inline-flex items-center justify-center gap-2 transition"
              >
                <span>내 평가 저장 & 대중 1위 예측 참여하기</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* 제출 완료: 유저 메타인지 비교 + 기업 납품용 익명 통계 리포트 미리보기 */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 좌측: 유저 결과 (내 취향 vs 대중 현재 집계) */}
          <div className="rounded-3xl bg-emerald-950/35 border border-emerald-500/40 p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-300 font-black text-base">
              <CheckCircle2 className="w-5 h-5" />
              <span>2-Step 평가 & 대중 1위 예측 참여 완료!</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-sky-500/25 space-y-1">
                <div className="text-slate-400">Step 1 · 내 취향</div>
                <div className="text-sky-300 font-black">{myOpinionLabel}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-amber-500/25 space-y-1">
                <div className="text-slate-400">Step 2 · 내 대중 1위 예측</div>
                <div className="text-amber-300 font-black">
                  {crowdPickLabel} ({stakePmp} PMP · {confidence}%)
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                <span>현재까지 시민 {totalVotes}명의 실시간 선택 분포</span>
              </div>
              {PRODUCT_FEATURES.map((feat) => {
                const count = getVoteCount(feat.id);
                const pct = Math.round((count / totalVotes) * 100);
                return (
                  <div key={feat.id} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-200 font-semibold">{feat.label}</span>
                      <span className="font-mono text-slate-400">
                        {pct}% ({count}명)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full ${
                          crowdPickId === feat.id ? "bg-amber-400" : "bg-sky-500/70"
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 우측: B2B 기업 담당자에게 실제 납품될 3-in-1 익명 리포트 미리보기 */}
          <div className="rounded-3xl bg-[#111520] border border-purple-500/35 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-purple-300 font-black text-sm">
                <FileBarChart2 className="w-4 h-4" />
                <span>기업 납품용 3-in-1 익명 리포트 미리보기</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                200~300만 원 파일럿 산출물
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/[0.06]">
                <div className="text-[10px] text-slate-400">30초 완시청</div>
                <div className="text-lg font-black text-white font-mono">{totalVotes}명</div>
                <div className="text-[10px] text-emerald-400">VTR 100% 검증</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/[0.06]">
                <div className="text-[10px] text-slate-400">광고 설득 효과</div>
                <div className="text-lg font-black text-emerald-400 font-mono">+34%p</div>
                <div className="text-[10px] text-slate-400">관심 상승 응답</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/[0.06]">
                <div className="text-[10px] text-slate-400">연계 공익 기부</div>
                <div className="text-lg font-black text-amber-300 font-mono">GRI 413</div>
                <div className="text-[10px] text-slate-400">K-물품 직배송</div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/70 border border-white/[0.06] p-4 space-y-2 text-xs text-slate-300">
              <div className="font-bold text-white flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-purple-400" />
                <span>핵심 인사이트 자동 요약 (익명 통계)</span>
              </div>
              <p className="leading-relaxed">
                • 소비자 선호 1위는 <strong className="text-sky-300">&apos;48시간 배터리(35%)&apos;</strong>이며, 특히 상위 보정 예측가 그룹은 <strong className="text-amber-300">&apos;19만 원대 가성비&apos;</strong>의 흥행 파급력을 일반 평균 대비 1.4배 높게 평가했습니다.
              </p>
              <p className="text-[11px] text-slate-500 flex items-center gap-1 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>개인정보 비식별 완료 · 정치/아고라 로그 완전 격리 (ADR-007)</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-purple-300/90">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>기업 마케팅팀(제품 검증) + ESG팀(K-물품 기부 증빙)을 한 번에 설득하는 구조입니다.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
