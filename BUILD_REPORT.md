# 제작 보고서 — 한솔 통합 서점

작성일 2026-12-29. GitHub push와 배포는 하지 않았습니다.

## 구현 요약

- 고객용 `index.html`: 4권 진열, 2권 신청, 합계, 계좌·번호·문안 복사, 문자 앱 연결, FAQ, 다크 화면, PWA
- 대표용 `admin.html`: 원본 등록, 유형 감지, 워터마크 발급, 안전 검사와 다운로드 잠금, 주문 대장, 매출 요약, CSV·JSON
- `js/core/watermark.js`: 정원형·바람형·일반 HTML의 관리자 코드 제거와 구매자 표시 주입
- 구글 시트 메일 템플릿, 로드맵, 사양 요약

## 단위 테스트

`node --test tests/` (Node 20.20.2): **69개 통과, 실패 0개**

## 브라우저 점검

Playwright Chromium, 로컬 정적 서버 `/hansol-bookshop/` 하위 경로에서 확인했습니다.

| 항목 | 결과 |
| --- | --- |
| 4권 진열, 준비 중 2권 비활성 | 통과 |
| 12,000원 → 2권 27,000원, 선택 비우기 | 통과 |
| 책·이름이 빠졌을 때 안내와 포커스 이동 | 통과 |
| 문안·계좌·번호 복사(클립보드 값까지 대조) | 통과 |
| 문자 링크 안드로이드 `?body=`, 아이폰 `&body=` | 통과(주소만 확인) |
| 390×844, 1280×800 가로 넘침 | 두 화면 모두 0 |
| 버튼·입력칸 높이 48px 이상 | 통과 |
| 두 화면 콘솔 오류 | 0 |
| 서버가 끊겼을 때 오프라인 안내 | 통과 |
| 정원형 더미 발급: 금지 토큰 18건 → 0건, 이름 5회 | 통과 |
| 바람형 더미 발급: 금지 토큰 20건 → 0건, 이름 5회 | 통과 |
| 내려받은 두 파일: 목록·본문 열기, 관리자 버튼 없음, 콘솔 오류 0 | 통과 |
| 주문 추가 → 상태 변경 → 발급완료 → 전달완료 | 통과 |
| CSV BOM, 내보내기 → 삭제 → 가져오기 동일 복원 | 통과 |
| JSON 백업·복원, 잘못된 파일 거부 | 통과 |
| 원본 캐시 저장 → 새로고침 → 삭제 | 통과 |

더미 외에 확인한 변형: 이름에 따옴표·`</script>`·`$&` 포함, `BUYER` 선언 없음, 작은따옴표 선언, `.license`·`#stamp` 없음, 일반 HTML, 약 49만 자 바람형. 모두 0건으로 통과했습니다. 본문에 「관리자 모드」라는 문장이 있는 파일은 의도대로 다운로드가 잠겼습니다.

## 확인하지 못한 것

- **실제 원고 2권**: Perplexity 세션에서는 파일을 받지 못해 시험하지 못했습니다. 배포 전 대표 세션에서 실제 원본 2권으로 발급·열기를 따로 검증했습니다(`docs/VERIFICATION.md` 3~4절: 금지 토큰 18건/20건 → 0건, 구매자용 파일 목록·본문 정상, 콘솔 오류 0).
- 실제 휴대전화의 문자 앱·메일 앱 열림, 카카오톡 안의 화면, 삼성 인터넷, Safari
- 음성 낭독 소리와 인쇄 결과
- 이메일 초안 버튼의 실제 메일 앱 실행(주소 생성은 단위 테스트로 확인)
- Apps Script는 열 맞춤과 합치기 계산을 가짜 시트로만 시험했고, 실제 구글 환경에서 실행하지 않았습니다. 메일도 보내지 않았습니다.
- 실제 GitHub Pages 주소에서의 동작: 배포 후 대표 세션이 라이브에서 따로 검증했습니다(`docs/VERIFICATION.md` 7절).

테스트 브라우저는 `sms:` 링크를 누른 뒤 클릭에 반응하지 않았습니다. 버튼 하나만 있는 빈 페이지에서도 같아서 테스트 환경의 특성으로 판단했고, 나머지 버튼은 새 화면에서 확인했습니다.

## 사양에서 보완한 점

- 바람형은 책에 원래 있던 이름과 새 대각선 글자가 겹쳐, 이 경우만 새 글자를 아래로 내렸습니다.
- 작은 금색 글자는 대비를 위해 `#7f5630`으로 조금 진하게 했습니다.
- 여러 권 주문은 한 권만 내려받아도 사양대로 `발급완료`가 되지만, 남은 책을 바로 안내합니다.
- 이미 `전달완료`인 주문은 다시 내려받아도 상태를 되돌리지 않습니다.
- 다른 코드가 `admin` 값을 읽는 변형에서는 책이 멈추지 않도록 `admin=false` 선언을 남깁니다.
- 두 화면이 함께 쓰는 `js/dom.js`와 테스트용 더미 `tests/fixtures/`를 추가했습니다.
- 두 화면에 CSP `connect-src 'none'`을 넣어 페이지의 데이터 전송을 막았습니다.

## 알려진 한계

- 안전 검사는 관리자 글자와 요소가 남았는지를 봅니다. 책의 모든 기능이 정상인지까지 보증하지 않습니다.
- 책 상단바가 화면 위에 고정되는 구조라면 구매자 배너가 그 윗부분을 가릴 수 있습니다.
- 바람형 더미에는 인쇄할 때 본문을 숨기는 규칙이 있습니다. 같은 규칙이 있는 책은 인쇄 시 워터마크도 함께 숨겨집니다.
- 워터마크는 HTML을 고칠 줄 아는 사람이 지울 수 있습니다.
- `admin.html`에는 로그인이 없습니다. 주소를 아는 사람은 빈 도구를 열 수 있지만 대표의 원본과 주문은 볼 수 없습니다.
- 주문 대장은 한 브라우저에만 암호화 없이 저장됩니다. 기기 간 동기화가 없으니 JSON 백업이 필요합니다.
- 대장에 추가하지 않고 직접 발급하면 새로고침 뒤 자동 번호가 겹칠 수 있습니다.
- 주문번호가 없는 5열 대장을 두 번 가져오면 주문이 중복됩니다.
- 이메일 초안에는 파일이 자동 첨부되지 않습니다. 일부 메일 앱은 긴 본문을 자를 수 있습니다.
- Google Fonts를 받을 때 일반 접속 정보는 구글에 전달됩니다.

## 파일 목록

```
hansol-bookshop/BUILD_REPORT.md
hansol-bookshop/README.md
hansol-bookshop/admin.html
hansol-bookshop/css/admin.css
hansol-bookshop/css/shop.css
hansol-bookshop/docs/PRD.md
hansol-bookshop/docs/apps-script-bridge.gs
hansol-bookshop/docs/csv-import-guide.md
hansol-bookshop/docs/roadmap.md
hansol-bookshop/icons/icon-192.png
hansol-bookshop/icons/icon-512.png
hansol-bookshop/icons/icon-maskable-512.png
hansol-bookshop/index.html
hansol-bookshop/js/admin/ledger-ui.js
hansol-bookshop/js/admin/studio.js
hansol-bookshop/js/core/backup.js
hansol-bookshop/js/core/cart.js
hansol-bookshop/js/core/delivery.js
hansol-bookshop/js/core/format.js
hansol-bookshop/js/core/ledger.js
hansol-bookshop/js/core/sms.js
hansol-bookshop/js/core/watermark.js
hansol-bookshop/js/data/books.js
hansol-bookshop/js/dom.js
hansol-bookshop/js/shop.js
hansol-bookshop/js/store-idb.js
hansol-bookshop/manifest.webmanifest
hansol-bookshop/package.json
hansol-bookshop/robots.txt
hansol-bookshop/sw.js
hansol-bookshop/tests/apps-script.test.mjs
hansol-bookshop/tests/backup.test.mjs
hansol-bookshop/tests/cart.test.mjs
hansol-bookshop/tests/data.test.mjs
hansol-bookshop/tests/delivery.test.mjs
hansol-bookshop/tests/fixtures/sample-book-garden-dummy.html
hansol-bookshop/tests/fixtures/sample-book-wind-dummy.html
hansol-bookshop/tests/format.test.mjs
hansol-bookshop/tests/ledger.test.mjs
hansol-bookshop/tests/sms.test.mjs
hansol-bookshop/tests/watermark.test.mjs
```
