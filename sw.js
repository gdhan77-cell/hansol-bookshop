// 아무것도 캐시하지 않습니다. 화면 이동이 실패했을 때(오프라인)만 안내문을 보여 줍니다.
const OFFLINE_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>인터넷 연결 안내 · 한솔 통합 서점</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fcfbf6;color:#253931;font:18px/1.8 "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all}
main{max-width:480px;margin:20px;padding:32px 24px;background:#fffdf8;border:1px solid rgba(37,57,49,.15);border-radius:20px;text-align:center}
h1{font-size:26px;margin:0 0 12px}a{display:inline-flex;align-items:center;min-height:54px;padding:0 28px;border-radius:14px;background:#2e5a47;color:#fcfbf6;text-decoration:none;font-weight:700}</style></head>
<body><main><h1>인터넷에 연결되어 있지 않아요</h1><p>와이파이나 데이터 연결을 확인한 뒤 다시 열어 주세요.<br>문의 전화 010-8710-9935</p><a href="">다시 열기</a></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  );
});
