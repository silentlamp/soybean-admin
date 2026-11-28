const minPasswordCharacters = 12;
const maxPasswordBytes = 72;
const encoder = new TextEncoder();

export function validateOperatorPassword(password: string, mode: 'login' | 'new-password' = 'login'): string {
  if (!password) return 'Enter a password.';
  if (encoder.encode(password).length > maxPasswordBytes) return 'Use no more than 72 UTF-8 bytes.';
  if (mode === 'new-password' && Array.from(password).length < minPasswordCharacters) {
    return 'Use at least 12 characters.';
  }
  return '';
}
