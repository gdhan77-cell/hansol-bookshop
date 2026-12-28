// 도서 4권 데이터와 두 화면이 함께 쓰는 공통 상수.
export const BOOKS = [
  { id:"philosophy", title:"바람의 정원, 철학을 걷다", short:"바람의정원", meta:"5부 100편 · 철학 에세이",
    price:12000, status:"on", detailUrl:"https://hansoltalk.kr/philosophy/",
    blurb:"명함이 사라진 자리에서 비로소 시작되는 질문. 나를 묻고, 관계·세상·계절·삶을 걷는 100편. 눈으로 읽고 귀로 듣는 에세이 앱.",
    sample:"맛보기 3편 공개 (1편 「나는 누구인가」 · 56편 「시낭송의 힘」 · 78편 「바람의 정원」)",
    features:["검색 · 북마크 · 읽음 진도 · 오늘의 한 편","글자 크기 조절 · 다크 화면","여성/남성 음성 낭독"] },
  { id:"wind", title:"바람이 분다, 생각해야겠다", short:"바람이분다", meta:"6부 110편 · 철학 에세이",
    price:15000, status:"on", detailUrl:"https://hansoltalk.kr/wind/",
    blurb:"시 한 편과 철학자 한 사람을 나란히 놓고, 오늘 밤의 질문으로 닫는 에세이 110편.",
    sample:"맛보기 3편 공개 (1부 1편 「우물 속의 사나이」 · 5부 1편 「바람이 분다, 살아야겠다」 · 6부 18편 「어제도 가고 오늘도 갈」)",
    features:["검색 · 북마크 · 읽음 진도 · 오늘의 한 편","글자 크기 조절 · 다크 화면","여성/남성 음성 낭독"] },
  { id:"myeongni", title:"명리정해", short:"명리정해", meta:"기초부터 간명까지 · 사주명리 안내서",
    price:null, status:"soon",
    blurb:"음양오행의 기초부터 격국·용신·간명 실전까지 — 명리 상담 마스터 무극 선인의 사주명리 안내서.",
    sample:"출간 준비 중" },
  { id:"ilju", title:"일주별 낭송시 추천 (60일주)", short:"일주별낭송시", meta:"60일주 × 낭송시 추천",
    price:null, status:"soon",
    blurb:"60일주마다 어울리는 낭송시를 골라 소개하는 단행본. 탈고 후 공개됩니다.",
    sample:"출간 준비 중" }
];

export const PHONE_DISPLAY = "010-8710-9935";
export const PHONE_DIGITS = "01087109935";
export const BANK_ACCOUNT = "3333061674908";
export const THEME_KEY = "hansol.bookshop.theme";
export const ORDERS_KEY = "hansol.bookshop.orders.v1";
export const SLOTS_KEY = "hansol.bookshop.slots.v1";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** 브라우저 메모리의 내용을 파일로 내려받는다(서버를 거치지 않음). */
export function downloadFile(name, content, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
