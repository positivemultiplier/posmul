"use client";

import Link from "next/link";
import { useState } from "react";
import {
  run30v30AiSeasonSimulation,
  type Season30v30QaReport,
} from "@/domain/services/ai-30v30-qa-simulator";

export default function QaSimPage() {
  const [seed, setSeed] = useState<number>(20261226);
  const [agentsPerSide, setAgentsPerSide] = useState<number>(30);
  const [totalTicks, setTotalTicks] = useState<number>(72);
  const [report, setReport] = useState<Season30v30QaReport | null>(() =>
    run30v30AiSeasonSimulation({ seed: 20261226, totalTicks: 72, agentsPerSide: 30 })
  );
  const [batchSummary, setBatchSummary] = useState<{
    readonly runs: number;
    readonly blueWins: number;
    readonly redWins: number;
    readonly draws: number;
    readonly totalCritical: number;
    readonly totalWarnings: number;
    readonly avgPathSuccessPct: number;
    readonly totalDurationMs: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleRun = (customSeed?: number) => {
    const nextSeed = customSeed ?? seed;
    setSeed(nextSeed);
    const next = run30v30AiSeasonSimulation({
      seed: nextSeed,
      totalTicks,
      agentsPerSide,
    });
    setReport(next);
    setCopied(false);
  };

  const handleRunBatch10 = () => {
    let blueWins = 0;
    let redWins = 0;
    let draws = 0;
    let totalCritical = 0;
    let totalWarnings = 0;
    let pathPctSum = 0;
    let totalDurationMs = 0;
    let lastReport: Season30v30QaReport | null = null;
    for (let i = 0; i < 10; i++) {
      const r = run30v30AiSeasonSimulation({
        seed: seed + i * 7919,
        totalTicks,
        agentsPerSide,
      });
      if (r.winner === "BLUE") blueWins += 1;
      else if (r.winner === "RED") redWins += 1;
      else draws += 1;
      totalCritical += r.criticalCount;
      totalWarnings += r.warningCount;
      pathPctSum += r.pathSuccessRatePct;
      totalDurationMs += r.durationMs;
      lastReport = r;
    }
    if (lastReport) setReport(lastReport);
    setBatchSummary({
      runs: 10,
      blueWins,
      redWins,
      draws,
      totalCritical,
      totalWarnings,
      avgPathSuccessPct: Math.round((pathPctSum / 10) * 10) / 10,
      totalDurationMs,
    });
    setCopied(false);
  };

  const handleCopyJson = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 px-4 py-6 text-stone-100 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-stone-900/90 p-5 shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <span>PosMul SLG · 0원 결정론적 QA 엔진</span>
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                실제 A* 경로 + 공성 주둔지 + 동맹 주둔지 검증
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-black text-amber-100">
              30 vs 30 AI 자동 플레이 &amp; 버그 수집 리포터
            </h1>
            <p className="mt-1 text-xs text-stone-400">
              60명 AI(6대 직업)가 72시간 시즌을 압축 자동 플레이하며 경로 데드락, 자원/병력 음수·NaN,
              공성 정체, 초반 스노우볼 편중, 체력 소프트락을 자동 탐지합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-stone-700 bg-stone-800 px-3.5 py-2 text-xs font-bold text-stone-200 hover:bg-stone-700"
            >
              전장으로 돌아가기
            </Link>
            <button
              type="button"
              onClick={handleCopyJson}
              className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              {copied ? "JSON 리포트 복사됨" : "QA JSON 복사"}
            </button>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-3 rounded-2xl border border-stone-800 bg-stone-900/80 p-4 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-stone-400">진영당 AI 수 (30 = 30v30)</span>
            <input
              type="number"
              min={6}
              max={50}
              value={agentsPerSide}
              onChange={(e) => setAgentsPerSide(Number(e.target.value) || 30)}
              className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm font-bold text-amber-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-stone-400">시즌 압축 틱 (72 = 3일)</span>
            <input
              type="number"
              min={12}
              max={96}
              value={totalTicks}
              onChange={(e) => setTotalTicks(Number(e.target.value) || 72)}
              className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm font-bold text-amber-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-stone-400">시드 (결정론적 재현)</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1)}
              className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm font-bold text-amber-100"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => handleRun(seed)}
              className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-black text-stone-950 hover:bg-amber-400"
            >
              시뮬레이션 실행
            </button>
            <button
              type="button"
              onClick={() => handleRun(Math.floor(Math.random() * 90000000) + 10000000)}
              className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
            >
              랜덤 시드
            </button>
            <button
              type="button"
              onClick={handleRunBatch10}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-black text-emerald-200 hover:bg-emerald-500/25"
            >
              10연속 배치 QA
            </button>
          </div>
        </section>

        {batchSummary && (
          <section className="rounded-2xl border border-emerald-500/35 bg-emerald-950/35 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-emerald-200">
                10연속 다중 시드 스트레스 테스트 ({batchSummary.runs * agentsPerSide * 2} AI-시즌 검증 완료 · {batchSummary.totalDurationMs}ms)
              </span>
              <span className="text-emerald-300">
                승률 밸런스: 청군 {batchSummary.blueWins}승 / 적군 {batchSummary.redWins}승 / 무승부 {batchSummary.draws} · 평균 A* 성공률 {batchSummary.avgPathSuccessPct}% · 치명 오류 {batchSummary.totalCritical}건 · 경고 {batchSummary.totalWarnings}건
              </span>
            </div>
          </section>
        )}

        {report && (
          <>
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5">
                <div className="text-[11px] font-semibold text-stone-400">QA 종합 판정</div>
                <div
                  className={`mt-1 text-lg font-black ${
                    report.healthVerdict === "HEALTHY"
                      ? "text-emerald-400"
                      : report.healthVerdict === "NEEDS_TUNING"
                        ? "text-amber-300"
                        : "text-rose-400"
                  }`}
                >
                  {report.healthVerdict === "HEALTHY"
                    ? "정상 (버그 0)"
                    : report.healthVerdict === "NEEDS_TUNING"
                      ? `주의 (${report.warningCount}건)`
                      : `치명 오류 (${report.criticalCount}건)`}
                </div>
                <div className="mt-0.5 text-[11px] text-stone-500">소요 {report.durationMs}ms</div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5">
                <div className="text-[11px] font-semibold text-stone-400">승리 진영 (점수)</div>
                <div className="mt-1 text-lg font-black text-sky-300">
                  {report.winner === "BLUE" ? "청군 승" : report.winner === "RED" ? "적군 승" : "무승부"}
                </div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  청 {report.blueScore.toLocaleString()} vs 적 {report.redScore.toLocaleString()}
                </div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5">
                <div className="text-[11px] font-semibold text-stone-400">A* 경로 성공률</div>
                <div className="mt-1 text-lg font-black text-emerald-300">{report.pathSuccessRatePct}%</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  총 {report.totalPathChecks.toLocaleString()}회 장애물 우회 검증
                </div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5">
                <div className="text-[11px] font-semibold text-stone-400">공성/동맹 주둔지</div>
                <div className="mt-1 text-lg font-black text-amber-300">
                  공성 {report.siegeCampsBuilt} · 동맹 {report.allianceCampsBuilt}
                </div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  함락된 낙양 성문 {report.gatesBreached}개
                </div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3.5">
                <div className="text-[11px] font-semibold text-stone-400">총 점령 영토</div>
                <div className="mt-1 text-lg font-black text-stone-100">
                  {(report.blueTiles + report.redTiles).toLocaleString()}칸
                </div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  청 {report.blueTiles} · 적 {report.redTiles}
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-800 bg-stone-900/85 p-4">
                <h2 className="text-sm font-black text-rose-300">
                  자동 수집된 버그 / 이상 징후 ({report.anomalies.length}건)
                </h2>
                {report.anomalies.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    60명 AI 풀 시즌 플레이 동안 경로 데드락, 자원 NaN/음수, 공성 정체, 체력 소프트락 등
                    오류가 0건 검출되었습니다.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
                    {report.anomalies.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-stone-700/80 bg-stone-950/90 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                              item.severity === "CRITICAL"
                                ? "bg-rose-500/25 text-rose-300"
                                : "bg-amber-500/25 text-amber-200"
                            }`}
                          >
                            {item.severity} · {item.code}
                          </span>
                          <span className="text-[10px] text-stone-500">
                            Tick {item.tick} · {item.actorId}
                          </span>
                        </div>
                        <p className="mt-1.5 font-semibold text-stone-200">{item.message}</p>
                        <p className="mt-1 text-[11px] text-sky-300">권장 조치: {item.recommendation}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-stone-800 bg-stone-900/85 p-4">
                  <h2 className="text-sm font-black text-amber-200">6대 직업별 평균 성과 (밸런스 체크)</h2>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {report.classStats.map((cs) => (
                      <div
                        key={cs.classRole}
                        className="rounded-xl border border-stone-800 bg-stone-950/90 p-2.5 text-xs"
                      >
                        <div className="font-black text-amber-300">{cs.classRole}</div>
                        <div className="mt-1 text-[11px] text-stone-300">평균 영토 {cs.avgTiles}칸</div>
                        <div className="text-[11px] text-stone-400">
                          평균 공성 {cs.avgSiegeDamage.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          전투력 {cs.avgPower.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-800 bg-stone-900/85 p-4">
                  <h2 className="text-sm font-black text-sky-200">주요 시즌 타임라인</h2>
                  <ul className="mt-2.5 space-y-1.5 text-xs">
                    {report.timeline.map((ev, idx) => (
                      <li
                        key={`${ev.tick}-${idx}`}
                        className="flex items-start gap-2 rounded-lg bg-stone-950/70 px-2.5 py-1.5"
                      >
                        <span className="shrink-0 font-mono text-[10px] font-bold text-amber-400">
                          T{String(ev.tick).padStart(2, "0")}
                        </span>
                        <span className="text-stone-200">{ev.headline}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
