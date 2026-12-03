/**
 * 대한민국 온기 지도 (PosMul Impact Map) 프로토타입 데이터 — IDEA-002
 */

export interface DonorWallMember {
  id: string;
  nickname: string;
  dnaCode?: string; // FM 4글자 유형
  allocatedPmc: number;
  cheerMessage: string;
  isMe?: boolean;
  isAnonymous?: boolean;
  donatedAt: string;
}

export interface ImpactPlaceItem {
  id: string;
  name: string;
  sido: string;
  sigungu: string;
  dong: string;
  /** 안전 위치 마스킹 여부 (보호 아동 쉼터 등은 행정동 중심으로 뭉뚱그려 표기) */
  isFuzzyLocation: boolean;
  category: "아동·청소년" | "어르신·돌봄" | "장애인·자립" | "지역사회";
  status: "DELIVERED" | "FUNDING";
  fundingPct: number;
  deliveredItems: string[];
  sponsorPartner?: string;
  totalAllocatedPmc: number;
  donorCount: number;
  myContributionPmc: number; // > 0 이면 '내가 불을 밝힌 장소'
  thankYouNote: string;
  verifiedDate: string;
  /** 전국 SVG 지도 좌표 (viewBox 0 0 420 520 기준) */
  koreaPos: { x: number; y: number };
  /** 광주 5개구 확대 지도 좌표 (viewBox 0 0 420 340 기준, 광주 장소만) */
  gwangjuPos?: { x: number; y: number; gu: "동구" | "서구" | "남구" | "북구" | "광산구" };
  donors: DonorWallMember[];
}

export const IMPACT_MAP_PLACES: ImpactPlaceItem[] = [
  {
    id: "gj-dong-01",
    name: "광주 동구 지산 행복지역아동센터",
    sido: "광주광역시",
    sigungu: "동구",
    dong: "지산동",
    isFuzzyLocation: false,
    category: "아동·청소년",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: [
      "LG 휘센 고효율 제습기 2대 (Made in Korea)",
      "부산 A제화 신학기 튼튼 운동화 14켤레",
    ],
    sponsorPartner: "A테크 코리아 × PosMul 시민 37명",
    totalAllocatedPmc: 840000,
    donorCount: 37,
    myContributionPmc: 42000,
    thankYouNote:
      "장마철마다 지하 학습실이 눅눅해 걱정이 많았는데 제습기 덕분에 아이들이 뽀송한 교실에서 공부합니다. 이름 남겨주신 37분 모두 고맙습니다!",
    verifiedDate: "2026-11-28 설치·영수증 인증 완료",
    koreaPos: { x: 132, y: 374 },
    gwangjuPos: { x: 278, y: 205, gu: "동구" },
    donors: [
      {
        id: "d1",
        nickname: "나 (주권시민)",
        dnaCode: "DCAW",
        allocatedPmc: 42000,
        cheerMessage: "아이들이 건강한 교실에서 마음껏 꿈꾸길 응원합니다!",
        isMe: true,
        donatedAt: "2026-11-24",
      },
      {
        id: "d2",
        nickname: "광주동구_분석가",
        dnaCode: "DMBS",
        allocatedPmc: 65000,
        cheerMessage: "이번 주 경제 예측 맞힌 보람이 여기 있네요. 파이팅!",
        donatedAt: "2026-11-23",
      },
      {
        id: "d3",
        nickname: "주택관리사_김소장",
        dnaCode: "DMBW",
        allocatedPmc: 38000,
        cheerMessage: "우리 동네 아이들 새 신발 신고 신나게 뛰어놀아라~",
        donatedAt: "2026-11-22",
      },
      {
        id: "d4",
        nickname: "익명의 주권시민",
        allocatedPmc: 25000,
        cheerMessage: "작은 정성이지만 보탬이 되길 바랍니다.",
        isAnonymous: true,
        donatedAt: "2026-11-21",
      },
      {
        id: "d5",
        nickname: "무등산호랑이",
        dnaCode: "IMAW",
        allocatedPmc: 19000,
        cheerMessage: "광주 동구 온기 계속 채워가겠습니다!",
        donatedAt: "2026-11-20",
      },
    ],
  },
  {
    id: "gj-seo-01",
    name: "광주 서구 상무동 일대 보호아동 쉼터",
    sido: "광주광역시",
    sigungu: "서구",
    dong: "상무동",
    isFuzzyLocation: true,
    category: "아동·청소년",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: ["국산 친환경 겨울 패딩부츠 10켤레", "학습용 스탠드 조명 8세트"],
    sponsorPartner: "PosMul 시민 24명 공동 집행",
    totalAllocatedPmc: 520000,
    donorCount: 24,
    myContributionPmc: 18000,
    thankYouNote:
      "안전상 주소를 공개할 수 없지만, 보내주신 따뜻한 겨울 신발과 책상 조명 덕분에 아이들 얼굴에 웃음이 활짝 피었습니다.",
    verifiedDate: "2026-11-25 수혜기관 확인서 검증 완료",
    koreaPos: { x: 121, y: 378 },
    gwangjuPos: { x: 196, y: 188, gu: "서구" },
    donors: [
      {
        id: "s1",
        nickname: "나 (주권시민)",
        dnaCode: "DCAW",
        allocatedPmc: 18000,
        cheerMessage: "올겨울 따뜻하게 보내길 바랍니다!",
        isMe: true,
        donatedAt: "2026-11-21",
      },
      {
        id: "s2",
        nickname: "상무지구_슈퍼포캐스터",
        dnaCode: "DCBS",
        allocatedPmc: 54000,
        cheerMessage: "조명 아래에서 멋진 미래를 그려나가세요.",
        donatedAt: "2026-11-19",
      },
      {
        id: "s3",
        nickname: "익명의 주권시민",
        allocatedPmc: 30000,
        cheerMessage: "항상 응원하는 어른들이 곁에 있습니다.",
        isAnonymous: true,
        donatedAt: "2026-11-18",
      },
    ],
  },
  {
    id: "gj-buk-01",
    name: "광주 북구 용봉 어르신 돌봄센터",
    sido: "광주광역시",
    sigungu: "북구",
    dong: "용봉동",
    isFuzzyLocation: false,
    category: "어르신·돌봄",
    status: "FUNDING",
    fundingPct: 87,
    deliveredItems: ["국산 저소음 공기청정기 2대 (목표 600,000 PMC)"],
    sponsorPartner: "B전자 신제품 캠페인 연계",
    totalAllocatedPmc: 522000,
    donorCount: 29,
    myContributionPmc: 0,
    thankYouNote:
      "현재 87%까지 채워졌습니다! 100% 달성 즉시 어르신 쉼터에 공기청정기가 직배송됩니다.",
    verifiedDate: "인가증 사전 검증 완료 · 펀딩 진행 중",
    koreaPos: { x: 136, y: 365 },
    gwangjuPos: { x: 256, y: 122, gu: "북구" },
    donors: [
      {
        id: "b1",
        nickname: "전남대앞_데이터덕후",
        dnaCode: "DCAS",
        allocatedPmc: 45000,
        cheerMessage: "어르신들 맑은 공기 마시며 건강하세요!",
        donatedAt: "2026-12-01",
      },
      {
        id: "b2",
        nickname: "용봉동_키다리",
        dnaCode: "IMBW",
        allocatedPmc: 32000,
        cheerMessage: "마지막 13%도 곧 채워질 겁니다!",
        donatedAt: "2026-11-30",
      },
    ],
  },
  {
    id: "gj-gwangsan-01",
    name: "광주 광산구 수완 다문화가족 지원센터",
    sido: "광주광역시",
    sigungu: "광산구",
    dong: "수완동",
    isFuzzyLocation: false,
    category: "지역사회",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: ["한국어 기초 교재 & 동화책 60권 세트", "국산 학용품 키트 25박스"],
    sponsorPartner: "PosMul 시민 19명 공동 집행",
    totalAllocatedPmc: 390000,
    donorCount: 19,
    myContributionPmc: 15000,
    thankYouNote:
      "아이들이 한글 동화책을 서로 먼저 읽겠다고 줄을 섭니다. QR 명패를 찍어보며 감사한 마음을 전했습니다.",
    verifiedDate: "2026-11-18 전달·사진 인증 완료",
    koreaPos: { x: 112, y: 368 },
    gwangjuPos: { x: 112, y: 152, gu: "광산구" },
    donors: [
      {
        id: "g1",
        nickname: "나 (주권시민)",
        dnaCode: "DCAW",
        allocatedPmc: 15000,
        cheerMessage: "재미있게 한글 배우길 응원합니다!",
        isMe: true,
        donatedAt: "2026-11-14",
      },
      {
        id: "g2",
        nickname: "수완지구_책벌레",
        dnaCode: "DMBW",
        allocatedPmc: 40000,
        cheerMessage: "책 한 권이 큰 세상을 열어줍니다.",
        donatedAt: "2026-11-13",
      },
    ],
  },
  {
    id: "gj-nam-01",
    name: "광주 남구 봉선 청년자립 생활관",
    sido: "광주광역시",
    sigungu: "남구",
    dong: "봉선동",
    isFuzzyLocation: false,
    category: "장애인·자립",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: ["국산 1인용 전기밥솥 6대", "생필품 스타터 키트 6세트"],
    sponsorPartner: "Housing-Pro 소장님 14명 × PosMul 시민",
    totalAllocatedPmc: 610000,
    donorCount: 31,
    myContributionPmc: 0,
    thankYouNote:
      "홀로서기를 시작하는 청년들에게 든든한 첫 밥솥이 되었습니다. 현판 QR로 응원 글을 읽고 큰 힘을 얻었습니다.",
    verifiedDate: "2026-11-12 설치·감사편지 인증 완료",
    koreaPos: { x: 128, y: 386 },
    gwangjuPos: { x: 224, y: 256, gu: "남구" },
    donors: [
      {
        id: "n1",
        nickname: "봉선동_관리소장",
        dnaCode: "DMAW",
        allocatedPmc: 70000,
        cheerMessage: "청년들의 멋진 첫 독립을 응원합니다!",
        donatedAt: "2026-11-09",
      },
    ],
  },
  {
    id: "seoul-01",
    name: "서울 노원구 상계 희망공부방",
    sido: "서울특별시",
    sigungu: "노원구",
    dong: "상계동",
    isFuzzyLocation: false,
    category: "아동·청소년",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: ["국산 스탠딩 화이트보드 3대", "참고서·문제집 40권"],
    sponsorPartner: "PosMul 시민 44명 공동 집행",
    totalAllocatedPmc: 910000,
    donorCount: 44,
    myContributionPmc: 25000,
    thankYouNote:
      "낡았던 칠판이 새 화이트보드로 바뀌어 수업 분위기가 완전히 달라졌습니다!",
    verifiedDate: "2026-11-27 설치 인증 완료",
    koreaPos: { x: 158, y: 142 },
    donors: [
      {
        id: "se1",
        nickname: "나 (주권시민)",
        dnaCode: "DCAW",
        allocatedPmc: 25000,
        cheerMessage: "공부방 친구들 화이팅!",
        isMe: true,
        donatedAt: "2026-11-24",
      },
      {
        id: "se2",
        nickname: "노원_경제브리퍼",
        dnaCode: "DMBS",
        allocatedPmc: 80000,
        cheerMessage: "지식이 나눌수록 커지길 바랍니다.",
        donatedAt: "2026-11-22",
      },
    ],
  },
  {
    id: "busan-01",
    name: "부산 영도구 해돋이 지역아동센터",
    sido: "부산광역시",
    sigungu: "영도구",
    dong: "청학동",
    isFuzzyLocation: false,
    category: "아동·청소년",
    status: "DELIVERED",
    fundingPct: 100,
    deliveredItems: ["부산 수제 방한 운동화 18켤레 (지역 제조사 직구매)"],
    sponsorPartner: "부산 A제화 상생 파트너 × PosMul 시민 28명",
    totalAllocatedPmc: 630000,
    donorCount: 28,
    myContributionPmc: 0,
    thankYouNote:
      "우리 지역 부산 공장에서 만든 튼튼한 신발을 아이들이 직접 신어보고 너무 좋아합니다!",
    verifiedDate: "2026-11-22 전달 인증 완료",
    koreaPos: { x: 306, y: 374 },
    donors: [
      {
        id: "bs1",
        nickname: "부산갈매기_예측왕",
        dnaCode: "IMAS",
        allocatedPmc: 55000,
        cheerMessage: "부산 신발 최고! 아이들아 건강하게 자라라!",
        donatedAt: "2026-11-19",
      },
    ],
  },
  {
    id: "daejeon-01",
    name: "대전 유성구 온천동 어르신 무료급식소",
    sido: "대전광역시",
    sigungu: "유성구",
    dong: "온천동",
    isFuzzyLocation: false,
    category: "어르신·돌봄",
    status: "FUNDING",
    fundingPct: 64,
    deliveredItems: ["국산 햅쌀 20kg × 15포대 (목표 450,000 PMC)"],
    sponsorPartner: "PosMul 시민 공동 집행",
    totalAllocatedPmc: 288000,
    donorCount: 16,
    myContributionPmc: 0,
    thankYouNote: "따뜻한 점심 한 끼를 위한 햅쌀 펀딩이 64% 진행 중입니다.",
    verifiedDate: "인가증 검증 완료 · 펀딩 진행 중",
    koreaPos: { x: 180, y: 262 },
    donors: [
      {
        id: "dj1",
        nickname: "대전_슈퍼포캐스터",
        dnaCode: "DCBW",
        allocatedPmc: 40000,
        cheerMessage: "어르신들 따뜻한 식사 하세요!",
        donatedAt: "2026-12-01",
      },
    ],
  },
];
