/*
 * What to say when signing in or up fails. The server's own wording is used where it is already
 * written for people; the cases where it is not get a sentence that says what to do next.
 */
export function friendlyAuthError(error, mode) {
  const status = error?.status;
  const message = error?.message || "";
  if (!status && /failed to fetch|networkerror|load failed/i.test(message)) {
    return "We could not reach the server. Check your connection and try again.";
  }
  if (status === 401) return "Incorrect email or password. Check both and try again.";
  if (status === 403) return "This account has been disabled. Ask an administrator to turn it back on.";
  if (status === 409) return "An account with this Gmail address already exists. Sign in instead.";
  if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  return message || (mode === "register" ? "Could not create your profile." : "Could not sign you in.");
}
