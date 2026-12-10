/** Same rule as the API (ADMIN_PASSWORD_RULE): 12–72 chars with lower, upper and a digit. */
export const ADMIN_PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,72}$/;
export const ADMIN_PASSWORD_HINT = 'At least 12 characters with an upper-case letter, a lower-case letter and a digit.';

export function passwordProblem(password: string): string | null {
  if (password.length < 12) return 'Use at least 12 characters';
  if (password.length > 72) return 'Use at most 72 characters';
  if (!ADMIN_PASSWORD_RULE.test(password)) return 'Include an upper-case letter, a lower-case letter and a digit';
  return null;
}
