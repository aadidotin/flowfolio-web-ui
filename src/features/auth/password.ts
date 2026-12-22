/** The server's password rules, for sign-up and password reset. */
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

/** What's wrong with a new password and its confirmation, if anything. */
export function newPasswordErrors(password: string, confirm: string) {
  const found: { password?: string; confirm?: string } = {}
  if (password.length < PASSWORD_MIN)
    found.password = `Use at least ${PASSWORD_MIN} characters.`
  else if (password.length > PASSWORD_MAX)
    found.password = `Use ${PASSWORD_MAX} characters or fewer.`
  else if (confirm !== password) found.confirm = "Passwords don't match."
  return found
}
