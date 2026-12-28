/**
 * 한솔 통합 서점 — 구글 시트 입금 확인 안내 메일 템플릿
 *
 * 이 파일은 견본입니다. 아래 순서대로 설정하기 전에는 아무 일도 하지 않습니다.
 *
 * (1) 구글 스프레드시트를 새로 만듭니다. 시트 두 개와 머리글은 (4)에서 자동으로 만들어집니다.
 *     - 「주문대장」: 계속 쓰는 대장. CSV의 9개 열 뒤에 「안내메일 발송일」이 붙습니다.
 *     - 「CSV가져오기」: 스튜디오의 kakao-order-ledger.csv를 잠시 올려 두는 곳
 *     CSV를 넣는 자세한 순서는 docs/csv-import-guide.md를 보세요.
 * (2) 「확장 프로그램 → Apps Script」를 열고 이 파일 내용을 모두 붙여 넣습니다.
 * (3) 아래 CONFIG의 TODO 항목을 실제 값으로 바꿉니다.
 * (4) 편집기에서 setupSheet()를 실행하고 권한을 승인합니다.
 * (5) 둘 중 하나를 고릅니다.
 *     - 자동: 왼쪽 시계 모양 「트리거 → 트리거 추가」, 함수 onEdit, 이벤트 소스 「스프레드시트에서」, 유형 「수정 시」
 *     - 수동: 시트에서 주문 줄을 고르고 메뉴 「한솔 서점 → 입금 확인 메일 보내기」
 * (6) testSendSample()을 실행해 본인 메일로 먼저 시험합니다.
 *
 * 고객의 이름·연락처가 구글 계정에 저장됩니다. 시트를 「링크가 있는 모든 사용자」로 공유하지 마세요.
 */

const CONFIG = {
  SHEET_NAME: '주문대장',
  IMPORT_SHEET: 'CSV가져오기',
  OWNER_EMAIL: 'TODO_대표_메일_주소',      // TODO: 시험 메일을 받을 본인 주소
  OWNER_NAME: '한솔 한경동',               // TODO: 보내는 사람 이름 확인
  REPLY_TO: 'TODO_답장_받을_메일_주소',    // TODO: 고객 답장을 받을 주소
  BANK_NAME: '카카오뱅크',                 // TODO: 은행 확인
  BANK_ACCOUNT: '3333061674908',           // TODO: 계좌번호 확인
  OWNER_PHONE: '010-8710-9935'             // TODO: 문의 전화 확인
};

const HEADERS = ['주문번호', '날짜', '구매자명', '연락처/이메일', '도서', '금액', '입금 상태', '발급 상태', '비고', '안내메일 발송일'];
const CSV_COLUMNS = 9; // 스튜디오 CSV의 열 수. 10번째 열은 이 시트에서만 씁니다.
const DEPOSIT_STATES = ['입금대기', '입금확인', '환불'];
const ISSUE_STATES = ['미발급', '발급완료', '전달완료'];
const PAID = '입금확인';

/** 시트를 열 때 메뉴를 추가합니다. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('한솔 서점')
    .addItem('입금 확인 메일 보내기', 'sendSelectedRow')
    .addItem('CSV를 주문대장에 합치기', 'mergeCsv')
    .addItem('시트 머리글 준비', 'setupSheet')
    .addToUi();
}

/** 시트와 머리글을 준비합니다. 기존 주문은 지우지 않습니다. */
function setupSheet() {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(CONFIG.SHEET_NAME) || book.insertSheet(CONFIG.SHEET_NAME);
  if (!book.getSheetByName(CONFIG.IMPORT_SHEET)) book.insertSheet(CONFIG.IMPORT_SHEET);
  const missing = HEADERS.length - sheet.getMaxColumns();
  if (missing > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), missing);
  const range = sheet.getRange(1, 1, 1, HEADERS.length);
  const current = range.getDisplayValues()[0];
  const conflict = current.some(function (v, i) { return v.trim() && v.trim() !== HEADERS[i]; });
  if (conflict) throw new Error('1행에 다른 머리글이 있습니다. 덮어쓰지 않았으니 머리글 순서를 확인해 주세요.');
  range.setValues([HEADERS]).setFontWeight('bold').setBackground('#f5eddd');
  sheet.setFrozenRows(1);
  const rows = Math.max(sheet.getMaxRows() - 1, 1);
  const list = function (values) { return SpreadsheetApp.newDataValidation().requireValueInList(values, true).build(); };
  sheet.getRange(2, 7, rows, 1).setDataValidation(list(DEPOSIT_STATES));
  sheet.getRange(2, 8, rows, 1).setDataValidation(list(ISSUE_STATES));
}

/**
 * 메뉴: 「CSV가져오기」 시트의 주문을 「주문대장」에 합칩니다.
 * 같은 주문번호는 CSV 값으로 바꾸고, 「안내메일 발송일」은 지킵니다. 시트에만 있는 주문은 그대로 둡니다.
 * 스크립트가 고친 내용은 편집 트리거를 부르지 않으므로, 합칠 때 메일은 나가지 않습니다.
 */
function mergeCsv() {
  const ui = SpreadsheetApp.getUi();
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    setupSheet();
    const book = SpreadsheetApp.getActive();
    const source = book.getSheetByName(CONFIG.IMPORT_SHEET);
    const sheet = book.getSheetByName(CONFIG.SHEET_NAME);
    const incoming = source.getDataRange().getDisplayValues();
    const last = sheet.getLastRow();
    const current = last > 1 ? sheet.getRange(2, 1, last - 1, HEADERS.length).getDisplayValues() : [];
    const result = mergeRows_(current, incoming);
    if (result.error) { ui.alert('합치지 않았습니다.\n' + result.error); return; }
    const short = result.rows.length + 1 - sheet.getMaxRows();
    if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short);
    const target = sheet.getRange(2, 1, result.rows.length, HEADERS.length);
    target.setNumberFormat('@'); // 전화번호 앞자리 0과 날짜 모양을 지킵니다.
    sheet.getRange(2, 6, result.rows.length, 1).setNumberFormat('#,##0');
    target.setValues(result.rows.map(function (r) {
      return r.map(function (v, i) { return i === 5 ? Number(v) : v.charAt(0) === '=' ? "'" + v : v; });
    }));
    SpreadsheetApp.flush();
    source.clear();
    ui.alert('새 주문 ' + result.added + '건, 갱신 ' + result.updated + '건을 합쳤습니다. 메일은 보내지 않았습니다.');
  } finally {
    lock.releaseLock();
  }
}

/** 시트 없이 도는 계산. 한 줄이라도 이상하면 아무것도 바꾸지 않도록 오류를 돌려줍니다. */
function mergeRows_(current, incoming) {
  const head = (incoming[0] || []).map(function (v) { return v.replace(/^\uFEFF/, '').trim(); });
  const expected = HEADERS.slice(0, CSV_COLUMNS);
  if (expected.some(function (v, i) { return v !== head[i]; })) {
    return { error: '「' + CONFIG.IMPORT_SHEET + '」 1행이 스튜디오 CSV 머리글과 다릅니다.\n필요한 순서: ' + expected.join(', ') };
  }
  const money = function (v) { return String(v).replace(/[,\s원₩]/g, ''); };
  const rows = current.map(function (r) { const copy = r.slice(); copy[5] = money(copy[5]) || '0'; return copy; });
  const index = {};
  rows.forEach(function (r, i) { if (r[0].trim()) index[r[0].trim()] = i; });
  const broken = rows.findIndex(function (r) { return !/^\d+$/.test(r[5]); });
  if (broken >= 0) return { error: '「' + CONFIG.SHEET_NAME + '」 ' + (broken + 2) + '번째 줄의 금액을 확인해 주세요.' };
  const seen = {};
  let added = 0, updated = 0;
  for (let i = 1; i < incoming.length; i++) {
    const r = incoming[i].slice(0, CSV_COLUMNS);
    if (!r.join('').trim()) continue;
    const no = r[0].trim();
    const where = (i + 1) + '번째 줄: ';
    r[0] = no;
    r[5] = money(r[5]);
    if (!no) return { error: where + '주문번호가 없습니다.' };
    if (seen[no]) return { error: where + '주문번호 ' + no + '이(가) 두 번 나옵니다.' };
    if (!/^\d+$/.test(r[5])) return { error: where + '금액이 숫자가 아닙니다.' };
    if (DEPOSIT_STATES.indexOf(r[6]) < 0 || ISSUE_STATES.indexOf(r[7]) < 0) return { error: where + '입금 상태나 발급 상태를 확인해 주세요.' };
    seen[no] = true;
    if (no in index) { rows[index[no]] = r.concat(rows[index[no]][CSV_COLUMNS]); updated++; }
    else { rows.push(r.concat('')); added++; }
  }
  if (!added && !updated) return { error: '가져올 주문이 없습니다.' };
  return { rows: rows, added: added, updated: updated };
}

/**
 * 「입금 상태」가 입금확인으로 바뀌면 안내 메일을 보냅니다.
 * 이름이 onEdit이라 트리거를 추가하지 않아도 제한된 권한으로 한 번 불립니다.
 * 그때는 메일 권한이 없으므로 아무것도 하지 않고, (5)에서 추가한 트리거만 일하게 합니다.
 */
function onEdit(e) {
  if (!e || !e.range || e.authMode !== ScriptApp.AuthMode.FULL) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.SHEET_NAME) return;
  const depositCol = HEADERS.indexOf('입금 상태') + 1;
  if (e.range.getColumn() > depositCol || e.range.getLastColumn() < depositCol) return;
  for (let row = Math.max(2, e.range.getRow()); row <= e.range.getLastRow(); row++) processRow_(sheet, row);
}

/** 메뉴: 지금 고른 주문 한 줄에 보냅니다. */
function sendSelectedRow() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSheet();
  const row = sheet.getActiveRange().getRow();
  if (sheet.getName() !== CONFIG.SHEET_NAME || row < 2) { ui.alert('「' + CONFIG.SHEET_NAME + '」 시트에서 주문 줄을 먼저 골라 주세요.'); return; }
  const order = readOrder_(sheet, row);
  const answer = ui.alert(order.buyerName + ' 님 (' + order.contact + ')께 입금 확인 메일을 보낼까요?', ui.ButtonSet.YES_NO);
  if (answer === ui.Button.YES) ui.alert(processRow_(sheet, row));
}

/** 한 줄을 확인하고 조건이 맞을 때만 보냅니다. 결과를 한국어로 돌려줍니다. */
function processRow_(sheet, row) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000); // 연달아 고쳐도 두 번 보내지 않도록
  try {
    const order = readOrder_(sheet, row);
    if (order.deposit !== PAID) return '입금 상태가 「입금확인」이 아닙니다.';
    if (order.sentAt) return '이미 ' + order.sentAt + '에 보냈습니다.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.contact)) return '연락처가 이메일 주소가 아니어서 보내지 않았습니다.';
    try {
      sendBuyerNotice(order);
    } catch (err) {
      console.error('안내 메일 실패 ' + order.orderNo + ': ' + err.message);
      sheet.getRange(row, HEADERS.indexOf('안내메일 발송일') + 1).setNote('발송 실패: ' + err.message);
      return '메일을 보내지 못했습니다: ' + err.message;
    }
    const cell = sheet.getRange(row, HEADERS.indexOf('안내메일 발송일') + 1);
    cell.setValue(Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'));
    cell.clearNote();
    SpreadsheetApp.flush();
    return '메일을 보냈습니다.';
  } finally {
    lock.releaseLock();
  }
}

function readOrder_(sheet, row) {
  const v = sheet.getRange(row, 1, 1, HEADERS.length).getDisplayValues()[0].map(function (s) { return s.trim(); });
  return { orderNo: v[0], date: v[1], buyerName: v[2], contact: v[3], books: v[4], amount: v[5], deposit: v[6], issue: v[7], note: v[8], sentAt: v[9] };
}

/** 입금 확인 안내 메일 한 통을 보냅니다. */
function sendBuyerNotice(order) {
  if (/TODO/.test(CONFIG.REPLY_TO)) throw new Error('CONFIG의 REPLY_TO를 먼저 바꿔 주세요.');
  MailApp.sendEmail({
    to: order.contact,
    subject: '[한솔 통합 서점] 입금을 확인했습니다 (' + order.orderNo + ')',
    body: buildNoticeBody(order),
    name: CONFIG.OWNER_NAME,
    replyTo: CONFIG.REPLY_TO
  });
}

function buildNoticeBody(order) {
  const amount = Number(String(order.amount).replace(/[^\d.]/g, ''));
  const books = order.books.split(' / ').filter(String).map(function (t) { return '『' + t + '』'; }).join(', ');
  return [
    order.buyerName + ' 님, 안녕하세요. ' + CONFIG.OWNER_NAME + '입니다.',
    '입금을 확인했습니다. 감사합니다.',
    '',
    '주문번호: ' + order.orderNo,
    '도서: ' + books,
    '금액: ' + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원',
    '입금 계좌: ' + CONFIG.BANK_NAME + ' ' + CONFIG.BANK_ACCOUNT,
    '',
    '전달 파일은 대표가 구매자 이름 워터마크를 넣어 만든 뒤 첨부합니다. 준비되는 대로 따로 보내드리겠습니다.',
    '파일을 받으시면 다운로드한 뒤 크롬(Chrome)에서 열어 주세요.',
    '',
    '문의: ' + CONFIG.OWNER_PHONE
  ].join('\n');
}

/** 본인 메일로 견본을 보냅니다. */
function testSendSample() {
  if (/TODO/.test(CONFIG.OWNER_EMAIL)) throw new Error('CONFIG의 OWNER_EMAIL을 먼저 바꿔 주세요.');
  sendBuyerNotice({ orderNo: 'HS-000000-001', buyerName: '홍길동(시험)', contact: CONFIG.OWNER_EMAIL, books: '바람의 정원, 철학을 걷다', amount: '12000' });
}
