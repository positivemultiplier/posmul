/**
 * 스캔 교재 / 커스텀 단원 제목 -> 주택관리사 기출 69챕터(detail_code) & O/X 검색 키워드 자동 매처
 * - 사용자가 어떤 교재 목차를 사진 찍어 올려도, 기존 기출 1,400제 · 선지 O/X 5,880개 · 볼트 지식그래프와 자동 직결
 */

export interface TopicExamLinkMatch {
  chapterCode: string | null;
  oxKeyword: string;
  matchedLabel: string | null;
}

interface ChapterRule {
  code: string;
  label: string;
  keywords: string[];
  /** 과목 힌트가 겹칠 때 가중치 (예: 법규 vs 실무 vs 시설개론) */
  subjectHint?: "LAW" | "PRA" | "FAC" | "CIV" | "ACC";
}

const CHAPTER_MATCH_RULES: ChapterRule[] = [
  // 공동주택관리실무 (PRA)
  { code: "PRA_01A_THEORY", label: "관리방법·총칙", subjectHint: "PRA", keywords: ["주택의 정의", "의무관리대상", "관리방법", "자치관리", "위탁관리", "공동주택관리법의 총칙"] },
  { code: "PRA_01B_PERMIT_RULE", label: "관리규약·행위허가", subjectHint: "PRA", keywords: ["관리규약", "행위허가", "신고기준", "관리주체"] },
  { code: "PRA_02_RESIDENT", label: "입주자관리·입대의", subjectHint: "PRA", keywords: ["입주자관리", "입주자대표회의", "관리조직", "동별 대표자", "선거관리"] },
  { code: "PRA_03A_OFFICE_HR", label: "사무·인사노무", subjectHint: "PRA", keywords: ["사무관리", "인사관리", "노무관리", "근로기준", "취업규칙", "주택관리사제도"] },
  { code: "PRA_03B_INSURANCE", label: "4대보험·노무", subjectHint: "PRA", keywords: ["4대보험", "국민연금", "건강보험", "고용보험", "산재보험", "퇴직급여"] },
  { code: "PRA_04_ACCOUNT", label: "회계·관리비실무", subjectHint: "PRA", keywords: ["회계관리", "관리비", "예산", "결산", "회계감사", "대외업무"] },
  { code: "PRA_05A_ARCH", label: "건축·보존관리", subjectHint: "PRA", keywords: ["보존관리", "시설관리제도", "건축물 유지", "구조체", "건설기준", "시설관리"] },
  { code: "PRA_05B_MECH", label: "기계·급수·배수설비", subjectHint: "PRA", keywords: ["급수설비", "급탕설비", "배수", "통기설비", "물에 관한", "위생설비", "펌프", "저수조", "기계설비"] },
  { code: "PRA_05C_ELEC_GAS", label: "전기·가스·승강기", subjectHint: "PRA", keywords: ["전기설비", "수변전", "조명", "가스설비", "승강기", "엘리베이터", "홈네트워크", "통신설비"] },
  { code: "PRA_05D_HVAC", label: "난방·공조·냉동", subjectHint: "PRA", keywords: ["난방설비", "공기조화", "냉방", "냉동", "환기설비", "보일러", "열원"] },
  { code: "PRA_06_LTS_REMODEL", label: "장기수선·리모델링", subjectHint: "PRA", keywords: ["장기수선", "장기수선충당금", "장기수선계획", "리모델링"] },
  { code: "PRA_07_ENV", label: "환경·위생관리", subjectHint: "PRA", keywords: ["환경관리", "청소", "소독", "조경", "폐기물", "주차관리", "층간소음"] },
  { code: "PRA_08_SAFETY", label: "안전·방재관리", subjectHint: "PRA", keywords: ["안전관리", "방재관리", "안전점검", "소방설비", "방화", "재난", "어린이놀이시설"] },
  { code: "PRA_09_DEFECT", label: "하자관리실무", subjectHint: "PRA", keywords: ["하자보수", "하자담보", "하자관리", "하자심사"] },

  // 주택관리관계법규 (LAW)
  { code: "LAW_01A_HOUSING_BUILD", label: "주택법 건설", subjectHint: "LAW", keywords: ["주택법", "주택의 건설", "사업계획승인", "사용검사", "매도청구", "감리"] },
  { code: "LAW_01B_HOUSING_SUP", label: "주택법 공급", subjectHint: "LAW", keywords: ["주택의 공급", "분양가상한제", "투기과열지구", "전매제한", "입주자저축"] },
  { code: "LAW_02A_APT_ORG", label: "공동주택관리법 총칙", subjectHint: "LAW", keywords: ["공동주택관리법", "전문관리", "주택관리업", "벌칙사항", "관리사무소장"] },
  { code: "LAW_02B_APT_REP", label: "입대의·관리규약(법)", subjectHint: "LAW", keywords: ["입주자대표회의", "동별대표자", "관리규약"] },
  { code: "LAW_03_APT_FIN", label: "관리비·장기수선(법)", subjectHint: "LAW", keywords: ["장기수선충당금", "관리비 등", "장기수선계획"] },
  { code: "LAW_04_PRIVATE_RENT", label: "민간임대주택법", subjectHint: "LAW", keywords: ["민간임대주택", "임대사업자", "주택임대관리업"] },
  { code: "LAW_05_PUBLIC_RENT", label: "공공주택특별법", subjectHint: "LAW", keywords: ["공공주택", "공공주택지구", "공공임대"] },
  { code: "LAW_06A_BLDG_GEN", label: "건축법 총칙·건축", subjectHint: "LAW", keywords: ["건축법", "건축물의 건축", "건축허가", "건축신고", "용도변경"] },
  { code: "LAW_06B_BLDG_TECH", label: "건축의 규제·구조", subjectHint: "LAW", keywords: ["건축의 규제", "건폐율", "용적률", "대지와 도로", "높이제한"] },
  { code: "LAW_07_FIRE", label: "소방·화재예방법", subjectHint: "LAW", keywords: ["소방기본법", "화재의 예방", "소방시설", "화재안전"] },
  { code: "LAW_08_ELEVATOR", label: "승강기안전관리법", subjectHint: "LAW", keywords: ["승강기안전관리법", "승강기 안전"] },
  { code: "LAW_09_ELECTRIC", label: "전기안전관리법", subjectHint: "LAW", keywords: ["전기안전관리법", "전기사업법"] },
  { code: "LAW_10_FACIL_SAFE", label: "시설물안전법", subjectHint: "LAW", keywords: ["시설물의 안전", "유지관리", "정밀안전진단"] },
  { code: "LAW_11_URBAN_REDEV", label: "도시정비법", subjectHint: "LAW", keywords: ["도시 및 주거환경정비법", "재건축", "재개발"] },
  { code: "LAW_12_RENEW_SPEC", label: "도시재정비촉진법", subjectHint: "LAW", keywords: ["도시재정비", "재정비촉진"] },
  { code: "LAW_13_CONDO", label: "집합건물법", subjectHint: "LAW", keywords: ["집합건물", "전유부분", "공용부분", "관리단"] },

  // 공동주택시설개론 (FAC)
  { code: "FAC_01_FOUND", label: "기초·토공사", subjectHint: "FAC", keywords: ["기초구조", "지반", "토공사", "말뚝"] },
  { code: "FAC_02A_RC", label: "철근콘크리트", subjectHint: "FAC", keywords: ["철근콘크리트", "콘크리트", "배합", "슬럼프"] },
  { code: "FAC_02B_STL_MAS", label: "철골·조적구조", subjectHint: "FAC", keywords: ["철골구조", "조적", "벽돌", "블록"] },
  { code: "FAC_03A_ROOF_WTR", label: "지붕·방수", subjectHint: "FAC", keywords: ["방수", "지붕", "아스팔트방수", "시트방수"] },
  { code: "FAC_03B_FINISH", label: "창호·미장·도장", subjectHint: "FAC", keywords: ["창호", "유리", "미장", "타일", "도장", "단열"] },
  { code: "FAC_04_EST", label: "건축적산", subjectHint: "FAC", keywords: ["적산", "수량산출", "할증률"] },
  { code: "FAC_05A_WATER", label: "급수설비", subjectHint: "FAC", keywords: ["급수방식", "고가수조", "압력탱크", "수격작용"] },
  { code: "FAC_05B_HOTWATER", label: "급탕설비", subjectHint: "FAC", keywords: ["급탕", "순환펌프", "팽창관"] },
  { code: "FAC_06_DRAIN", label: "배수·통기설비", subjectHint: "FAC", keywords: ["배수트랩", "봉수", "통기관"] },
  { code: "FAC_07_HVAC", label: "난방·공조설비", subjectHint: "FAC", keywords: ["증기난방", "온수난방", "복사난방", "공조방식"] },
  { code: "FAC_08_ELEC", label: "전기·조명설비", subjectHint: "FAC", keywords: ["역률", "변압기", "접지", "배선", "조도"] },
  { code: "FAC_09_FIRE_ELV", label: "소방·운송설비", subjectHint: "FAC", keywords: ["스프링클러", "옥내소화전", "감지기"] },

  // 민법 (CIV) & 회계원리 (ACC)
  { code: "CIV_01A_PERSON", label: "자연인·권리능력", subjectHint: "CIV", keywords: ["권리능력", "제한능력자", "실종선고", "주소"] },
  { code: "CIV_01B_CORP_OBJ", label: "법인·물건", subjectHint: "CIV", keywords: ["법인", "권리능력 없는 사단", "물건", "주물과 종물"] },
  { code: "CIV_02_INTENT", label: "의사표시", subjectHint: "CIV", keywords: ["의사표시", "통정허위", "착오", "사기", "강박"] },
  { code: "CIV_03_AGENCY", label: "대리", subjectHint: "CIV", keywords: ["표현대리", "무권대리", "복대리", "대리권"] },
  { code: "CIV_04_VOID_COND", label: "무효·취소·조건", subjectHint: "CIV", keywords: ["무효와 취소", "추인", "조건과 기한"] },
  { code: "CIV_05_LIMIT", label: "소멸시효", subjectHint: "CIV", keywords: ["소멸시효", "시효중단", "제척기간"] },
  { code: "CIV_06B_OWN_CO", label: "소유권·공동소유", subjectHint: "CIV", keywords: ["소유권", "취득시효", "공유", "합유", "총유"] },
  { code: "CIV_08_SEC", label: "담보물권", subjectHint: "CIV", keywords: ["유치권", "저당권", "근저당", "질권"] },
  { code: "CIV_10A_SALE_WORK", label: "매매·도급", subjectHint: "CIV", keywords: ["매매", "담보책임", "도급", "계약금"] },
  { code: "CIV_10B_LEASE_TORT", label: "임대차·불법행위", subjectHint: "CIV", keywords: ["임대차", "임차권", "불법행위", "부당이득"] },
  { code: "ACC_02B_INV", label: "재고자산", subjectHint: "ACC", keywords: ["재고자산", "선입선출", "매출원가"] },
  { code: "ACC_03A_TANG_COST", label: "유형자산·감가상각", subjectHint: "ACC", keywords: ["유형자산", "감가상각", "정액법", "정률법"] },
  { code: "ACC_04B_LIAB_BOND", label: "부채·사채", subjectHint: "ACC", keywords: ["사채", "충당부채", "유효이자율"] },
  { code: "ACC_08_COST_CVP", label: "원가·CVP분석", subjectHint: "ACC", keywords: ["손익분기점", "원가행태", "CVP", "공헌이익"] },
];

/** 단원 제목에서 번호/접두어를 떼고 O/X 검색용 핵심 키워드 추출 */
export function extractCleanOxKeyword(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/^(?:PART|CHAPTER|제)\s*\d+\s*(?:편|장|절)?\s*[|:.·\-–—]?\s*/i, "")
    .replace(/^\d+[.)\s]+/, "")
    .replace(/\s*(?:등|개요|총칙|일반\s*사항|관련\s*법령)$/, "")
    .trim();
  const firstChunk = cleaned.split(/[,·/|()]/)[0]?.trim() || cleaned;
  return firstChunk.slice(0, 14) || rawTitle.slice(0, 12);
}

/**
 * 단원(기존 기본교재 또는 커스텀 스캔교재) -> 가장 연관 높은 기출 chapterCode + O/X 검색 키워드 추론
 */
export function resolveTopicExamLink(params: {
  explicitChapterCode?: string;
  topicTitle: string;
  hierarchyPath?: string[];
  subjectTitle?: string;
}): TopicExamLinkMatch {
  const { explicitChapterCode, topicTitle, hierarchyPath = [], subjectTitle = "" } = params;
  const oxKeyword = extractCleanOxKeyword(topicTitle);

  if (explicitChapterCode) {
    return {
      chapterCode: explicitChapterCode,
      oxKeyword,
      matchedLabel: null,
    };
  }

  const combined = `${subjectTitle} ${hierarchyPath.join(" ")} ${topicTitle}`.toLowerCase();
  const preferLaw = /법규|주택법|건축법|민간임대|공공주택|소방기본|도시\s*및|집합건물/.test(combined);
  const preferPra = /실무|행정관리|시설·방재|시설관리|환경관리|안전관리|인사|사무|입주자/.test(combined);
  const preferFac = /시설개론|건축구조|철근|콘크리트|적산/.test(combined);

  let bestRule: ChapterRule | null = null;
  let bestScore = 0;

  for (const rule of CHAPTER_MATCH_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const lowKw = kw.toLowerCase();
      if (topicTitle.toLowerCase().includes(lowKw)) score += 12 + lowKw.length;
      else if (combined.includes(lowKw)) score += 5 + Math.floor(lowKw.length / 2);
    }
    if (score === 0) continue;

    if (preferLaw && rule.subjectHint === "LAW") score += 6;
    if (preferPra && rule.subjectHint === "PRA") score += 6;
    if (preferFac && rule.subjectHint === "FAC") score += 6;

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  return {
    chapterCode: bestRule ? bestRule.code : null,
    oxKeyword,
    matchedLabel: bestRule ? bestRule.label : null,
  };
}
