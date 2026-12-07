// One format for every phone number we store or search: "+436601234567"
// Austria is assumed when there is no country code.
// Next step (README): libphonenumber-js to also reject numbers that don't exist.
export function normalizePhone(raw: string): string {
  let phone = raw.replace(/[\s\-()/]/g, ''); // remove spaces, dashes, brackets, slashes
  if (phone.startsWith('00')) {
    phone = '+' + phone.slice(2); // 0043… → +43…
  } else if (phone.startsWith('0')) {
    phone = '+43' + phone.slice(1); // 0660… → +43660…
  }
  return phone;
}

// Does the text look like a phone number (only digits and phone symbols)?
export function looksLikePhone(text: string): boolean {
  return /^[\d\s+\-()/]+$/.test(text);
}
