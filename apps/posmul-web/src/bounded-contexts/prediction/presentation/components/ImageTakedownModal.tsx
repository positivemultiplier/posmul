"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flag, ShieldAlert, X } from "lucide-react";

interface ImageTakedownModalProps {
  readonly gameId: string;
  readonly gameTitle: string;
}

const REASON_OPTIONS = [
  { value: "PORTRAIT_RIGHTS", label: "초상권·인물 이미지 교체 요청" },
  { value: "COPYRIGHT", label: "저작권 권리자 게시중단 요청" },
  { value: "TRADEMARK", label: "상표권·브랜드 로고 교체 요청" },
  { value: "INAPPROPRIATE", label: "이슈와 무관하거나 부적절한 이미지" },
  { value: "OTHER", label: "기타 이미지 교체 요청" },
] as const;

/**
 * 권리자·유저의 초상권/저작권 이미지 교체 요청(Notice & Takedown) 모달
 * - 접수 즉시 해당 게임의 커스텀 이미지를 삭제하고 안전한 카테고리 기본 실사로 자동 교체합니다.
 */
export function ImageTakedownModal({
  gameId,
  gameTitle,
}: ImageTakedownModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reasonType, setReasonType] = useState<string>("PORTRAIT_RIGHTS");
  const [reporterContact, setReporterContact] = useState("");
  const [reasonDetail, setReasonDetail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDoneMsg(null);

    startTransition(async () => {
      try {
        const res = await fetch("/api/prediction/image-takedown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId,
            reasonType,
            reporterContact,
            reasonDetail,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          message?: string;
          error?: string;
        };
        if (res.ok && data.success) {
          setDoneMsg(
            data.message ??
              "즉시 안전한 기본 배경 이미지로 교체되었습니다."
          );
          router.refresh();
          return;
        }
        setErrorMsg(data.error ?? "요청 처리에 실패했습니다.");
      } catch (err) {
        void err;
        setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setErrorMsg(null);
          setDoneMsg(null);
        }}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/60 hover:bg-slate-900/90 border border-white/[0.08] text-[10.5px] font-semibold text-slate-400 hover:text-slate-200 transition"
        title="초상권·저작권 등 배경 이미지 교체 요청"
      >
        <Flag className="w-3 h-3" />
        <span>이미지 교체 요청</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#0f1524] border border-white/15 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-black text-white">
                    배경 이미지 즉시 교체 요청 (Notice &amp; Takedown)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                    대상 의제: {gameTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {doneMsg ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3.5 text-xs text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{doneMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
                >
                  확인
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <p className="text-[11.5px] text-slate-300 leading-relaxed bg-slate-950/60 border border-white/[0.06] rounded-xl p-3">
                  초상권·저작권 등 권리 보호 또는 부적절 사유로 교체를 요청하시면,
                  접수 즉시 해당 이미지를 서버에서 삭제하고 안전한 기본 에디토리얼
                  배경으로 자동 전환합니다.
                </p>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    요청 사유
                  </label>
                  <select
                    value={reasonType}
                    onChange={(e) => setReasonType(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    회신 받을 이메일 또는 연락처
                  </label>
                  <input
                    type="text"
                    required
                    value={reporterContact}
                    onChange={(e) => setReporterContact(e.target.value)}
                    placeholder="example@domain.com"
                    className="w-full rounded-xl bg-slate-950 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    상세 사유 (5자 이상)
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={reasonDetail}
                    onChange={(e) => setReasonDetail(e.target.value)}
                    placeholder="교체가 필요한 구체적인 사유를 간단히 적어주세요."
                    className="w-full rounded-xl bg-slate-950 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-none"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200 font-semibold">
                    {errorMsg}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-black text-slate-950 transition"
                  >
                    {isPending ? "즉시 교체 중..." : "접수 및 즉시 교체"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
