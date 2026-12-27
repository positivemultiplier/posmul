"use client";

/**
 * 《삼국지: 난세격전》 스타일 따뜻한 등불 목재 원형 탁자 + 고전 엽전 + 용운 문양 메달리온 공용 비주얼
 */
export function GachaTabletopBackdrop({
  intensity = "NORMAL",
}: {
  readonly intensity?: "NORMAL" | "IGNITED";
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* 따뜻한 등불 목재 탁자 그라데이션 */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            intensity === "IGNITED"
              ? "radial-gradient(ellipse at 50% 48%, #6D4E24 0%, #3A2917 40%, #17110B 76%, #090604 100%)"
              : "radial-gradient(ellipse at 50% 46%, #4E3C2A 0%, #2D2218 42%, #16100B 76%, #090604 100%)",
        }}
      />

      {/* 중앙 원형 조각 청동 쟁반(탁자 위 원반) */}
      <div className="absolute left-1/2 top-1/2 h-[390px] w-[390px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#C6A266]/22 bg-[radial-gradient(circle_at_center,rgba(98,74,46,0.34)_0%,rgba(30,22,15,0.5)_68%,rgba(12,9,6,0.72)_100%)] shadow-[0_32px_90px_rgba(0,0,0,0.85),inset_0_0_56px_rgba(0,0,0,0.68)] sm:h-[520px] sm:w-[520px]">
        <div className="absolute inset-3.5 rounded-full border border-[#DFC186]/16" />
        <div className="absolute inset-7 rounded-full border border-dashed border-[#BFA06B]/14" />
        {/* 점화 시 탁자 위로 퍼지는 황금빛 반사광 */}
        <div
          className={`absolute inset-0 rounded-full transition-opacity duration-300 ${
            intensity === "IGNITED" ? "opacity-100" : "opacity-20"
          }`}
          style={{
            background:
              "radial-gradient(circle at center, rgba(254,240,138,0.42) 0%, rgba(245,158,11,0.18) 46%, transparent 74%)",
          }}
        />
      </div>

      {/* 쟁반 가장자리 고전 엽전(동전) 장식 */}
      <div className="absolute bottom-[18%] right-[16%] hidden sm:block">
        <div className="relative h-16 w-32 opacity-65">
          <div className="absolute left-1 top-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#C7A46B] bg-gradient-to-br from-[#84663A] to-[#4A3820] shadow-[0_6px_14px_rgba(0,0,0,0.8)]">
            <div className="h-2.5 w-2.5 border border-[#C7A46B] bg-[#1A130C]" />
          </div>
          <div className="absolute left-7 top-6 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#D6B57B] bg-gradient-to-br from-[#967444] to-[#564124] shadow-[0_6px_14px_rgba(0,0,0,0.85)]">
            <div className="h-2.5 w-2.5 border border-[#D6B57B] bg-[#1A130C]" />
          </div>
          <div className="absolute left-16 top-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#B3915B] bg-gradient-to-br from-[#755A33] to-[#3E2E1A] shadow-[0_6px_12px_rgba(0,0,0,0.75)]">
            <div className="h-2 w-2 border border-[#B3915B] bg-[#1A130C]" />
          </div>
        </div>
      </div>

      {/* 좌하단 미세 엽전 1쌍 */}
      <div className="absolute bottom-[22%] left-[15%] hidden sm:block">
        <div className="relative h-12 w-20 opacity-45">
          <div className="absolute left-0 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#B3915B] bg-gradient-to-br from-[#735832] to-[#3A2B17] shadow-[0_6px_14px_rgba(0,0,0,0.8)]">
            <div className="h-2 w-2 border border-[#B3915B] bg-[#16100B]" />
          </div>
          <div className="absolute left-6 top-5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C8A66E] bg-gradient-to-br from-[#86683C] to-[#47351D] shadow-[0_6px_14px_rgba(0,0,0,0.85)]">
            <div className="h-2 w-2 border border-[#C8A66E] bg-[#16100B]" />
          </div>
        </div>
      </div>

      {/* 상단/하단 촛불 비네트 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 50%, transparent 48%, rgba(5,3,2,0.72) 100%)",
        }}
      />
    </div>
  );
}

/** 카드 뒷면 중앙 고전 용운(龍雲) 문양 메달리온 SVG */
export function GachaDragonMedallion({
  state,
}: {
  readonly state: "DORMANT" | "CHARGING" | "BLAZE";
}) {
  const stroke =
    state === "BLAZE" ? "#FFFDF0" : state === "CHARGING" ? "#FDE047" : "#A68B5C";
  const fill =
    state === "BLAZE"
      ? "rgba(255,253,230,0.55)"
      : state === "CHARGING"
        ? "rgba(250,204,21,0.34)"
        : "rgba(166,139,92,0.12)";

  return (
    <svg
      viewBox="0 0 120 120"
      className={`h-24 w-24 transition-all duration-300 sm:h-28 sm:w-28 ${
        state === "BLAZE"
          ? "scale-125 drop-shadow-[0_0_32px_rgba(255,251,210,1)]"
          : state === "CHARGING"
            ? "animate-gacha-seal-ignite scale-110 drop-shadow-[0_0_24px_rgba(250,204,21,0.95)]"
            : "opacity-80"
      }`}
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="46"
        stroke={stroke}
        strokeWidth="1.2"
        strokeDasharray="4 4"
        opacity={state === "DORMANT" ? 0.45 : 0.92}
      />
      <circle
        cx="60"
        cy="60"
        r="36"
        stroke={stroke}
        strokeWidth="1.8"
        opacity={state === "DORMANT" ? 0.6 : 0.98}
      />
      <path
        d="M60 15 C74 26, 80 39, 69 50 C84 48, 95 59, 88 74 C79 67, 68 69, 66 82 C73 93, 62 106, 49 99 C54 86, 47 75, 34 75 C23 75, 19 62, 28 51 C39 56, 48 49, 48 36 C46 24, 52 17, 60 15 Z"
        stroke={stroke}
        strokeWidth="2.2"
        fill={fill}
      />
      <circle cx="60" cy="60" r="10" stroke={stroke} strokeWidth="2" />
      <circle cx="60" cy="60" r="4.5" fill={stroke} />
    </svg>
  );
}
