type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Turns technical errors (Supabase, network, database triggers) into a short,
 * translated message. Raw server text is never shown for known cases, and no
 * personal data is included.
 */
export function friendlyError(t: T, e: unknown): string {
  const msg = String((e as any)?.message ?? e ?? '');
  const limit = msg.match(/limit_reached:(\w+):(\d+)/);
  if (limit) return t('premium.limitReached', { n: limit[2] });
  if (/network request failed|failed to fetch|networkerror|timeout|ENOTFOUND|offline/i.test(msg)) return t('errors.network');
  if (/invalid login credentials/i.test(msg)) return t('auth.badCredentials');
  if (/email not confirmed/i.test(msg)) return t('auth.notConfirmed');
  if (/user already registered|already been registered/i.test(msg)) return t('auth.alreadyRegistered');
  if (/rate limit|too many requests|429/i.test(msg)) return t('errors.tooMany');
  if (/jwt|not_signed_in|unauthorized|401/i.test(msg)) return t('errors.session');
  if (/not_allowed|permission denied|42501|row-level security/i.test(msg)) return t('errors.forbidden');
  if (/already_in_group/.test(msg)) return t('family.alreadyInGroup');
  if (/member_limit/.test(msg)) return t('family.limitShort');
  if (/invite_not_found/.test(msg)) return t('family.inviteGone');
  return t('errors.generic');
}
