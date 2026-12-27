import { PREDICTION_AMBIENT_BG } from "../../bounded-contexts/prediction/presentation/utils/prediction-visual-theme";

/**
 * Prediction Layout
 *
 * Layout for prediction domain - 에디토리얼 다크 글래스 & 상단 오로라 앰비언트 배경 적용
 */
interface PredictionLayoutProps {
  children: React.ReactNode;
}

export default function PredictionLayout({ children }: PredictionLayoutProps) {
  return (
    <div className="relative min-h-screen bg-[#090b12] text-slate-100 overflow-x-hidden">
      {/* 전역 최상단 에디토리얼 오로라 앰비언트 캔버스 (별빛·오로라 광채 보존 + 하단 자연 페이드) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[620px] overflow-hidden z-0"
      >
        <div
          className="absolute inset-0 bg-cover bg-top bg-no-repeat opacity-[0.52] scale-105"
          style={{ backgroundImage: `url('${PREDICTION_AMBIENT_BG}')` }}
        />
        <div className="absolute -top-24 left-1/5 w-[520px] h-[280px] rounded-full bg-sky-400/18 blur-3xl" />
        <div className="absolute -top-12 right-1/5 w-[480px] h-[260px] rounded-full bg-fuchsia-400/14 blur-3xl" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090b12]/10 via-[#090b12]/62 to-[#090b12]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_30%,#090b12_94%)]" />
      </div>

      <main className="relative z-10">{children}</main>
    </div>
  );
}
