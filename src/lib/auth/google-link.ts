/**
 * Google sign-in links to the account with the same email (allowDangerousEmailAccountLinking).
 * Registration doesn't prove the email, so an unconfirmed account's password may belong to
 * someone else: Google just proved who owns the address, so that password (and what came with
 * it) is dropped before the link.
 */
export function hasUnprovenPassword(account: { emailVerified: Date | null; passwordHash: string | null } | null): boolean {
  return account !== null && account.emailVerified === null && account.passwordHash !== null;
}
