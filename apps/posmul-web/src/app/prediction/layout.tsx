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
      {/* 전역 최상단 에디토리얼 오로라 앰비언트 캔버스 (가독성 보존용 다중 암전 비네팅) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden z-0"
      >
        <div
          className="absolute inset-0 bg-cover bg-top bg-no-repeat opacity-[0.34] scale-105"
          style={{ backgroundImage: `url('${PREDICTION_AMBIENT_BG}')` }}
        />
        <div className="absolute -top-24 left-1/4 w-[480px] h-[260px] rounded-full bg-sky-500/12 blur-3xl" />
        <div className="absolute -top-16 right-1/4 w-[420px] h-[240px] rounded-full bg-amber-500/10 blur-3xl" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090b12]/25 via-[#090b12]/72 to-[#090b12]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_25%,#090b12_92%)]" />
      </div>

      <main className="relative z-10">{children}</main>
    </div>
  );
}
