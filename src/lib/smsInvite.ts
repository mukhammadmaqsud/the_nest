// Open the device's composer. The user reviews and sends; no SMS gateway is used.
export function normalizeInvitePhone(value: string) {
  const number = value.replace(/[\s().-]/g, '');
  return /^\+[1-9][0-9]{7,14}$/.test(number) ? number : null;
}

export function smsInviteUrl(number: string, text: string, userAgent = navigator.userAgent) {
  const recipient = number ? normalizeInvitePhone(number) : '';
  if (recipient === null) return null;
  const separator = /iPhone|iPad|iPod/.test(userAgent) ? '&' : '?';
  return `sms:${recipient}${separator}body=${encodeURIComponent(text)}`;
}
