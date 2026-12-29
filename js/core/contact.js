// 전달 방법에 따라 연락처 칸의 안내가 달라진다.
// 카카오톡 1:1은 문안을 복사해 대화방에 붙여넣는 방식이라 연락처가 없어도 된다.
// 이메일은 파일을 보낼 주소가 필요하다.
export const DELIVERY_WAYS = ["카카오톡", "이메일"];

export function contactGuide(way) {
  if (way === "이메일") {
    return {
      label: "이메일 주소 (파일 받으실 곳)",
      placeholder: "예: name@example.com",
      inputMode: "email",
      autocomplete: "email",
      hint: "보내 드릴 이메일 주소를 적어 주세요."
    };
  }
  return {
    label: "카카오톡 ID 또는 전화번호 (선택)",
    placeholder: "예: 카카오톡 ID · 010-0000-0000 (없어도 됩니다)",
    inputMode: "text",
    autocomplete: "off",
    hint: "답장을 받으실 곳이 있으면 적어 주세요. 비워 두어도 됩니다."
  };
}

/** 이메일 전달인데 주소가 비어 있으면 true */
export function contactMissing(way, value) {
  return way === "이메일" && !String(value ?? "").trim();
}
