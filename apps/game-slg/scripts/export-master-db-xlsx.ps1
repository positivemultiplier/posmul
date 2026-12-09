# PosMul 삼국지 SLG 통합 마스터 DB 엑셀 (.xlsx) 생성기 (의존성 0, 표준 OpenXML)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$outPath = "c:\G\posmul\apps\game-slg\docs\POSMUL_SLG_MASTER_DB.xlsx"

function Escape-Xml([string]$s) {
  if ($null -eq $s) { return "" }
  return $s.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace('"', "&quot;").Replace("'", "&apos;")
}

function Col-Letter([int]$colIdx) {
  $n = $colIdx + 1
  $str = ""
  while ($n -gt 0) {
    $m = ($n - 1) % 26
    $str = [char](65 + $m) + $str
    $n = [int][Math]::Floor(($n - $m) / 26)
  }
  return $str
}

$sheets = @(
  @{
    Name = "01_연대기_2주시즌_로드맵"
    Headers = @("시즌", "연재권수_타이틀", "기간(일)", "주연_신규무장", "AI_역사보스_군단", "역사무대_기부성채", "Lv상한", "스킬Lv상한", "초월캡", "주인공_스킬코스트캡")
    Rows = @(
      @("S1", "제1권 · 황건의 난 & 도원결의", "14일(2주)", "유비·조조·손견·장각·관우·장비·동탁·원소", "장각 황건적 군단", "탁군·영천·낙양 초입", "Lv.30", "Lv.5(S-커브)", "2★", "7코스트(통솔19코)"),
      @("S2", "제2권 · 호로관의 전귀", "14일(2주)", "여포(천하무쌍)·초선(연환의 미계)·화웅·진궁", "동탁·여포 호로관 군단", "호로관 공방 · 반동탁 연합", "Lv.40", "Lv.7", "3★", "8코스트(통솔20코)"),
      @("S3", "제3권 · 강동 소패왕 & 중원의 모사", "14일(2주)", "손권·손책·태사자·곽가·순욱", "원술·유표 군벌", "강동 개척 · 서주·완성", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S4", "제4권 · 관도대전", "14일(2주)", "장료·허저·가후·안량·문추·장합", "원소 하북 10만 대군", "관도 · 오소 군량고", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S5", "제5권 · 삼고초려 & 장판파", "14일(2주)", "제갈량(팔진도 신산)·조운(일신시담)·서서", "조조 남하 선봉대", "신야 화공 · 장판교", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S6", "제6권 · 적벽대전", "14일(2주)", "주유(적벽의 화공)·황개·감녕·노숙·방통", "조조 80만 수군 대군", "적벽 장강 수전", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S7", "제7권 · 형주·익주 쟁탈", "14일(2주)", "마초·황충·위연·손상향·법정", "유장·장로 수비군", "한중 · 익주 관문", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S8", "제8권 · 번성 수공 & 이릉대전", "14일(2주)", "육손·여몽·서황·하후연", "위·오 합동 수비군", "번성 · 이릉 연영", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S9", "제9권 · 남만 정벌", "14일(2주)", "맹획·축융·강유·등애", "남만 코끼리 군단", "남중 칠종칠금", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("S10", "제10권 · 오장원의 별", "14일(2주)", "사마의(응시랑고)·각성 제갈량·곽회", "사마의 위군 총력 방어선", "오장원 최종 결전", "Lv.50", "Lv.10", "5★", "8코스트(통솔20코)"),
      @("2주리듬", "Day1~2 초보(2일) → Day3 성장(1일) → Day4~6 전쟁(3일) → Day7~9 밸런스·결전(3일) → Day10~13 준비·휴식(4일) → Day14 리셋(1일)", "14일×26=52주", "연간 26부작 애니·스토리북 동시 연재", "배수진 2축 전세지수 가동", "매 2주 기부성채·예측 오픈", "-", "-", "-", "-")
    )
  },
  @{
    Name = "02_무장_고유및키전법DB"
    Headers = @("코드", "무장명", "진영", "등급", "부대코스트", "출시시즌", "핵심_삼국지서사", "슬롯1_고유전법", "슬롯2_동시해금_키전법", "키전법코스트", "추천_3번_사기콤보", "아키타입")
    Rows = @(
      @("LORD_HERO", "내 분신 영웅(주인공)", "자유(와일드카드)", "5★(군주)", "7", "S1", "천명의 군주(와일드카드 국가 시너지) · 단독 징병대 A안", "(없음 — 3슬롯 완전 자유)", "(자유 선택 · 전법 코스트 총합 상한 규칙B)", "총7(S1)→8코(S2+)", "Ex(3)+Ex(3)+A(1) 또는 Ex(3)+S(2)+S(2)", "만능 와일드카드"),
      @("ZHANG_JIAO", "장각", "군", "5★", "6", "S1", "황건의 난, 태평도 천공장군", "황천의 뇌화(적2 뇌화+연소1스택)", "황천 뇌법(발동+9%·연소기절)", "3(Ex)", "맹렬한 화염", "화공·제어 책사"),
      @("SUN_JIAN", "손견", "오", "5★", "6", "S1", "화웅 격파, 낙양 선봉 입성", "강동 맹호돌(적2 돌격+위협·파어)", "강동 맹호돌(선제위협+방관)", "2(S)", "결사 돌진", "속공·파어 선봉"),
      @("YUAN_SHAO", "원소", "군", "5★", "6", "S1", "반동탁 18로 연합맹주, 사세삼공", "사세삼공의 군세(아군버프+2·4턴 연소화살비)", "사세 화공진(연소시동+허약)", "2(S)", "적벽 동남풍", "연합 화공 지휘"),
      @("DONG_ZHUO", "동탁", "군", "5★", "6", "S1", "서량 철기 낙양 장악, 철혈 폭정", "폭정의 철권(적전체 출혈 치유-35%+보호막)", "폭정 철혈령(회복카운터+방패)", "2(S)", "난공불락", "출혈 회복카운터"),
      @("LIU_BEI", "유비", "촉", "5★(군주)", "7", "S1", "신야·장판 애민, 도원결의", "인덕의 깃발(매턴 치유+정화)", "백성의 방패(첫3턴 방어막+치유면상)", "3(Ex)", "반격의 철벽", "철벽 회복(영구코어)"),
      @("CAO_CAO", "조조", "위", "5★(군주)", "7", "S1", "난세의 간웅, 구현령·둔전", "난세의 패도(아군증상+본인면상+허약)", "구현의 책략(에이스 발동률+10%+통찰)", "3(Ex)", "군량 차단", "철벽 컨트롤(영구코어)"),
      @("SUN_QUAN", "손권", "오", "5★(군주)", "7", "S3(기본가능)", "18세 강동 승계, 적벽 결단", "강동의 패업(연격·파어·통찰 순차부여)", "자안의 결단(버프2종+ 피해+25%+선공)", "3(Ex)", "일기당천", "버프 속공(영구코어)"),
      @("GUAN_YU", "관우", "촉", "5★", "6", "S1", "오관참육장, 수엄칠군", "청룡의 위엄(준비1턴 광역무기+무장해제/침묵)", "오관돌파(준비35%스킵+위협피해+30%)", "3(Ex)", "파진 쇄격", "위협 제어·폭딜"),
      @("ZHANG_FEI", "장비", "촉", "5★", "6", "S1", "장판교 단기 저지 사자후", "장판파의 포효(2·4턴 광역+위협 통솔50%무시)", "장판교의 뇌명(1턴 선제위협+무장해제)", "3(Ex)", "파진 쇄격", "위협 제어·폭딜"),
      @("LU_BU", "여포", "군", "5★", "7", "S2", "호로관 삼영전, 인중여포 마중적토", "천하무쌍(강제 3연타 일기토 결투)", "적토질주(1~3턴 선공+연격55%+파어)", "3(Ex)", "천군돌파", "속공 연격·추격"),
      @("DIAO_CHAN", "초선", "군", "4★/5★", "5", "S2", "연환계, 월야 폐월", "연환의 미계(적 최고무력 혼란+피해45%전이)", "폐월의 춤(적2 허약+혼란오사 추가딜)", "2(S)", "매혹의 장막", "위협 제어·변수"),
      @("GUO_JIA", "곽가", "위", "4★/5★", "5", "S3", "십승십패론, 북방 기습", "십승의 계책(아군주장 2턴 통찰+면상35%)", "유계의 섬광(아군 액티브 시 50% 번개추격)", "2(S)", "광풍의 분노", "화공·책략 폭발"),
      @("ZHUGE_LIANG", "제갈량", "촉", "5★", "7", "S5", "초선차전, 팔진도, 오장원 칠성등", "팔진도 신산(적 액티브 40% 무효화+지력반격)", "칠성등의 기도(짝수턴 지력+18%+상태1턴연장)", "3(Ex)", "광풍의 분노", "화공·책략 폭발"),
      @("ZHAO_YUN", "조운", "촉", "5★", "6", "S5", "장판파 단기구주 칠진칠출", "일신시담(상시 통찰+전속성+35)", "칠진칠출(평타후 2명 무기+자가 방어막)", "2(S)", "연격의 창", "속공 연격·개척"),
      @("ZHOU_YU", "주유", "오", "5★", "6", "S6", "적벽대전 화공, 동남풍", "적벽의 화공(2명 연소+이미연소시 방무2.2배)", "동남풍의 기원(1·3·5턴 선제전체연소+화공+15%)", "3(Ex)", "화공 연쇄", "화공·책략 폭발"),
      @("SUN_SHANGXIANG", "손상향", "오", "4★/5★", "5", "S7", "궁요희, 강동 호걸 여장부", "궁요희의 선봉(버프당 추가화살 최대4발)", "화시 연사(평타후 2명 무기+연격/파어 부여)", "2(S)", "일기당천", "속공 연격·추격"),
      @("SIMA_YI", "사마의", "위", "5★", "7", "S10", "낭고지상, 인내 후 고평릉 역전", "응시랑고(1~4턴 누적 → 5턴~ 적전체 지력폭격)", "인내의 서리(1~4턴 면상20%+5턴 전체허약·지력+25%)", "3(Ex)", "사면초가", "철벽 후반역전")
    )
  },
  @{
    Name = "03_공용_콤보카운터_전법DB"
    Headers = @("코드", "전법명", "출처구분", "등급", "전법코스트", "유형", "계열", "핵심키워드", "상세효과_콤보역할")
    Rows = @(
      @("K_PEOPLE_SHIELD", "백성의 방패", "키전법(유비)", "Ex", "3", "지휘", "통솔", "SHIELD", "첫 3턴 아군 전체 방어막 1스택 + 치유 시 피해감소 +10%"),
      @("K_TALENT_SCHEME", "구현의 책략", "키전법(조조)", "Ex", "3", "지휘", "보조", "CLEANSE", "아군 최고 무력/지력 1명 발동률 +10% + 첫 2턴 통찰"),
      @("K_PURPLE_WILL", "자안의 결단", "키전법(손권)", "Ex", "3", "패시브", "보조", "DOUBLE_STRIKE", "버프 2종 이상 보유 시 모든 피해 +25% + 매턴 선공 상승"),
      @("K_RED_HARE", "적토질주", "키전법(여포)", "Ex", "3", "패시브", "무력", "DOUBLE_STRIKE/PIERCE", "1~3턴 선공 확정 + 평타 시 연격 55% + 파어 부여"),
      @("K_SEVEN_LAMPS", "칠성등의 기도", "키전법(제갈량)", "Ex", "3", "지휘", "지력", "SILENCE", "짝수 턴 아군 지력 +18% + 적 제어/상태이상 1턴 연장"),
      @("K_EAST_WIND", "동남풍의 기원", "키전법(주유)", "Ex", "3", "지휘", "지력", "BURN", "1·3·5턴 적 전체 선제 연소 1스택 점화 + 화공피해 +15%"),
      @("K_THUNDER_BRIDGE", "장판교의 뇌명", "키전법(장비)", "Ex", "3", "액티브", "무력", "INTIMIDATE/DISARM", "1턴 확정 선제 적 2명 위협 + 40% 무장해제"),
      @("K_FIVE_PASSES", "오관돌파", "키전법(관우)", "Ex", "3", "패시브", "무력", "INTIMIDATE", "액티브 준비 35% 즉시 발동 + 위협 대상 피해 +30%"),
      @("K_SEVEN_CHARGES", "칠진칠출", "키전법(조운)", "S", "2", "추격", "무력", "SHIELD", "평타 후 적 2명 무기피해 + 자신 방어막 1스택"),
      @("K_FROST_PATIENCE", "인내의 서리", "키전법(사마의)", "Ex", "3", "지휘", "지력", "WEAKEN", "1~4턴 아군 면상 -20% + 5턴 적 전체 허약 & 본인 지력 +25%"),
      @("K_MOON_DANCE", "폐월의 춤", "키전법(초선)", "S", "2", "액티브", "지력", "WEAKEN/CONFUSE", "적 2명 허약 + 혼란 대상 아군 공격 시 추가 책략 피해"),
      @("K_GHOST_FLASH", "유계의 섬광", "키전법(곽가)", "S", "2", "액티브", "지력", "BURN", "아군 액티브 발동 시 50% 확률로 적 1명 추가 지력 번개"),
      @("K_FIRE_ARROWS", "화시 연사", "키전법(손상향)", "S", "2", "추격", "무력", "DOUBLE_STRIKE/PIERCE", "평타 직후 적 2명 무기피해 + 본인 연격/파어 1종 부여"),
      @("T_BREAK_10K", "천군돌파", "스킬뽑기(콤보)", "Ex", "3", "추격", "무력", "DISARM", "평타 후 단일 210% 피해 + 1턴 무장해제 (여포 1턴 킬 파츠)"),
      @("T_ONE_VS_1K", "일기당천", "스킬뽑기(콤보)", "Ex", "3", "추격", "무력", "PIERCE", "평타 후 적 전체 185% 광역 + 파어 시 피해 +25%"),
      @("T_FIRE_CHAIN", "화공 연쇄", "스킬뽑기(콤보)", "Ex", "3", "액티브", "지력", "BURN/BLEED", "연소 폭발 시 전 적에게 60% 전이 + 출혈 부여 (주유 사기 파츠)"),
      @("T_STORM_FURY", "광풍의 분노", "스킬뽑기(콤보)", "S", "2", "액티브", "지력", "SILENCE/STUN", "적 2명 지력피해 + 제어 상태 대상 피해 1.5배"),
      @("T_CRUSH_FEAR", "파진 쇄격", "스킬뽑기(콤보)", "S", "2", "액티브", "무력", "INTIMIDATE", "적 2명 무기피해 + 위협 대상 확정 치명타 (장비·관우 파츠)"),
      @("T_IRON_COUNTER", "반격의 철벽", "스킬뽑기(콤보)", "S", "2", "패시브", "통솔", "SHIELD", "피격 시 65% 반격 + 방어막 보유 시 반격피해 +40%"),
      @("T_CUT_SUPPLY", "군량 차단", "스킬뽑기(카운터)", "S", "2", "지휘", "보조", "BLEED/SILENCE", "적 최고 회복/지력 2턴 출혈(치유-35%) + 침묵 35%"),
      @("T_FOUR_SIDES", "사면초가", "스킬뽑기(콤보)", "S", "2", "액티브", "지력", "BLEED", "적 전체 2턴 출혈 + 5턴 이후 피해 1.4배 (사마의 파츠)"),
      @("T_SPEAR_DOUBLE", "연격의 창", "스킬뽑기(콤보)", "S", "2", "패시브", "무력", "DOUBLE_STRIKE", "1~4턴 평타 45% 연격 부여 (조운·주인공 추격 빌드 코어)"),
      @("T_CHARM_VEIL", "매혹의 장막", "스킬뽑기(카운터)", "S", "2", "지휘", "보조", "DISARM/WEAKEN", "1~2턴 적 최고 무력 1명 무장해제 60% + 허약 (여포 카운터)"),
      @("T_SWIFT_WIND", "긴급 진형정비", "1코 유틸(주인공)", "A", "1", "지휘", "보조", "CLEANSE", "아군 주장 제어·화상 즉시 정화 + 소량 병력 수습 (주인공 7코 윤활유)"),
      @("T_IRON_GUARD", "철벽 방패벽", "1코 유틸(주인공)", "A", "1", "패시브", "보조", "SHIELD", "전투 개시 시 1코스트 효율로 아군 전열 보호막 1스택 전개"),
      @("T_SUPPLY_CUT", "기습 보급차단", "1코 유틸(주인공)", "A", "1", "액티브", "무력", "BLEED", "무력 145% + 2턴 출혈(치유 -35%) 부여 (저코스트 힐 카운터)"),
      @("T_BEACON_FIRE", "야전 봉화신호", "1코 유틸(주인공)", "A", "1", "지휘", "지력", "BURN", "1턴 적 2인 연소 1스택 점화로 화공 폭발 콤보 시동"),
      @("T_SWIFT_STEP", "선봉 기동진", "1코 유틸(주인공)", "A", "1", "패시브", "보조", "DOUBLE_STRIKE", "첫 2턴 연격 확률 부여로 추격 전법 콤보 시동"),
      @("T_WEAK_PIERCE", "허점 파쇄격", "1코 유틸(주인공)", "A", "1", "추격", "무력", "PIERCE", "평타 직후 무력 140% + 방어 관통(파어) 부여")
    )
  },
  @{
    Name = "04_상태효과_키워드12종"
    Headers = @("대분류", "코드", "한국명", "중첩_규칙", "메커니즘_및_사기콤보_역할")
    Rows = @(
      @("제어", "DISARM", "무장해제", "갱신(1~2턴)", "일반 공격 불가 → 연격·추격 속공 덱 핵심 천적"),
      @("제어", "SILENCE", "침묵", "갱신(1~2턴)", "액티브 전법 시전 불가 → 화공·책략 덱 천적"),
      @("제어", "STUN", "기절", "갱신(1턴)", "일반 공격·액티브·추격 전부 행동 불가 (하드 CC)"),
      @("제어", "CONFUSE", "혼란", "갱신(1~2턴)", "피아 구분 불가, 아군 포함 무작위 공격 (고무력 자멸)"),
      @("폭발트리거", "BURN", "연소", "최대 2스택", "지력 지속 화염 피해 · 2스택/화공 적중 시 방어무시 2.2배 대폭발"),
      @("폭발트리거", "INTIMIDATE", "위협", "갱신(2턴)", "받는 무기피해 +15% · 연계 스킬 적중 시 확정 치명타/방어무시"),
      @("폭발트리거", "BLEED", "출혈", "최대 2스택", "무력 지속 피해 + 치유 효과 -35% · 회복 지구전(유비) 카운터"),
      @("폭발트리거", "WEAKEN", "허약", "갱신(1~2턴)", "가하는 모든 피해 -45% · 1턴 킬 폭딜 억제"),
      @("강화/카운터", "DOUBLE_STRIKE", "연격", "갱신(1~2턴)", "일반 공격 2회 발동 → 추격 전법 2배 폭발 엔진"),
      @("강화/카운터", "PIERCE", "파어(관통)", "갱신(1~2턴)", "상대 방어막·피해감소 50~100% 무시"),
      @("강화/카운터", "SHIELD", "방어막(면상)", "최대 2스택", "피격 시 피해 35~70% 흡수/감소 → 철벽 지구전 핵심"),
      @("강화/카운터", "CLEANSE", "정화·통찰", "즉시해제/면역", "제어·상태이상 즉시 해제(정화) 또는 제어 면역(통찰)")
    )
  },
  @{
    Name = "05_진형_진영_인연DB"
    Headers = @("구분", "명칭", "조건_구성", "효과_요약")
    Rows = @(
      @("진형", "균형진", "전 병종", "공격 1.00x · 방어 1.00x · 공성 1.00x (안정 운용)"),
      @("진형", "학익진", "포위 섬멸", "공격 +12% · 방어 -5% (책략/원거리 화력 집중)"),
      @("진형", "어린진", "속전속결", "돌격 공격 +15% · 방어 -8% (여포·기병 속공 특화)"),
      @("진형", "방원진", "수성 보존", "방어 +16% · 공격 -6% (유비·조조·사마의 지구전 특화)"),
      @("진형", "충차진", "성채 공성", "공성 피해 +28% · 야전 방어 -10% (기부 성채 공성 특화)"),
      @("국가시너지", "위/촉/오/군 3인", "동일 진영 3명", "공격 +10% · 방어 +10% · 공성 +5%"),
      @("영웅인연", "도원결의", "유비·관우·장비", "공격 +15% · 방어 +10% · 전법 발동률 +5%"),
      @("영웅인연", "오호대장군", "관우·장비·조운·황충·마초 중 3인", "공격 +14% · 치명타 +6%"),
      @("영웅인연", "강동의 호랑이", "손견·손책·손권·주유 중 3인", "선공 +15 · 공격 +12% · 버프 효율 증가"),
      @("영웅인연", "위나라 오모신", "조조·곽가·순욱·가후·사마의 중 3인", "지력 +12% · 액티브/지휘 피해 +8%"),
      @("영웅인연", "미인연환", "여포·초선·동탁 중 2~3인", "1~2턴 공격 +12% · 혼란/제어 확률 +8%")
    )
  },
  @{
    Name = "06_병종_상성_전투공식"
    Headers = @("구분", "항목", "공식_규칙", "실전_밸런스_의미")
    Rows = @(
      @("병종상성", "4대 병종 순환", "기병 > 방패 > 궁병 > 창병 > 기병 (우세 +15% / 열세 -15%)", "병종 스카우팅(정찰) 및 카운터 출진의 핵심"),
      @("병종특수", "공성병기(충차)", "성채 내구도 파괴 2.2배 · 야전 전 병종 열세(-25%)", "기부 성채 막타·공성 랭킹 MVP 전용 병종"),
      @("메타상성", "4대 아키타입 순환", "속공연격 > 화공책략 > 철벽회복 > 속공연격 (+위협제어 변수)", "어느 콤보도 절대 무적 불가, 천적 카운터 존재"),
      @("전세지수", "배수진 2축 공식", "진영 세력치(성채+영토) 50% + 최근 48h PvP 전공 50%", "강대국 성지 회피 꼼수 원천 차단 · 격차 10%p부터 발동"),
      @("단독징병", "주인공 1부대 배수진", "수비 한정(주인공 1인 예외): 징병 가속/자원할인(최대-50%) · 체력소모 50%", "공격 우세는 유지하되 수비 연참으로 무·소과금 생존 보장"),
      @("피해가드레일", "곱연산 피감 70% 하드캡 + 최소 20% 하한", "DR = min(0.70, 1 - Π(1-r_i)) · 파어 관통 시 0.65x · 스킬 Lv.1~5 S-커브(70% 압축)", "0딜 무적 버그 0건 보장 · 월정액 2★ vs 고래 5★ 공정 교전"),
      @("연전·야간규칙", "성채 연전 피로 & Night Freeze", "연전 피로(4연승+ 0.68x) · 1x 라이브 00:00~08:00 KST 야간 수성 카운트다운 동결", "1인 탱덱 무한 공성 차단 & 23:50 막타 알박기 원천 봉쇄"),
      @("AI협공·기부선", "AI 공헌도 35% 캡 & DONATED 차단", "AI 수비군 피해 35% 상한 · 성벽 내구도 10% 하한 · DB 트리거로 AI DONATED 영구 차단", "인간 유저 막타 및 PosMul 기부 무결성 100% 보호")
    )
  },
  @{
    Name = "07_장비_보물_특기DB"
    Headers = @("코드", "장비명", "슬롯", "등급", "전용_무장", "기본능력치", "전용_특기_효과")
    Rows = @(
      @("FANGTIAN_HALBERD", "방천화극", "무기", "전설", "여포", "무력+18 속도+6", "무쌍: 여포 장착 시 천하무쌍 발동률 +10% & 첫 결투 파어"),
      @("QINGLONG_BLADE", "청룡언월도", "무기", "전설", "관우", "무력+16 통솔+6", "무성: 관우 장착 시 1턴 침묵 면역 & 청룡의 위엄 피해 +12%"),
      @("ZHANGBA_SPEAR", "장팔사모", "무기", "전설", "장비", "무력+17 속도+5", "포효: 장비 장착 시 위협 대상 통솔 무시율 +10% 추가"),
      @("YITIAN_SWORD", "의천검", "무기", "전설", "조조", "통솔+14 지력+10", "간웅: 조조 장착 시 1턴 적 2명 최고 속성 -8%"),
      @("FEATHER_FAN", "백우선", "무기", "전설", "제갈량", "지력+18 통솔+6", "신산: 제갈량 장착 시 팔진도 반격 확률 +8%"),
      @("RED_HARE", "적토마", "명마", "전설", "여포·관우", "속도+22 무력+6", "질풍: 1~2턴 무조건 선공 우위 & 행군 속도 +12%"),
      @("DILU_HORSE", "적로마", "명마", "전설", "유비", "통솔+14 속도+10", "구주: 전투 1회 치명타 피격 시 병력 15% 즉시 복구"),
      @("ART_OF_WAR", "손자병법", "병서", "전설", "주유·손권", "지력+14 통솔+10", "화계: 연소 피해 +15% & 아군 책략 치명 +5%"),
      @("TAIPING_SCROLL", "태평요술서", "병서", "전설", "장각·사마의", "지력+16 발동+5%", "천명: 액티브/지휘 전법 발동률 +6%")
    )
  },
  @{
    Name = "08_카드팩_확률_천장표"
    Headers = @("팩ID", "카드팩명", "구분", "해금조건", "5★확률", "천장(회)", "핵심_픽업_및_키전법")
    Rows = @(
      @("STANDARD", "명장 상시 등용", "상시", "항상 오픈", "6%", "30회", "현 시즌 연대기 해금 전 무장 + 공용 전법 풀"),
      @("WARRIOR_PICKUP", "맹장 선봉전", "상시", "항상 오픈", "7%", "25회", "관우·장비·여포·조운 등 무력계 무장+키전법 집중"),
      @("STRATEGIST_PICKUP", "책사 지략전", "상시", "항상 오픈", "7%", "25회", "제갈량·주유·사마의·곽가 등 지력계 무장+키전법 집중"),
      @("HEGEMONY_CH1_TURBAN", "패업 1장 · 황건 토벌", "패업", "패업 1장 완료", "8%", "25회", "유비·조조·장각·관우 + 초기 키전법"),
      @("HEGEMONY_CH2_ALLIANCE", "패업 2장 · 반동탁 연합", "패업", "패업 2장 완료", "9%", "25회", "여포·초선·동탁 + 적토질주/폐월의 춤"),
      @("HEGEMONY_CH3_WARLORDS", "패업 3장 · 군웅할거", "패업", "패업 3장 완료", "9%", "25회", "손권·손책·곽가·장료 + 구현의 책략/자안의 결단"),
      @("HEGEMONY_CH4_BOSS", "패업 4장 · 적벽의 불꽃", "패업", "패업 4장 완료", "10%", "22회", "주유·제갈량·조운 + 동남풍/칠성등/화공연쇄"),
      @("HEGEMONY_CH5_LUOYANG", "패업 5장 · 천하 통일", "패업", "패업 5장 완료", "12%", "20회", "삼국 3군주 + 사마의·여포·제갈량 최강 종결팩")
    )
  },
  @{
    Name = "09_추천_티어덱_조합표"
    Headers = @("티어", "덱_명칭", "진형", "주장(스킬3)", "부장1(스킬3)", "부장2(스킬3)", "핵심_사기콤보_및_천적")
    Rows = @(
      @("T0", "호로관 무쌍 속공(여포)", "어린진", "여포(천하무쌍+적토질주+천군돌파)", "곽가(십승+유계+매혹)", "초선(연환+폐월+청풍)", "1~2턴 결투 즉사 콤보 / 천적: 무장해제+철벽"),
      @("T0", "적벽 멸화궁(주유·손권)", "학익진", "주유(적벽화공+동남풍+화공연쇄)", "손권(강동패업+자안+일기당천)", "손상향(궁요희+화시+연격창)", "1턴 선제 연소 → 방무 2.2배 대폭발 / 천적: 침묵·속공"),
      @("T0", "도원 위협방패(유관장)", "방원진", "유비(인덕+백성방패+반격철벽)", "장비(장판파+장판뇌명+파진쇄격)", "관우(청룡+오관돌파+군량차단)", "선제 위협 → 통솔무시 폭딜 + 무한정화 / 천적: 화공"),
      @("T0", "사마위 후반역전(조조·사마의)", "방원진", "사마의(응시랑고+인내서리+사면초가)", "조조(난세패도+구현책략+반격철벽)", "곽가(십승+유계+군량차단)", "1~4턴 완벽방어 → 5턴 적전체 학살 / 천적: 방무 화공"),
      @("T0(커스텀)", "주인공 폭딜 와일드카드", "어린진", "주인공 7코(적토질주3+천군돌파3+청풍1)", "손권(강동+자안+일기당천)", "곽가(십승+유계+견고방어)", "주인공 규칙B 7코스트(3+3+1) 초고속 연격 커스텀"),
      @("T0(커스텀)", "주인공 화공 지략가", "학익진", "주인공 7코(동남풍3+화공연쇄3+견고방어1)", "제갈량(팔진도+칠성등+광풍)", "유비(인덕+백성방패+청풍)", "주인공 규칙B 7코스트(3+3+1) 방무 화공 커스텀"),
      @("T0(커스텀)", "주인공 배수진 불사탱", "방원진", "주인공 7코(백성방패3+반격철벽2+매혹장막2)", "조조(난세+구현+군량차단)", "조운(일신시담+칠진칠출+연격창)", "주인공 단독 징병대 배수진 연참 특화(3+2+2)")
    )
  },
  @{
    Name = "10_AI군단_가변배속_스케일표"
    Headers = @("구분", "규모_또는_배속", "실제유저수", "AI군단_구성", "틱주기_및_속도동기화", "월_추정인프라_LLM비용")
    Rows = @(
      @("인원스케일", "1단계 · 1인 개발테스트", "1명", "AI 군주 2~3명 · 전선 6~12부대", "유저와 즉시 교전·공성 가능", "월 0원 (로컬/무료)"),
      @("인원스케일", "2단계 · 초기 오픈", "10~100명", "AI 역사 군단 100~300부대 (장각/동탁/여포)", "2계층 AI(손발 0원 + 두뇌 Flash-Lite)", "월 2~5만 원 (LLM ~1,500원/시즌)"),
      @("인원스케일", "3단계 · 중규모 성장", "200~600명", "유저 2~3진영 PvP + AI 보스 군단", "AOI 구역 구독 + Redis 전투 큐", "월 20~40만 원"),
      @("인원스케일", "4단계 · 꿈의 대규모 대전", "900 vs 900 (1,800명)", "사람 중심 천하대전 + AI 중립 성채", "인메모리 워커 + AOI + Pixi 군단 LOD", "월 100~200만 원 (매출 3~5% 이하)"),
      @("가변배속", "1x (정식 2주 시즌)", "전체", "정상 14일 리듬", "자원·건설·행군·수성·AI틱 1배속", "정식 라이브 운영"),
      @("가변배속", "5x (빠른 이벤트/CBT)", "테스트", "약 2.8일 시즌 완주", "자원·건설·행군·수성·AI틱 5배속", "소규모 CBT 추천"),
      @("가변배속", "10x (1인 집중 테스트)", "1~10명", "약 33시간 시즌 완주", "자원·건설·행군·수성·AI틱 10배속", "대표님 1인 테스트 기본"),
      @("가변배속", "30x (초고속 풀사이클 검증)", "1명", "약 11시간 시즌 완주", "자원·건설·행군·수성·AI틱 30배속", "밸런스/수성/리셋 당일 검증")
    )
  },
  @{
    Name = "11_시네마틱_에셋_기부성채DB"
    Headers = @("분류", "대상코드", "명칭", "등급_레벨", "에셋_시네마틱_현황", "모델티어_또는_기부풀", "비고")
    Rows = @(
      @("무장시네마틱", "LU_BU", "여포 (천하무쌍)", "5★", "v2키아트✅ · 3장키프레임✅ · PART1/2+IDLE✅", "Nano Banana 3(0) + Veo Lite(10)", "호로관 적토마 돌격→도약 화염참격 완전체"),
      @("무장시네마틱", "ZHUGE_LIANG", "제갈량 (팔진도 신산)", "5★", "v2키아트✅ · 시네마틱 대기", "Tier S: Omni 1.2 Flash 우선", "오장원 북두칠성 → 황금 팔괘 진법"),
      @("무장시네마틱", "ZHOU_YU", "주유 (적벽의 화공)", "5★", "v2키아트✅ · 시네마틱 대기", "Tier S: Omni 1.2 Flash 우선", "동남풍 → 장강 화선 연쇄 폭발"),
      @("무장시네마틱", "ZHANG_FEI", "장비 (장판파의 포효)", "5★", "v2키아트✅ · 시네마틱 대기", "Tier S: Omni 1.2 Flash 우선", "장판교 뇌우 사자후 → 뇌격 일섬"),
      @("무장시네마틱", "GUAN_YU", "관우 (청룡의 위엄)", "5★", "v2키아트✅ · 시네마틱 대기", "Tier S: Omni 1.2 Flash 우선", "오관 돌파 → 비취빛 청룡 참격"),
      @("무장시네마틱", "DIAO_CHAN", "초선 (연환의 미계)", "4★/5★", "v2키아트✅ · 시네마틱 대기", "Tier S: Omni 1.2 Flash 우선", "월야 누각 벚꽃·붉은 비단 군무"),
      @("맵프롭v2", "CITY_V2 / FARM_T3 / IRON_T3 / FORT_V2", "3D 전략 지형 프롭", "v2 완료", "투명 PNG 4종 적용 완료 (FOREST/QUARRY 대기)", "Nano Banana 3 (0 크레딧)", "PixiJS WebGL 직결"),
      @("기부성채", "LUOYANG", "낙양 (천하 황성)", "Lv.15 황성", "3단 성채 오버레이·성문·고유특성 완료", "패업+60 · 최고급 기부물품 풀", "수성 확정 시 연맹+MVP 명의 실제 기부"),
      @("기부성채", "XUCHANG / CHANGAN", "허창 · 장안 (주부)", "Lv.13 주부", "3단 성채 오버레이·성문·고유특성 완료", "패업+30 · 중형 기부물품 풀", "공성 예고 → PosMul 예측 마켓 연동"),
      @("기부성채", "YE / JIANYE", "업성 · 건업 (군부)", "Lv.10 군부", "3단 성채 오버레이·성문·고유특성 완료", "패업+15 · 지역 기부물품 풀", "초중반 연맹 교두보")
    )
  }
)

if (Test-Path $outPath) { Remove-Item $outPath -Force }
$dir = Split-Path $outPath -Parent
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }

$zip = [System.IO.Compression.ZipFile]::Open($outPath, [System.IO.Compression.ZipArchiveMode]::Create)

function Add-ZipText($archive, [string]$entryName, [string]$text) {
  $entry = $archive.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
  $sw = New-Object System.IO.StreamWriter($entry.Open(), (New-Object System.Text.UTF8Encoding($false)))
  $sw.Write($text)
  $sw.Dispose()
}

# 1. [Content_Types].xml
$overrideXml = ($sheets | ForEach-Object -Begin { $i = 1 } -Process {
  "<Override PartName=`"/xl/worksheets/sheet$i.xml`" ContentType=`"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml`"/>"
  $i++
}) -join ""

$contentTypes = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  $overrideXml
</Types>
"@
Add-ZipText $zip "[Content_Types].xml" $contentTypes

# 2. _rels/.rels
$rootRels = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>
"@
Add-ZipText $zip "_rels/.rels" $rootRels

# 3. xl/styles.xml (헤더: 네이비 배경+황금 볼드 / 본문: 줄바꿈+테두리)
$stylesXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><color rgb="FF1F2937"/><name val="Malgun Gothic"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFF3D1"/><name val="Malgun Gothic"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B263B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>
"@
Add-ZipText $zip "xl/styles.xml" $stylesXml

# 4. xl/workbook.xml & xl/_rels/workbook.xml.rels
$sheetsXmlList = @()
$wbRelsList = @('<Relationship Id="rIdStyle" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>')

for ($si = 0; $si -lt $sheets.Count; $si++) {
  $sheetNum = $si + 1
  $sh = $sheets[$si]
  $sheetsXmlList += "<sheet name=`"$(Escape-Xml $sh.Name)`" sheetId=`"$sheetNum`" r:id=`"rId$sheetNum`"/>"
  $wbRelsList += "<Relationship Id=`"rId$sheetNum`" Type=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet`" Target=`"worksheets/sheet$sheetNum.xml`"/>"

  # 열 너비 자동 산출
  $colCount = $sh.Headers.Count
  $colsXml = "<cols>"
  for ($c = 0; $c -lt $colCount; $c++) {
    $maxLen = ([string]$sh.Headers[$c]).Length
    foreach ($row in $sh.Rows) {
      if ($c -lt $row.Count) {
        $l = ([string]$row[$c]).Length
        if ($l -gt $maxLen) { $maxLen = $l }
      }
    }
    $width = [Math]::Min(46, [Math]::Max(13, [Math]::Round($maxLen * 1.35 + 4)))
    $colsXml += "<col min=`"$($c+1)`" max=`"$($c+1)`" width=`"$width`" customWidth=`"1`"/>"
  }
  $colsXml += "</cols>"

  # 행 데이터 (inlineStr로 UTF-8 한글 100% 무손실)
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append('<row r="1" ht="24" customHeight="1">')
  for ($c = 0; $c -lt $colCount; $c++) {
    $ref = "$(Col-Letter $c)1"
    [void]$sb.Append("<c r=`"$ref`" t=`"inlineStr`" s=`"1`"><is><t>$(Escape-Xml $sh.Headers[$c])</t></is></c>")
  }
  [void]$sb.Append('</row>')

  for ($r = 0; $r -lt $sh.Rows.Count; $r++) {
    $rowNum = $r + 2
    $styleIdx = if ($r % 2 -eq 1) { "2" } else { "0" }
    [void]$sb.Append("<row r=`"$rowNum`" ht=`"26`" customHeight=`"1`">")
    $row = $sh.Rows[$r]
    for ($c = 0; $c -lt $colCount; $c++) {
      $val = if ($c -lt $row.Count) { [string]$row[$c] } else { "" }
      $ref = "$(Col-Letter $c)$rowNum"
      [void]$sb.Append("<c r=`"$ref`" t=`"inlineStr`" s=`"$styleIdx`"><is><t>$(Escape-Xml $val)</t></is></c>")
    }
    [void]$sb.Append('</row>')
  }

  $wsXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  $colsXml
  <sheetData>$($sb.ToString())</sheetData>
</worksheet>
"@
  Add-ZipText $zip "xl/worksheets/sheet$sheetNum.xml" $wsXml
}

$wbXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>$($sheetsXmlList -join "")</sheets>
</workbook>
"@
Add-ZipText $zip "xl/workbook.xml" $wbXml

$wbRelsXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  $($wbRelsList -join "")
</Relationships>
"@
Add-ZipText $zip "xl/_rels/workbook.xml.rels" $wbRelsXml

$zip.Dispose()
Get-Item $outPath | Select-Object FullName, Length
