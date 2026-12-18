// publish-series-episodes.mjs
// 이야기 철학사 · 심리학사 등 시리즈 에피소드를 Supabase essays 테이블에
// series + episode_number 를 지정해 업로드하는 공용 파이프라인
//
// 사용법:
//   node scripts/publish-series-episodes.mjs <시리즈키> [화번호...]
//   예) node scripts/publish-series-episodes.mjs philosophy          # 철학사 전체 화
//   예) node scripts/publish-series-episodes.mjs philosophy 1 2      # 철학사 1·2화만
//   예) node scripts/publish-series-episodes.mjs psychology 1 2      # 심리학사 1·2화만
//   node scripts/publish-series-episodes.mjs list                    # 시리즈키 목록
//
// 새 화 확정 시 해당 시리즈의 episodes 에 화 번호·파일명·제목·excerpt·카드 이미지를 추가하고 실행.
// 이미 업로드된 화는 title 중복 체크로 스킵된다.

import fs from "node:fs/promises";
import path from "node:path";

// .env 에서 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 로드 (Node 20.12+)
try { process.loadEnvFile(); } catch {}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error("환경변수 누락: .env 에 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 를 설정하세요.");
  process.exit(1);
}

// ── 시리즈 정의 ──
// 새 시리즈가 생기면 여기에 키 하나를 추가하면 된다 (예: philosophy, psychology, worldhistory ...).
const SERIES_MAP = {
  philosophy: {
    series: "철학사",
    volumeDir: "F:/wiki/manuscripts/philosophy/volume1",
    episodes: {
      1: {
        file: "1권_1화_01_철학의-탄생.md",
        title: "제1화 철학의 탄생 — \"왜?\"라고 묻기 시작한 사람들",
        excerpt: "철학은 그리스에서 태어났다. 인류 최초의 학문이자 모든 학문의 토대인 철학은 어떻게 시작되었는가? 호메로스의 서사시에서 소크라테스의 대화까지, 그리스인의 정신적 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=400&h=530&fit=crop",
      },
      2: {
        file: "1권_2화_01_신화가-문학이-되다.md",
        title: "제2화 신화가 문학이 되다 — 호메로스에서 비극까지",
        excerpt: "탈레스가 '만물의 근원은 물이다'라고 말하기까지, 그리스인들은 수백 년에 걸쳐 세상을 이야기하는 방식을 바꿔 왔다. 눈먼 시인 호메로스의 영웅들, 신들의 계보를 정리한 헤시오도스, '나는'이라고 처음 노래한 사포와 아르킬로코스, 무대 위에서 인간의 갈등을 연기한 비극까지 — 이야기 속에서 신이 차지하던 자리가 줄고 인간의 물음이 들어서는 과정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&h=530&fit=crop",
      },
      3: {
        file: "1권_3화_01_왜-그리스인가.md",
        title: "제3화 왜 그리스인가? - 밀레토스의 기적 -",
        excerpt: "왜 하필 그리스, 그중에서도 밀레토스라는 작은 도시에서 철학이 태어났을까? 이집트와 바빌로니아의 선진 문명을 제치고 그리스에서 로고스가 꽃피울 수 있었던 조건들을 하나씩 풀어본다.",
        card_image_url: "https://images.unsplash.com/photo-1461360228754-6e81c478b882?w=400&h=530&fit=crop",
      },
      4: {
        file: "1권_4화_01_밀레토스-학파.md",
        title: "제4화 탈레스 — 최초의 철학자",
        excerpt: "인류 최초의 철학자 탈레스. 그는 어떤 삶을 살았고, 어떻게 '만물의 근원은 물이다'는 대담한 문장에 이르렀을까? 일식 예측부터 올리브 압착기 일화까지, 안개 속의 인물을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1608848461950-0fe51dfc41cb?w=400&h=530&fit=crop",
      },
      5: {
        file: "1권_5화_01_피타고라스-수의-신비.md",
        title: "제5화 피타고라스 — 수(數)의 신비",
        excerpt: "만져지고 보이는 물질이 아니라, 만져지지도 보이지도 않는 수와 비례 그 자체가 세계의 근원이라 말한 사람, 피타고라스. 수학자이자 신비주의자라는 두 얼굴을 가진 그가 세운 형제단과 '수의 신비'를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1635372722656-389f87a941b7?w=400&h=530&fit=crop",
      },
      6: {
        file: "1권_6화_01_헤라클레이토스-흐름과-로고스.md",
        title: "제6화 헤라클레이토스 — 흐름과 로고스",
        excerpt: "세상은 흐른다. 그리고 그 흐름 뒤에는 로고스라는 이치가 질서를 만든다. '같은 강물에 두 번 들어갈 수 없다'고 말한 에페소스의 어두운 철학자 헤라클레이토스. 변화와 질서를 한 몸에 품은 불의 철학을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=400&h=530&fit=crop",
      },
      7: {
        file: "1권_7화_01_파르메니데스-존재의-길.md",
        title: "제7화 파르메니데스 — 존재의 길",
        excerpt: "세상의 변화와 운동은 정말 존재할까? '있는 것은 있고, 없는 것은 없다'고 단언한 엘레아의 파르메니데스는 생성과 소멸, 운동과 다원성을 하나의 완전한 존재 앞에 부정했다. 태어나지 않고 죽지 않으며, 전체이고 균일하며, 움직이지 않고 완전한 존재 — 서양 존재론의 탄생을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=400&h=530&fit=crop",
      },
      8: {
        file: "1권_8화_01_제논과-다원론자들-역설과-원자.md",
        title: "제8화 제논과 다원론자들 — 역설과 원자",
        excerpt: "파르메니데스의 문 앞에서 철학은 처음으로 '논리'라는 무기를 시험한다. 스승의 존재를 지키기 위해 역설이라는 무기를 든 제논은 여럿과 운동을 믿는 사람들을 논리로 궁지에 몰아넣고, 존재를 지키면서도 변화하는 세계를 다시 살려낸 다원론자들 — 시칠리아의 엠페도클레스, 아테네로 간 아낙사고라스, 원자론을 세운 레우키포스와 데모크리토스 — 은 변화와 여럿을 설명할 새 길을 모색한다. 하나냐 여럿이냐, 멈춤이냐 운동이냐. 철학이 '증명'이라는 말을 배우는 순간을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=400&h=530&fit=crop",
      },
      9: {
        file: "1권_9화_01_소피스트와-소크라테스-무지의-지혜.md",
        title: "제9화 소피스트와 소크라테스 — 무지의 지혜",
        excerpt: "말이 권력이 된 아테네의 광장, 지혜를 파는 소피스트들이 나타났다. '인간은 만물의 척도'라던 프로타고라스의 상대주의 앞에, 석공의 아들은 '나는 아무것도 모른다'고 말했다. 진리를 가르친다고 자처한 소피스트들과, 안다고 믿는 사람들의 무지를 드러내며 질문을 멈추지 않은 소크라테스. 두 힘이 부딪치는 광장에서 서양 철학의 방향을 바꾼 대결이 시작된다. 정의와 용기, 앎과 덕, 그리고 무지의 지혜 — 물음을 지켜낸 한 사람의 재판과 죽음까지 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1554188248-986adbb73be4?w=400&h=530&fit=crop",
      },
      10: {
        file: "1권_10화_01_플라톤-이데아의-세계.md",
        title: "제10화 플라톤 — 이데아의 세계",
        excerpt: "스승 소크라테스가 독배를 마시던 날, 제자 플라톤이 그 광경을 지켜보고 있었다. '이 세상은 과연 어떻게 돌아가는가'라는 질문은 서양 철학 전체의 방향을 바꾸었다. 보이는 세계 너머에 완전한 세계가 있다는 이데아의 세계 — 두 세계와 동굴의 비유, 배움은 기억이라는 상기설, 영혼 불멸의 논증, 그리고 정의로운 국가까지. 아테네 학당의 주인공이 세운 거대한 세계를 함께 걸어 본다.",
        card_image_url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&h=530&fit=crop",
      },
      11: {
        file: "1권_11화_01_아리스토텔레스-학문의-제왕.md",
        title: "제11화 아리스토텔레스 — 학문의 제왕",
        excerpt: "플라톤은 하늘을 가리켰고, 그의 제자는 땅을 가리켰다. 스승을 넘어선 제자 아리스토텔레스는 사람이 아는 모든 것을 하나의 지도 위에 올려놓았다. 논리학과 형상·질료, 가능태와 현실태, 부동의 원동자, 네 가지 원인 — 그리고 '사람은 정치적 동물이다', '제비 한 마리가 와도 봄이 되지 않는다' 같은 말이 모두 그의 책에서 나왔다. 알렉산더 대왕의 스승이자 '학문의 제왕'이 세운 세계를 함께 걸어 본다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-11-aristotle.jpg",
      },
      12: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_12화_01_헬레니즘의-시작-폴리스에서-세계시민으로.md",
        title: "제12화 헬레니즘의 시작 — 폴리스에서 세계시민으로",
        excerpt: "알렉산드로스가 세계를 하나로 묶은 뒤, 사람들은 더 이상 작은 도시 안에서만 살 수 없게 되었다. 폴리스는 흔들렸고, 고향을 잃은 그리스인들은 넓은 세계를 떠돌았다. 도시가 무너진 자리에서 사람들은 처음으로 물었다 — 나는 어디에 속한 사람인가. 시노페의 디오게네스가 '나는 세계시민이다'라고 말한 한마디에서 시작해, 지구의 둘레를 재고 지도를 그리던 알렉산드리아의 학자들, 그리고 행복을 묻는 네 학파까지 — 폴리스에서 세계시민으로 옮겨 간 시대의 물음을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-12-hellenism.jpg",
      },
      13: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_13화_01_스토아-학파-운명에-맞서는-법.md",
        title: "제13화 스토아 학파 — 운명에 맞서는 법",
        excerpt: "배가 난파해 모든 것을 잃고 아테네로 흘러든 제논은 회랑에서 사람들을 가르치며 스토아 학파를 세웠다. 세상은 내 뜻대로 되지 않지만 그 세상을 받아들이는 마음은 내가 다스릴 수 있다는 가르침 — 프네우마와 운명, 수레에 묶인 개, 내 힘에 있는 것과 없는 것, 파토스와 아파테아, 그리고 노예 에픽테토스와 황제 마르쿠스 아우렐리우스까지. 흔들리는 세상 한가운데서 흔들리지 않는 자리를 찾는 법을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-13-zeno.jpg",
      },
      14: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_14화_01_에피쿠로스-쾌락의-참뜻.md",
        title: "제14화 에피쿠로스 — 쾌락의 참뜻",
        excerpt: "아테네 성벽 밖 작은 정원의 문은 누구에게나 열려 있었다. 에피쿠로스는 쾌락이 최고의 선이라 말했지만, 그것은 방탕이 아니라 몸의 아픔과 마음의 흔들림에서 벗어난 상태였다. 죽음은 우리에게 아무것도 아니며, 욕망에는 채워야 할 것과 버려야 할 것이 있다. 원자와 빈 공간, 작은 꺾임, 네 가지 약, 그리고 우정 — 쾌락의 참뜻을 끝까지 밀고 간 한 철학자의 삶을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-14-epicurus.jpg",
      },
      15: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_15화_01_회의주의-판단을-멈추다.md",
        title: "제15화 회의주의 — 판단을 멈추다",
        excerpt: "로마 원로들을 놀라게 한 카르네아데스의 이틀 강연에서 시작해, 판단을 멈추고 살아간 사람들의 이야기. 피론은 화가에서 철학자가 되어 인도까지 갔고, 아르케실라오스는 아카데미아를 회의주의의 본거지로 바꾸었으며, 섹스투스 엠페이리코스는 그 물음을 책으로 남겼다. 확실하지 않은 것을 확실하다고 하지 않으려는 태도 — 회의주의는 세상을 비웃는 냉소가 아니라, 세상을 대하는 가장 조심스러운 방법이었다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-15-carneades.jpg",
      },
      16: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_16화_01_신플라톤주의-영혼의-비상.md",
        title: "제16화 신플라톤주의 — 영혼의 비상",
        excerpt: "이집트에서 태어나 알렉산드리아에서 배우고 로마에서 가르친 플로티노스. 그는 눈에 보이는 세계 너머에 더 높은 세계가 있고, 그 꼭대기에 모든 것의 근원인 '하나'가 있다고 보았다. 하나에서 정신과 영혼과 세계가 넘쳐 나오고, 영혼은 다시 고향을 그리워하며 하나로 돌아간다. 아름다움에서 시작해 마음의 아름다움을 거쳐 하나에 이르는 오름길 — 서양 중세 사상의 밑그림이 된 사다리를 함께 올라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-16-plotinus.jpg",
      },
      17: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_17화_01_아우구스티누스-신을-향한-고백.md",
        title: "제17화 아우구스티누스 — 신을 향한 고백",
        excerpt: "430년, 반달족이 히포를 포위한 가운데 한 늙은 주교가 시편을 읽고 있었다. 아우구스티누스는 방황과 회심, 어머니와 아들의 죽음을 지나며 '마음은 왜 쉬지 못하는가'를 평생 물었다. 『고백록』에서 자기 마음을 낱낱이 드러내고, 『신국론』에서 두 도시를 그린 사람 — 서양 내면의 세계를 처음 연 철학자의 생애를 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-17-augustine.jpg",
      },
      18: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_18화_01_보에티우스-고대의-마지막-중세의-첫빛.md",
        title: "제18화 보에티우스 — 고대의 마지막, 중세의 첫빛",
        excerpt: "524년, 사형을 기다리던 감옥에서 보에티우스는 『철학의 위안』을 썼다. 행운의 수레바퀴, 참된 행복, 악의 문제, 섭리와 운명, 그리고 신의 예지 앞에서도 사람의 자유는 어떻게 남는가 — 그는 앞 천 년의 그리스 철학과 뒤 천 년의 중세 사상을 잇는 다리를 놓았다. 성경 다음으로 가장 널리 필사된 책을 남긴 사람, '고대의 마지막, 중세의 첫빛'의 생애를 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-18-boethius.jpg",
      },
      19: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_19화_01_초기-스콜라-철학-안셀무스와-아벨라르두스.md",
        title: "제19화 초기 스콜라 철학 — 안셀무스와 아벨라르두스",
        excerpt: "1050년 무렵 노르망디 베크 수도원의 교실에서 다시 불붙은 물음 — 사람이라는 말은 실제로 있는가. 믿음의 안쪽에서 이성을 꺼내 쓴 수도사 안셀무스와, 물음을 앞세워 권위에까지 따져 물은 방랑하는 선생 아벨라르두스. 신 존재 증명과 잃어버린 섬, 만족설과 보편 논쟁의 세 갈래, 엘로이즈와의 사랑, 『시크 에트 논』과 의도 중심 윤리 — 두 갈래 길이 대학의 문에서 만나기까지를 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-19-anselm.jpg",
      },
      20: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_20화_01_토마스-아퀴나스-신앙과-이성의-대종합.md",
        title: "제20화 토마스 아퀴나스 — 신앙과 이성의 대종합",
        excerpt: "1273년 12월, 나폴리 수도원에서 토마스 아퀴나스가 갑자기 입을 닫았다. 유럽에서 가장 많이 아는 사람이 자기 책을 '짚'이라고 말한 뒤 다시 글을 쓰지 않았다. 아리스토텔레스의 책이 대학에 밀려든 13세기, 그는 이성과 믿음을 한자리에 세우려 했다. 그리스 철학이 아랍 세계를 거쳐 라틴 서방으로 돌아온 길, 대학의 토론, 신 존재의 다섯 길, 아베로에스와의 싸움, 그리고 마지막 침묵까지 — 한 사람의 삶을 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-20-aquinas.jpg",
      },
      21: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_21화_01_오컴의-면도날-근대의-문턱.md",
        title: "제21화 오컴의 면도날 — 근대의 문턱",
        excerpt: "1328년 4월 아비뇽의 밤, 프란치스코회 수도사 오컴의 윌리엄은 교황의 도시를 배에 몸을 실어 빠져나갔다. '필요 없는 것을 가정하지 말라'는 짧은 규칙 하나로 그는 백 년 넘게 얽힌 보편 논쟁을 잘라냈다. 낱개만이 실제로 있고 이름은 뜻을 담은 표시일 뿐이라는 유명론, 신은 증명할 수 없다는 두 가지 앎의 길, 교회와 국가의 경계, 그리고 근대 과학이 이어받은 면도날 — 근대의 문턱에 선 사람의 생애를 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-21-ockham.jpg",
      },
      22: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_22화_01_이슬람과-유대-철학-잊혀진-연결고리.md",
        title: "제22화 이슬람과 유대 철학 — 잊혀진 연결고리",
        excerpt: "12세기 톨레도의 서재에서 유대인 학자가 아랍어 책을 읽고 그리스도교 성직자가 라틴어로 받아 적었다. 그리스어에서 시리아어로, 다시 아랍어로, 라틴어로 — 오백 년의 번역 여행이 아리스토텔레스를 유럽에 되돌려 놓았다. 존재와 본질을 가른 아비센나, '주석가' 아베로에스, 『방황하는 자들을 위한 안내서』의 마이모니데스. 유럽이 오래 잊었던 세 이름과 그 연결고리를 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-22-avicenna.jpg",
      },
      23: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_23화_01_르네상스-인간의-재발견.md",
        title: "제23화 르네상스 — 인간의 재발견",
        excerpt: "1341년 4월, 로마 카피톨리노 언덕에서 한 시인이 천 년 만에 월계관을 받았다. 프란체스코 페트라르카였다. 그는 수도원 서고를 뒤져 잊혀진 옛 책을 꺼내고, 옛사람의 말로 글을 쓰고, 옛사람에게 편지를 보냈다. 그가 시작한 일은 그리스어를 다시 배우고 플라톤을 되살리고 사람을 그림의 한가운데에 세우는 르네상스로 이어졌다. 피치노, 피코, 레오나르도, 미켈란젤로 — 인간을 다시 발견한 시대를 따라간다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-23-petrarch.jpg",
      },
      24: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_24화_01_에라스무스와-종교개혁.md",
        title: "제24화 에라스무스와 종교개혁 — 알을 낳은 사람과 부화시킨 사람",
        excerpt: "1521년 4월, 독일 보름스. 제국의 회의 앞에 선 루터는 자기 글을 취소하라는 요구를 거부했다. 그 방에 서 있지 않은 사람이 있었다. 네덜란드의 학자 에라스무스다. 같은 뿌리에서 시작한 두 사람은 왜 끝내 다른 길을 걸었을까. 『우신예찬』으로 교회를 웃음으로 찌른 인문학자와 95개조 반박문으로 유럽을 갈라놓은 수도사 — 알을 낳은 사람과 부화시킨 사람의 이야기를 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-24-erasmus.jpg",
      },
      25: {
        dir: "F:/wiki/manuscripts/philosophy/volume2",
        file: "2권_25화_01_마키아벨리와-정치철학의-탄생.md",
        title: "제25화 마키아벨리와 정치철학의 탄생 — 정치를 있는 그대로 본 사람",
        excerpt: "1513년 2월, 피렌체의 감옥. 메디치 가문을 몰아내려는 음모에 가담했다는 의심을 받고 고문을 당하던 사내가 있었다. 니콜로 마키아벨리, 몇 달 전까지 공화국의 서기장이었다. 풀려난 그는 피렌체 밖 농장의 밤에 『군주론』을 쓴다. 정치를 도덕의 이상이 아니라 있는 그대로 보려 한 사람 — 도시국가의 분열, 용병의 배신, 체사레 보르자의 몰락, 시민군의 꿈, 그리고 운명과 덕의 싸움을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-25-machiavelli.jpg",
      },
      26: {
        dir: "F:/wiki/manuscripts/philosophy/volume3",
        file: "3권_26화_01_과학-혁명-세계의-재발견.md",
        title: "제26화 과학 혁명 — 세계의 재발견",
        excerpt: "1687년 여름, 런던의 인쇄소에서 핼리는 뉴턴의 책을 찍고 있었다. 144년 전에는 코페르니쿠스가 지구가 태양 둘레를 돈다는 책을 손에 쥔 채 세상을 떠났다. 그사이 사람들이 세계를 보는 눈은 통째로 달라졌다. 천동설의 하늘을 깨고, 갈릴레이의 망원경과 케플러의 타원, 뉴턴의 법칙으로 하늘과 땅을 하나로 묶기까지 — 과학 혁명의 150년, 그리고 '우리는 무엇을 어떻게 알 수 있는가'라는 철학의 물음을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-26-copernicus.jpg",
      },
      27: {
        dir: "F:/wiki/manuscripts/philosophy/volume3",
        file: "3권_27화_01_베이컨-방법의-시대.md",
        title: "제27화 베이컨 — 방법의 시대",
        excerpt: "1626년 3월, 눈 내린 언덕에서 닭을 사서 눈을 채워 넣던 노인은 영국의 대법관까지 지낸 프랜시스 베이컨이었다. 그는 발견 그 자체가 아니라 발견하는 방법을 붙들었다. 아리스토텔레스의 논리를 넘어 네 가지 우상을 걷어내고, 표와 실험으로 자연에 물음을 던지는 새 도구를 세우기까지 — 관찰과 실험, 그리고 함께 확인하는 학문의 방식을 연 사람의 이야기를 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-27-bacon.jpg",
      },
      28: {
        dir: "F:/wiki/manuscripts/philosophy/volume3",
        file: "3권_28화_01_데카르트-나는-생각한다.md",
        title: "제28화 데카르트 ① — 나는 생각한다",
        excerpt: "1637년 라이덴에서 저자 이름 없이 나온 『방법서설』. 그 안의 한 문장은 하루아침에 나오지 않았다. 난로방의 겨울, 네 가지 규칙, 감각과 꿈과 악마를 지나는 의심 끝에 남은 '나는 생각한다'까지 — 데카르트가 확실성의 출발점을 세우는 과정을 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-28-descartes.jpg",
      },
      29: {
        dir: "F:/wiki/manuscripts/philosophy/volume3",
        file: "3권_29화_01_데카르트-몸과-마음-그리고-신.md",
        title: "제29화 데카르트 ② — 몸과 마음, 그리고 신",
        excerpt: "1643년 5월, 스물네 살의 엘리자베스 공주가 데카르트에게 편지를 보냈다. 생각하는 실체가 어떻게 몸을 움직이는가. 그 질문은 그의 철학에서 가장 약한 곳을 찔렀다. 신을 증명하고 세계를 회복한 뒤에도 남은 정신과 몸의 간격 — 데카르트와 공주의 대화, 그리고 그 뒤 삼백 년의 심신 문제를 좇는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-29-elisabeth.jpg",
      },
      30: {
        dir: "F:/wiki/manuscripts/philosophy/volume3",
        file: "3권_30화_01_홉스-만인의-만인에-대한-투쟁.md",
        title: "제30화 홉스 — 만인의 만인에 대한 투쟁",
        excerpt: "1588년 무적함대의 소문 속에서 태어난 홉스는 내전을 겪으며 '모든 사람에 대한 모든 사람의 전쟁'을 생각했다. 자연 상태·자연권·자연법·계약·주권·리바이어던을 거쳐, 국가는 어떻게 만들어지고 어디까지 복종해야 하는가를 묻는다.",
        card_image_url: "https://geumsagwa.github.io/Images/cards/philosophy-30-hobbes.jpg",
      },
    },
  },
  psychology: {
    series: "심리학사",
    volumeDir: "F:/wiki/manuscripts/psychology/volume1",
    episodes: {
      1: {
        file: "1권_1화_01_심리학이라는-이름-psyche의-모험.md",
        title: "제1화 심리학이라는 이름 — psyche의 모험",
        excerpt: "프쉬케(psychē)와 로고스(logos), 영혼과 학문. '심리학'이라는 세 글자에 삼천 년에 가까운 여정이 숨어 있다. 숨결이 영혼이 되고, 영혼이 마음이 되고, 마음이 과학이 되기까지 — psyche의 모험을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=400&h=530&fit=crop&crop=center",
      },
      2: {
        file: "1권_2화_01_아리스토텔레스-영혼론의-지혜.md",
        title: "제2화 아리스토텔레스 — 『영혼론』의 지혜",
        excerpt: "세계 최초로 '영혼'이라는 주제를 하나의 학문으로 세운 아리스토텔레스. 『영혼론』에서 마음과 몸, 감각과 기억, 지성과 감정이 어떻게 다루어졌는지 — 심리학 최초의 교과서를 펼쳐 본다.",
        card_image_url: "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=400&h=530&fit=crop&crop=center",
      },
      3: {
        file: "1권_3화_01_영혼에서-마음으로.md",
        title: "제3화 영혼에서 마음으로 — 중세와 르네상스",
        excerpt: "영혼의 이야기가 신학의 그늘 아래로 들어가던 천 년. 아우구스티누스가 『고백록』에서 연 내면의 문은 아랍 세계의 지혜의 집을 지나 아퀴나스의 『신학대전』을 거쳐, 르네상스의 인간과 해부 극장의 시체 위로 이어진다. psyche가 '영혼'의 그림자를 벗고 '마음'의 실마리를 찾아가는 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=400&h=530&fit=crop&crop=center",
      },
      4: {
        file: "1권_4화_01_데카르트-몸과-마음의-극장.md",
        title: "제4화 데카르트 — 몸과 마음의 극장",
        excerpt: "난로방의 밤, 모든 것을 의심하기로 한 청년이 있었다. '나는 생각한다, 고로 나는 존재한다.' 데카르트는 의심 속에서 마음의 존재를 발견하고, 마음을 '생각하는 실체', 몸을 '공간을 차지하는 실체'로 갈라놓았다. 심신 이원론과 반사, 동물 정기와 정념의 극장 — 근대 심리학이 태어나는 무대를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=530&fit=crop",
      },
      5: {
        file: "1권_5화_01_스피노자와-라이프니츠-평행선의-마음.md",
        title: "제5화 스피노자와 라이프니츠 — 평행선의 마음",
        excerpt: "암스테르담의 조용한 렌즈 연마공 스피노자와, 유럽 곳곳을 오가며 시계처럼 정확한 세계를 설계한 라이프니츠. 데카르트가 갈라놓은 마음과 몸을 다시 잇기 위한 두 개의 답, 평행론과 예정조화. 그리고 지각할 수 없는 미세한 지각들이 쌓여 만드는 의식 — 무의식의 씨앗이 심어지는 자리.",
        card_image_url: "https://images.unsplash.com/photo-1501139083538-0139583c060f?w=400&h=530&fit=crop",
      },
      6: {
        file: "1권_6화_01_로크-백지-위에-쓰이는-경험.md",
        title: "제6화 로크 — 백지 위에 쓰이는 경험",
        excerpt: "링턴의 소년 존 로크는 태어날 때의 마음이 하얀 종이와 같다고 말했다. 경험이 그 위에 글을 써 내려간다. 감각과 반성, 단순 관념과 복합 관념, 몰리뉴의 문제, 기억과 정체성 — 마음이 경험으로부터 내용을 쌓아가는 방식을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=400&h=530&fit=crop",
      },
      7: {
        file: "1권_7화_01_흄-관념의-흐름과-습관.md",
        title: "제7화 흄 — 관념의 흐름과 습관",
        excerpt: "스코틀랜드 에든버러의 청년 데이비드 흄은 마음의 모든 내용이 '인상과 관념'이라는 두 재료로 이루어진다고 말했다. 관념들은 유사·인접·인과의 연합으로 이어지고, 원인에 대한 믿음조차 '습관'이라는 심리적 기제로 설명된다. 자아는 지각의 다발, 이성은 정념의 하인. 경험에서 출발한 모든 지식의 바닥을 묻는 회의의 끝에서, 흄이 '인간의 과학'을 꿈꾼 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=400&h=530&fit=crop",
      },
      8: {
        file: "1권_8화_01_칸트-마음의-구조를-묻다.md",
        title: "제8화 칸트 — 마음의 구조를 묻다",
        excerpt: "시계처럼 규칙적으로 사는 쾨니히스베르크의 철학자 칸트는 흄의 '독단적 잠'을 깨우는 일깨움 속에서, 경험이 성립하기 위한 조건을 묻기 시작한다. 시간과 공간이라는 감성의 틀, 열두 개의 범주라는 오성의 틀, 도식과 종합과 통각 — 세계를 비추는 거울이 아니라 세계를 짓는 손으로서의 능동적 마음. 칸트가 남긴 이중적 유산(수학 불가 판정과 인간학)을 통해, 심리학이 '마음을 재는 학문'이 되기 위한 도전의 문턱을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1495360010541-f48722b34f7d?w=400&h=530&fit=crop",
      },
      9: {
        file: "1권_9화_01_마음의-측정-시도-골상학과-개인차.md",
        title: "제9화 마음의 측정 시도 — 골상학과 개인차",
        excerpt: "두개골의 모양으로 성격과 재능을 읽으려 한 사람들이 있었다. 프란츠 요제프 갈은 정신병원과 감옥에서 머리를 만지며 '마음은 하나가 아니라 스물일곱 개의 기관이 모인 지도'라고 말한다. 오스트리아에서 쫓겨난 발상은 슈프루츠하임이 '골상학'이라는 이름을 붙여 유럽으로 퍼뜨리고, 에든버러의 변호사 조지 콤은 『인간의 구조』로 20만 부의 열풍을 일으킨다. 플루랑스의 실험과 인종주의의 그림자 아래 무너진 지도는, 브로카의 해부대 위에서 '마음은 뇌의 어디에 있는가'라는 과학적 물음으로 다시 태어난다. 마음을 재려는 최초의 시도 — 골상학이 심리학이 실험실에 들어서는 길을 준비한 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1546776310-eef45dd6d63c?w=400&h=530&fit=crop",
      },
      10: {
        file: "1권_10화_01_생리학의-반란-헬름홀츠와-신경-전도.md",
        title: "제10화 생리학의 반란 — 헬름홀츠와 신경 전도",
        excerpt: "1849년, 쾨니히스베르크의 한 실험실. 헤르만 폰 헬름홀츠는 개구리의 좌골 신경에 전기 자극을 주고, 신호가 근육에 닿는 시간을 쟀다. 결과는 초당 24.6~38.4미터. 신경 신호는 무한히 빠르지 않았다. '마음의 작동이 시간을 갖는다'는 사실의 증명은, 별을 관측하던 천문학자들의 반응 시간 발견을 거쳐 생기론과의 전쟁, 안검경과 삼색설, 무의식적 추론과 소리의 물리학을 지나 하이델베르크의 젊은 조교 분트의 라이프치히 실험실로 이어진다. 두개골의 공간에서 시간으로, 그리고 실험실로 옮겨 간 마음의 측정 — 실험 심리학이 태어나는 순간을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?w=400&h=530&fit=crop",
      },
      11: {
        file: "1권_11화_01_페히너-마음과-몸의-수학.md",
        title: "제11화 페히너 — 마음과 몸의 수학",
        excerpt: "색 유리로 태양을 응시하다 눈을 다친 라이프치히의 물리학자 페히너는, 어둠 속 침대에서 마음과 몸의 관계가 수식으로 쓰일 수 있으리라는 통찰을 얻는다. 감각의 세기는 자극의 로그에 비례한다 — 베버의 실험을 이어 세운 베버-페히너 법칙과 1860년 『심리물리학 원리』가 마음을 재는 학문의 길을 연다. 침대에서 태어난 수식이 실험실로, 그리고 마음의 측정으로 이어진 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1452860606245-08befc0ff44b?w=400&h=530&fit=crop",
      },
      12: {
        file: "1권_12화_01_에빙하우스-기억을-실험하다.md",
        title: "제12화 에빙하우스 — 기억을 실험하다",
        excerpt: "베를린의 한 방에서 시작된 고독한 실험. 에빙하우스는 런던 골동품 서점에서 페히너의 『심리물리학 원리』를 만나고, 뜻이 없는 음절 2,300개를 만들어 자기 자신을 대상으로 기억을 실험한다. 반복 횟수를 세는 끈과 메트로놈의 박자만으로 수년간 시행을 거듭한 끝에 망각 곡선, 절약법, 위치 효과를 발견해 1885년 『기억에 관하여』로 발표한다. 마음의 가장 신비로운 영역을 실험실로 데려온 한 사람의 걸음을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=400&h=530&fit=crop",
      },
      13: {
        file: "1권_13화_01_갈턴-인간을-측정하다.md",
        title: "제13화 갈턴 — 인간을 측정하다",
        excerpt: "에빙하우스가 기억을 재는 동안, 같은 시대의 영국에서는 한 사람이 전혀 다른 방향으로 사람을 재고 있었다. 그는 자기 자신을 재지 않았다. 다른 사람들을 쟀다. 머리 둘레를 재고, 몸의 크기를 재고, 눈으로 보는 힘을 재고, 소리를 듣는 힘을 재고 — 그리고 왜 어떤 사람은 다른 사람보다 뛰어난지를 묻기 시작했다. 『유전적 천재』와 완두콩 실험, 평균과 정규분포, 회귀와 상관, 그리고 지능검사의 기원. 개인차 심리학을 열고 동시에 우생학이라는 그림자를 드리운 프랜시스 갈턴의 생애를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=400&h=530&fit=crop",
      },
      14: {
        file: "1권_14화_01_과학으로-가는-길-19세기-심리학의-문턱.md",
        title: "제14화 과학으로 가는 길 — 19세기 심리학의 문턱",
        excerpt: "철학 강의실에서 마음은 생각되고, 실험실에서 마음은 재어지기 시작했다. 1786년 칸트가 세운 벽 — 심리학은 수학을 쓰지 못하므로 자연과학이 될 수 없다 — 을 사이에 두고 두 세계는 갈라져 있었다. 헬름홀츠는 신경 신호에 시간이 걸린다는 것을 재고, 돈더스는 반응 시간을 빼고 더하고, 페히너는 감각을 수식으로 쓰고, 에빙하우스는 기억을 곡선으로 그렸다. 흩어지던 측정들이 1879년 라이프치히 콘빅트의 한 방에서, 분트라는 한 사람 안에서 한 지점으로 모인다. 심리학이 문턱을 넘는 순간을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=400&h=530&fit=crop",
      },
      // ── 2권 (volume2) — episode 15부터는 dir로 권 디렉터리 지정 ──
      15: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_15화_01_분트-라이프치히-심리학의-실험실.md",
        title: "제15화 분트 — 라이프치히, 심리학의 실험실",
        excerpt: "1879년, 라이프치히 대학의 작은 방 하나에서 심리학이 실험실을 얻었다. 철학의 한 갈래로 여겨지던 마음의 학문을 '자연과학'으로 세우려 한 빌헬름 분트와, 그가 라이프치히에 세운 세계 최초의 심리학 실험실의 이야기.",
        card_image_url: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=400&h=530&fit=crop",
      },
      16: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_16화_01_구조주의-티치너와-내성법.md",
        title: "제16화 구조주의 — 티치너와 내성법",
        excerpt: "분트의 제자 에드워드 티치너가 미국 코넬에 심은 심리학 — 마음을 감각·이미지·감정으로 분해하는 구조주의와, 그 유일한 도구였던 내성법의 이야기.",
        card_image_url: "https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=400&h=530&fit=crop",
      },
      17: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_17화_01_기능주의-윌리엄-제임스와-미국-심리학.md",
        title: "제17화 기능주의 — 윌리엄 제임스와 미국 심리학",
        excerpt: "마음을 쪼개려 한 구조주의에 맞서, 윌리엄 제임스는 마음이 강물처럼 흐른다고 말했다. 무엇으로 이루어졌는가보다 무엇을 위해 있는가 — 미국 땅에서 '마음의 쓰임'을 물은 기능주의와, 의식의 흐름·습관·감정의 순서를 뒤집은 사유를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1485871981521-5b1fd3805eee?w=400&h=530&fit=crop",
      },
      18: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_18화_01_의식의-흐름-심리학원리.md",
        title: "제18화 의식의 흐름 — 『심리학 원리』",
        excerpt: "1890년, 윌리엄 제임스는 『심리학 원리』의 한 장에서 마음이 조각들의 합이 아니라 강물처럼 흐른다고 말했다. 생각의 다섯 가지 성격 — 언제나 어떤 '나'의 것이고, 늘 변하고, 이음새 없이 이어지며, 대상을 향하고, 무엇인가를 고른다. 새의 앉음과 날개짓, 뜻을 감싸는 가장자리와 배음, 그리고 문학으로 건너간 '의식의 흐름'의 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&h=530&fit=crop",
      },
      19: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_19화_01_게슈탈트-심리학-베르트하이머와-쾰러.md",
        title: "제19화 게슈탈트 심리학 — 베르트하이머와 쾰러",
        excerpt: "1910년, 휴가를 가던 기차 안에서 깜빡이던 두 개의 불빛. 움직인 것은 없었는데 눈에는 움직임이 보였다. '전체는 부분의 합이 아니다' — 막스 베르트하이머가 그 물음에서 세운 게슈탈트 심리학은 지각을 실험실로 데려왔다. 세 사람의 만남, 눈이 무리를 짓는 법칙, 꽃병과 두 얼굴, 침팬지 술탄이 보여 준 통찰, 그리고 망명과 오늘날의 게슈탈트까지 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&h=530&fit=crop",
      },
      20: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_20화_01_지능의-측정-비네와-IQ의-탄생.md",
        title: "제20화 지능의 측정 — 비네와 IQ의 탄생",
        excerpt: "1905년, 파리의 작은 방. 배우지 못하는 아이들을 돕고 싶었던 알프레드 비네는 아이에게 서른 가지 질문을 던졌다. '아이를 가르치려는' 검사는 미국으로 건너가며 숫자 하나로 사람을 가르고 줄을 세우는 '아이큐(IQ)'로 굳어져 간다. 최면 실험실과 두 딸의 관찰, 의무교육과 1904 위원회, 정신연령과 슈테른의 지능지수, 고다드와 터만의 우생학적 수용, 집단 검사와 비네의 반론(1909) — 아이를 돕던 검사가 사람을 재는 숫자가 되기까지의 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=400&h=530&fit=crop",
      },
      21: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_21화_01_발달-심리학의-탄생-홀과-볼드윈.md",
        title: "제21화 발달 심리학의 탄생 — 홀과 볼드윈",
        excerpt: "'아이는 어른의 축소판이 아니다.' 사람의 마음은 나이를 따라 어떻게 자라날까. 그랜빌 스탠리 홀은 수천 명의 아이에게 질문지를 뿌려 자라남을 넓게 훑었고, 제임스 마크 볼드윈은 딸의 손가락 움직임을 해마다 지켜보며 한 아이를 깊이 들여다보았다. 사춘기의 발견, 프로이트의 미국 초청, 그리고 우생학이라는 그림자까지 — 발달 심리학이라는 학문이 두 개의 렌즈로 자라난 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=400&h=530&fit=crop",
      },
      22: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_22화_01_동물-심리학-비교와-실험의-시작.md",
        title: "제22화 동물 심리학 — 비교와 실험의 시작",
        excerpt: "'동물도 생각할까.' 한때는 옆집 개 이야기로 대답하던 물음이, 19세기 후반 들어 과학의 실험대로 들어선다. 조지 로마네스는 영리한 동물 이야기를 수집하고, 콘웨이 모건은 '설명의 규칙'을 세웠다. 에드워드 손다이크는 고양이를 퍼즐 상자에 넣어 배움의 곡선을 그리고, 클레버 한스 사건은 실험자 자신의 기대까지 통제해야 한다는 교훈을 남긴다 — 동물 심리학이 이야기에서 실험으로 건너간 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400&h=530&fit=crop",
      },
      23: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_23화_01_임상-심리학의-시작-위트머와-심리-클리닉.md",
        title: "제23화 임상 심리학의 시작 — 위트머와 심리 클리닉",
        excerpt: "'이 아이가 철자를 도무지 못 써요.' 1896년 3월, 받아쓰기에서 거듭 실패한 열네 살 소년을 초등학교 선생님이 데리고 심리 실험실을 찾았다. 철자를 왜 못 쓰는지 묻는 사람이 없던 시대, 라이트너 위트머는 그 아이와 시간을 보내며 진단과 치료를 함께 시작한다. 한 소년의 공책에서 '임상 심리학'이라는 이름이 태어나기까지의 과정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=400&h=530&fit=crop",
      },
      24: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_24화_01_응용-심리학-산업-교육-군대.md",
        title: "제24화 응용 심리학 — 산업·교육·군대",
        excerpt: "1912년 겨울, 미국의 한 회의장. 전차 회사 관계자와 의사, 통계 담당자, 심리학자가 사고 기록 앞에 둘러앉았다. '운전기사의 마음을 검사하자'는 한 제안에서, 실험실의 심리학이 세상으로 나가는 길이 열린다. 마음의 과학은 공장과 학교와 군대로 뻗어 나가 사람을 고르고 가르치고 배치하는 '응용 심리학'이 되어 간다. 뮌스터베르크가 연 산업과 광고와 영화의 심리학, 손다이크의 교육, 스콧의 군대 — 마음을 쓰는 학문의 첫걸음을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1565043666747-69f6646db940?w=400&h=530&fit=crop",
      },
      25: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_25화_01_여성-심리학자들-칼킨스와-워시번.md",
        title: "제25화 여성 심리학자들 — 칼킨스와 워시번",
        excerpt: "남학생들 틈에 앉은 한 여자 '손님'. 이름도 성적도 졸업장도 없이 수업을 들을 수만 있던 시대, 메리 휘턴 칼킨스는 마음의 '안'(자아)을, 마거릿 플로이 워시번은 마음의 '밖'(동물의 행동)을 향했다. 여자가 세운 첫 심리학 실험실, 하버드가 끝내 거부한 박사 학위, 그리고 두 여성의 이름이 학회의 문을 열어 가는 과정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=400&h=530&fit=crop",
      },
      26: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_26화_01_심리학의-확산-유럽에서-미국으로.md",
        title: "제26화 심리학의 확산 — 유럽에서 미국으로",
        excerpt: "1879년, 라이프치히의 작은 방 하나에서 태어난 실험 심리학은 스무 해 만에 대서양을 건너 미국에서 가장 크게 자랐다. 홀의 존스홉킨스 첫 실험실(1883)을 시작으로 1887~89년 실험실이 줄지어 문을 열고, 학회(APA)·학술지·교과서가 '나라 없던 학문'에 하나의 공동체를 만들어 주었다. 학문은 다시 프랑스·영국·러시아로 퍼져 나가고, 나치 시대에는 유럽의 학자들이 미국으로, 그리고 모토라와 마쓰모토를 태워 태평양 건너 일본까지 — '한 방'의 학문이 사람과 배를 타고 바다를 건너 세계로 퍼져 나간 여정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1533460004989-cef01064af7e?w=400&h=530&fit=crop",
      },
      27: {
        dir: "F:/wiki/manuscripts/psychology/volume2",
        file: "2권_27화_01_학파들의-대립-20세기-초-심리학의-지형.md",
        title: "제27화 학파들의 대립 — 20세기 초 심리학의 지형",
        excerpt: "20세기 초, 마음의 과학은 서로 다른 진영으로 갈라섰다. 무엇을 보는가(대상)와 어떻게 보는가(방법)를 둘러싸고 구조주의·기능주의·행동주의·게슈탈트가 저마다의 이름을 내걸었고, 정신분석은 그 지형 바깥에서 무의식을 좇았다. 학파들의 싸움이 한창일 무렵, 몇몇 학자는 그 학파들을 한 권의 책으로 묶어 '지도'를 그리기 시작했다 — 학파의 시대가 저물어 가는 20세기 초 심리학의 지형을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=400&h=530&fit=crop",
      },
      28: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_28화_01_프로이트-무의식의-발견.md",
        title: "제28화 프로이트 — 무의식의 발견",
        excerpt: "1885년 가을, 파리 살페트리에르의 강당. 말 한마디로 생겼다가 말 한마디로 사라지는 마비 앞에서, 빈의 젊은 의사 프로이트는 몸이 아니라 마음이 병을 만든다는 낯선 세계를 처음 보았다. 브로이어의 환자 안나 O.는 지난 일을 말로 풀어내는 '말하는 치료'로 나았고, 프로이트는 대화 속에서 자신조차 모르던 마음, 무의식을 만난다. 유혹 이론의 붕괴와 아버지의 죽음, 자기 분석을 거쳐 『꿈의 해석』까지 — '내가 모르는 나'라는 새로운 마음의 영역이 열리던 순간을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=400&h=530&fit=crop",
      },
      29: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_29화_01_프로이트-꿈의-해석.md",
        title: "제29화 프로이트 — 꿈의 해석",
        excerpt: "밤마다 찾아오는 이상한 영상들 — 꿈. 19세기 과학이 '꿈은 뜻없는 소음'이라며 등을 돌린 그곳에서, 프로이트는 무의식이 밤마다 우리에게 말을 거는 길을 보았다. 1895년 벨뷰에서 꾼 '이르마의 주사' 꿈을 스스로 해부하는 데서 출발해, 꿈이 검열을 피해 숨은 소원을 위장해 이루는 장면임을 밝히고, 현상 내용과 잠재 내용·꿈-작업이라는 해석의 도구를 세운다. 1900년 《꿈의 해석》은 훗날 정신분석 운동의 창립 문서가 되고, 초현실주의자들의 꿈 기록으로까지 이어진다 — 한 편의 꿈을 해부하며 프로이트의 꿈 이론이 가지를 뻗어 가는 이야기를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&h=530&fit=crop",
      },
      30: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_30화_01_프로이트-성격-구조와-방어기제.md",
        title: "제30화 프로이트 — 성격 구조와 방어기제",
        excerpt: "나는 왜 이렇게 행동할까. 참을성 있는 사람과 급한 사람, 잘 웃는 사람과 잘 화내는 사람 — 저마다의 성격은 어디서 오는가. 1909년, 말이 무서워 길에 나서지 못하는 다섯 살 소년 '작은 한스'의 공포증에서 출발한 프로이트의 관찰은, 한 사람의 마음을 '원초아·자아·초자아'라는 세 힘이 어우러져 움직이는 그림으로 자라난다. 마음의 평화를 지키려 스스로를 속이는 방어기제(억압·투사·승화…)를 밝혀 내고 — 한 아이의 공포증이 하나의 성격 이론이 되어 가는 과정을 따라간다.",
        card_image_url: "https://images.unsplash.com/photo-1554188248-986adbb73be4?w=400&h=530&fit=crop",
      },
      31: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_31화_01_프로이트-정신분석-운동의-분열.md",
        title: "제31화 프로이트 — 정신분석 운동의 분열",
        excerpt: "한 지붕 아래 모였던 학문은 어떻게 여럿으로 갈라지는가. 1909년 클라크 대학에서 아버지와 왕세자처럼 나란히 앉았던 프로이트와 융. 그 후 운동은 가장 가까운 사람들과의 이별을 겪는다 — 다른 그림을 그린 아들러의 출가, 리비도를 넓힌 융의 반란. 이별을 겪으며 프로이트는 죽음 본능이라는 어두운 생각을 마음에 끌어안고, 개인의 마음에서 인류의 문명으로 눈을 넓힌다. 병과 망명, 마지막 순간까지 — '아버지와 아들'의 이별이 후기 사상으로 자라나는 이야기를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&h=530&fit=crop",
      },
      32: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_32화_01_융-집단무의식과-원형.md",
        title: "제32화 융 — 집단무의식과 원형",
        excerpt: "벽장 속에 조그만 인간을 숨겨 두고 자기만의 의식을 올리던 소년이 있었다. 몇십 년 뒤 그 소년은, 한 번도 만난 적 없는 먼 땅의 의식과 자기 의식이 놀랍도록 닮았다는 것을 알게 된다. 프로이트의 제자였던 융은 환자들의 꿈과 환각에서 겪어 본 적 없는 오래된 이야기들이 저절로 떠오르는 것을 보고, 잊힌 개인의 경험을 넘어 인류가 함께 물려받은 '집단 무의식'과 그 안에 새겨진 '원형'이라는 틀을 세운다. 결별의 어둠 속에서 검은 공책에 환영을 받아 적고 붉은 책을 그려 낸 한 사람이 마음의 가장 깊은 층에 다다른 이야기 — '내 것'이 아닌 마음의 발견을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1518241353330-0f7941c2d9b5?w=400&h=530&fit=crop",
      },
      33: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_33화_01_융-분석-심리학의-실천.md",
        title: "제33화 융 — 분석 심리학의 실천",
        excerpt: "나는 '나' 하나일까, 아니면 마음속에 여럿이 살고 있을까. 1909년 융은 취리히의 병원을 떠나 쿠스나흐트의 자기 집에 진료실을 열고, 죽는 해인 1961년까지 반백 년 가까이 그 방을 지켰다. 가면(페르소나) 뒤의 그림자, 꿈에 자꾸 찾아오는 아니마와 아니무스, 그리고 그 모두를 품는 마음의 중심 '자기' — 낯선 손님들과 한집에서 살아가는 법, 그리고 '나다워진다'는 것의 의미를 한 사람의 진료실에서 풀어낸다.",
        card_image_url: "https://images.unsplash.com/photo-1493246507139-91e8fad9978e?w=400&h=530&fit=crop",
      },
      34: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_34화_01_아들러-열등감과-우월-추구.md",
        title: "제34화 아들러 — 열등감과 우월 추구",
        excerpt: "남보다 못하다는 느낌은 사람을 주저앉히는 병일까, 앞으로 밀어 주는 힘일까. 어릴 적 구루병으로 네 살까지 걷지 못하고 폐렴으로 죽을 고비를 넘긴 빈의 소년 알프레트 아들러는, 병약한 몸과 늘 견주어지는 형이라는 '남보다 못하다는 느낌'을 안고 자라 의사가 되었다. 그 느낌을 '열등감'이라 부른 그는 그것이 병이 아니라 사람을 앞으로 움직이는 힘이며, 그 힘이 남을 이기려는 우월 콤플렉스로 흐르느냐 함께 자라는 공동체 감각으로 흐르느냐가 한 사람의 삶을 가른다고 보았다. 세계 최초의 아동 상담소를 세우고 소파 대신 두 의자를 놓은 한 사람의 걸음을 따라간다.",
        card_image_url: "https://images.unsplash.com/photo-1544027993-37dbfe43562a?w=400&h=530&fit=crop",
      },
      35: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_35화_01_신프로이트파-호나이-설리번-프롬.md",
        title: "제35화 신프로이트파 — 호나이·설리번·프롬",
        excerpt: "한 사람의 마음은 어디서 자라는가. 독일에서 '여자라는 이유'의 벽과 맞서 여성 심리학을 연 카렌 호나이, 미쳤다는 말을 듣던 조현병 환자들과 오래 말을 나눈 해리 스택 설리번, 사회학 책상에서 정신분석으로 건너간 에리히 프롬. 1930~40년대 뉴욕에 모인 세 사람은 프로이트의 무의식을 버리지 않으면서, 마음이 사람과 사람 사이, 그리고 시대와 문화 속에서 자란다는 다른 그림을 그렸다. '중요한 타인'과 기본 불안, 자유로부터의 도피와 사랑의 기술 — 스승의 곁을 떠나 마음의 바깥을 그린 사람들의 이야기를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=400&h=530&fit=crop",
      },
      36: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_36화_01_정신분석의-확산-미국과-세계.md",
        title: "제36화 정신분석의 확산 — 미국과 세계",
        excerpt: "빈의 작은 진료실에서 태어난 '무의식'이라는 낱말은 어떻게 세계의 말이 되었을까. 갈리치아 출신 이민자 브릴이 프로이트의 글을 처음 영어로 옮기고, 존경받던 원로 의사 퍼트남이 새 말에 문을 열고, 1909년 클라크 대학 강연을 계기로 낱말은 대서양을 건넌다. 나치의 박해가 분석가들을 미국으로 밀어낸 두 번째 물결, 전쟁이 키운 군의 정신의학, 그리고 미국에서 자란 학문이 다시 런던·파리·도쿄로 되돌아가는 세 번째 물결까지 — '낱말의 여행'을 따라 정신분석이 세계의 언어가 되어 가는 과정을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?w=400&h=530&fit=crop",
      },
      37: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_37화_01_정신분석의-비판-증거와-윤리.md",
        title: "제37화 정신분석의 비판 — 증거와 윤리",
        excerpt: "정신분석은 과학인가. 포퍼는 반증 가능성이라는 기준을 세워 정신분석을 의사과학으로 보았고, 아이젱크는 1952년 문헌에 실린 19 건의 치료 결과 연구를 다시 세어 그 효과에 의문을 던졌다. 그륀바움의 중간 입장과 2020년 메타분석까지 — 효과를 어떻게 재는가라는 물음은 아직 진행형이다. 그리고 1980년대 '회복 기억 치료'가 남긴 상처는, 치료자가 휘두르는 힘을 지키는 일이 왜 윤리의 문제인지 보여 준다. 증거와 윤리가 만나는 자리를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=400&h=530&fit=crop",
      },
      38: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_38화_01_무의식의-과학적-탐구.md",
        title: "제38화 무의식의 과학적 탐구",
        excerpt: "내 마음은 내가 다 아나요? 시끄러운 모임에서도 내 이름만은 쏙 들어오고, 좋아하는 까닭은 말로 설명되지 않는다 — 의식 너머에서 마음이 하는 일을 실험으로 파고든다. 두 귀에 다른 말을 들려주는 칵테일 파티 효과, 색과 글자가 부딪히는 스트룹, 보지 못하는데 보는 맹시, 잊어도 남는 암묵 기억, 이유보다 먼저 오는 좋아함, 그리고 1957년 극장의 '숨은 광고'까지. 진료실을 떠나 실험실에서 다시 태어난 무의식을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1559757175-5700dde675bc?w=400&h=530&fit=crop",
      },
      39: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_39화_01_코헛-자기-심리학.md",
        title: "제39화 코헛 — 자기 심리학",
        excerpt: "칭찬받고 싶다, 우러르고 싶다, 나와 같은 친구가 필요하다 — 어른이 되면 없어야 할 어린애 버릇일까. 정신분석 전통의 심장부에 있던 하인츠 코헛은 자기애를 미성숙이 아니라 평생 이어지는 필요로 다시 읽었다. 공감을 관찰의 도구로 세우고, 자기대상과 거울·이상화 전이, 자기애적 분노, 그리고 견딜 만한 실망이 자기를 키운다는 '적절한 좌절'까지 — 자기 심리학을 세운 그의 이야기를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1508193638397-1c4234db14d8?w=400&h=530&fit=crop",
      },
      40: {
        dir: "F:/wiki/manuscripts/psychology/volume3",
        file: "3권_40화_01_심층-심리학의-유산.md",
        title: "제40화 심층 심리학의 유산 — 무의식은 오늘 어디에 있을까?",
        excerpt: "그 큰 낱말은 지금 우리에게 무슨 일을 하고 있을까. 검사실의 잉크 반점, 박물관이 된 옛 진료실의 소파, 달리와 프로이트가 만난 날, 이상의 《오감도》, 골목까지 내려온 '무의식'이라는 우리말, 실험실에서 다시 태어난 무의식까지 — 백 년 동안 낱말 하나가 남긴 자리를 두루 돌아본다. 무의식의 시대를 닫는 3권의 마지막 화.",
        card_image_url: "https://images.unsplash.com/photo-1589998059171-988d887df646?w=400&h=530&fit=crop",
      },
      41: {
        dir: "F:/wiki/manuscripts/psychology/volume4",
        file: "4권_41화_01_왓슨-행동주의-선언.md",
        title: "제41화 왓슨 — 행동주의 선언",
        excerpt: "마음의 안쪽을 살피던 심리학이 문을 닫고, 몸이 드러내는 움직임을 다루는 심리학이 문을 열던 때. 그 문 앞에 처음 선 사람은 눈에 보이는 행동만을 심리학의 재료로 삼자고 선언한 존 왓슨이었다. 남부 시골의 엄격한 신앙 집안에서 자라 쥐의 미로로 실험을 배우고, 1913년 〈심리학을 행동주의자가 본다면〉으로 의식이라는 낱말을 지우고, 1920년 레이너 스캔들로 학계를 떠나 광고 회사의 심리학자가 되기까지 — 행동의 시대를 연 사람의 삶과 그가 남긴 빛과 그늘을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1518152006812-edab29b069ac?w=400&h=530&fit=crop",
      },
      42: {
        dir: "F:/wiki/manuscripts/psychology/volume4",
        file: "4권_42화_01_파블로프-고전적-조건화.md",
        title: "제42화 파블로프 — 고전적 조건화",
        excerpt: "개가 종소리만 들어도 침을 흘리게 만들 수 있다. 먹이가 나오기도 전에 종소리만 듣고 몸이 먼저 준비를 갖추는 이 장면 안에, '몸이 저절로 무언가를 미리 배운다'는 이야기가 숨어 있다. 개의 침을 재던 생리학자 파블로프는 우연히 만난 이 반사를 몇 해씩 파고들어 배움의 법칙으로 세웠고, 그 발견은 왓슨과 스키너의 행동주의를 떠받치는 실험의 발판이 되었다 — 무엇을, 어떻게, 어디까지 배우는가라는 물음을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=400&h=530&fit=crop",
      },
      43: {
        dir: "F:/wiki/manuscripts/psychology/volume4",
        file: "4권_43화_01_작은-앨버트-공포의-학습.md",
        title: "제43화 작은 앨버트 — 공포의 학습",
        excerpt: "한 번도 무서워한 적 없던 흰 쥐가, 어느 날 갑자기 무서운 것이 된다. 1920년 볼티모어 존스 홉킨스의 한 방에서 왓슨과 로잘리 레이너는 아기 하나에게 흰 쥐를 보여 주고 등 뒤에서 쇠막대를 울렸다 — 배움으로 공포를 심는 실험이었다. 교과서에 실린 그 장면은 한 세기 동안 '공포는 조건화된다'는 명제의 얼굴이 되었지만, 원래 기록이 보여 주는 것은 그보다 훨씬 흐릿하고 불규칙하다 — 이름조차 확실해지지 않은 아기, 실패로 끝난 제거 계획, 그리고 공포를 지우는 데 성공한 다음 아이 피터까지, '작은 앨버트' 실험의 빛과 그늘을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1522771930-78848d9293e8?w=400&h=530&fit=crop",
      },
      44: {
        dir: "F:/wiki/manuscripts/psychology/volume4",
        file: "4권_44화_01_스키너-조작적-조건화와-강화.md",
        title: "제44화 스키너 — 조작적 조건화와 강화",
        excerpt: "상자 안의 비둘기는 몹시 배가 고팠지만, 먹이는 제가 무엇을 하든 일정한 간격으로 나왔다. 그런데 얼마 지나자 새들은 저마다 다른 동작을 되풀이하기 시작했다 — 자기 동작이 먹이를 부른다고 굳게 믿는 듯이. 이 미신 비둘기 실험에서 스키너는 왜 어떤 행동은 자꾸 하고 어떤 행동은 하지 않게 되는지를 물었다. 답은 마음속이 아니라 행동 뒤에 있었다. 손다이크의 고양이 상자에서 물려받은 법칙을 자기 실험실의 언어로 다시 세우고, 강화와 처벌이라는 두 열쇠로 행동이 늘고 줄어드는 방식을 밝힌 사람 — 발명품을 좋아한 소년이 20세기 심리학의 얼굴이 되기까지를 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1549216580-cdaa97339899?w=400&h=530&fit=crop",
      },
      45: {
        dir: "F:/wiki/manuscripts/psychology/volume4",
        file: "4권_45화_01_스키너-행동설계.md",
        title: "제45화 스키너 — 스키너 상자와 행동 설계",
        excerpt: "1943년, 상자 안의 비둘기 세 마리가 눈앞 화면에 비친 배를 콕콕 쪼아 댔다. 한 마리는 45분 동안 만 번이 넘게 쪼았다. 그 비둘기들은 곧 폭탄 안에 들어가 배를 향해 폭탄을 몰고 갈 예정이었다. 스키너는 행동의 원리를 찾는 데서 멈추지 않고, 그 원리로 무엇인가를 만들어 보려 했다 — 아이에게 글자를 가르치는 기계, 상점처럼 토큰을 쓰는 제도, 아기를 위한 특별한 침대, 그리고 소설 속의 공동체까지. 작은 발명품들은 조용히 자리를 잡았지만, 자유와 존엄이라는 오랜 생각에 도전한 큰 그림은 거센 논란을 불러왔다. 상자 안에서 시작된 원리가 실험실을 나와 학교·병원·가정·사회로 퍼져 나간 이야기 — 그리고 그 기술은 누구를 위해, 누가 정하는가라는 무거운 물음을 남긴 사람을 좇는다.",
        card_image_url: "https://images.unsplash.com/photo-1789044069699-c29964739af9?w=400&h=530&fit=crop",
      },
    },
  },
};

// 마크다운의 상대경로 이미지(![alt](파일명))를 base64 data URL로 치환 (도판 인라인)
async function inlineImagesBase64(markdown, baseDir) {
  const regex = /!\[([^\]]*)\]\(([^)]*)\)/g;
  let result = markdown;
  const matches = [...markdown.matchAll(regex)];
  for (const m of matches) {
    const alt = m[1];
    const src = m[2];
    if (src.startsWith("data:")) continue;
    const filePath = path.resolve(baseDir, src);
    try {
      const buf = await fs.readFile(filePath);
      const mime = src.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
      const dataUrl = `data:${mime};base64,${buf.toString("base64")}`;
      result = result.split(`![${alt}](${src})`).join(`![${alt}](${dataUrl})`);
      console.log(`  🖼️  이미지 인라인: ${src} (${buf.length} bytes)`);
    } catch (e) {
      console.error(`  ⚠️ 이미지 인라인 실패: ${src} (${e.message})`);
    }
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const isUpdateMode = args.includes("--update");
  const key = args.find((a) => !a.startsWith("--"));

  // 시리즈키 없음 / list / --help → 사용법 출력
  if (!key || key === "list" || key === "--help" || key === "-h") {
    console.log("사용법: node scripts/publish-series-episodes.mjs <시리즈키> [화번호...] [--update]");
    console.log("  --update: 이미 업로드된 화도 본문/excerpt/카드 갱신");
    console.log("시리즈키:");
    for (const [k, v] of Object.entries(SERIES_MAP)) {
      const eps = Object.keys(v.episodes).map(Number);
      console.log(`  ${k}  →  ${v.series} (${eps.join(",")}화 · ${v.volumeDir})`);
    }
    console.log("예: node scripts/publish-series-episodes.mjs philosophy 1 2");
    if (key) process.exit(0);
    process.exit(1);
  }

  const seriesInfo = SERIES_MAP[key];
  if (!seriesInfo) {
    console.error(`알 수 없는 시리즈키: ${key}. 가능한 키: ${Object.keys(SERIES_MAP).join(", ")}`);
    process.exit(1);
  }

  const { series, volumeDir, episodes } = seriesInfo;
  const episodeNumbers = args.length > 1
    ? args.slice(1).map(Number).filter((n) => episodes[n])
    : Object.keys(episodes).map(Number);

  if (episodeNumbers.length === 0) {
    console.error(`업로드할 화가 없습니다. 현재 등록: ${Object.keys(episodes).join(", ")}화`);
    process.exit(1);
  }

  console.log(`📤 ${series} 에피소드 업로드 시작: ${episodeNumbers.map((n) => `${n}화`).join(", ")}`);

  for (const ep of episodeNumbers) {
    const info = episodes[ep];
    // episode.dir 가 있으면 그 권(volume) 디렉터리 기준, 없으면 시리즈 기본 volumeDir 사용
    const baseDir = info.dir ?? volumeDir;
    const filePath = path.join(baseDir, info.file);

    let bodyMarkdown;
    try {
      bodyMarkdown = await fs.readFile(filePath, "utf-8");
    } catch {
      console.error(`  ❌ 파일 없음: ${info.file}`);
      continue;
    }

    // 상대경로 이미지 → base64 data URL 인라인 (홈페이지 렌더링 보장, §8.5 규칙 6)
    bodyMarkdown = await inlineImagesBase64(bodyMarkdown, baseDir);

    // title 중복 체크
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/essays?title=eq.${encodeURIComponent(info.title)}&select=id,series,episode_number`,
      {
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      }
    );
    const existing = await checkRes.json();
    const existingRow = existing && existing.length > 0 ? existing[0] : null;

    // --update 옵션: 이미 업로드된 에피소드도 body/excerpt/card 갱신
    if (existingRow && !isUpdateMode) {
      console.log(`  ⏭️  이미 업로드됨: ${info.title} (id: ${existingRow.id}, series: ${existingRow.series ?? "(없음)"}, ep: ${existingRow.episode_number ?? "-"}) — --update 옵션으로 갱신 가능`);
      continue;
    }

    const body = {
      title: info.title,
      excerpt: info.excerpt,
      body_markdown: bodyMarkdown,
      card_image_url: info.card_image_url,
      series,
      episode_number: ep,
    };

    if (existingRow) {
      // UPDATE
      const res = await fetch(`${SUPABASE_URL}/rest/v1/essays?id=eq.${existingRow.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.text();
        console.error(`  ❌ ${info.title} 갱신 실패: ${err}`);
        continue;
      }
      const result = await res.json();
      console.log(`  ✅ ${info.title} → 갱신 (id: ${result[0]?.id ?? existingRow.id}, series=${result[0]?.series ?? series}, ep=${result[0]?.episode_number ?? ep})`);
      continue;
    }

    const res = await fetch(`${SUPABASE_URL}/rest/v1/essays`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error(`  ❌ ${info.title} 업로드 실패: ${err}`);
      continue;
    }

    const result = await res.json();
    console.log(`  ✅ ${info.title} → id: ${result[0]?.id || "ok"} (series=${result[0]?.series}, ep=${result[0]?.episode_number})`);
  }

  console.log("\n📋 완료!");
}

main().catch((e) => {
  console.error("오류:", e.message);
  process.exit(1);
});
