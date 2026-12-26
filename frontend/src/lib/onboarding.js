/*
 * Whether to show the first-time set-up after signing in. It is shown to an account that has
 * uploaded nothing, once per browser; after that it is reached from the dashboard.
 */
const key = (userId) => `skilldna-onboarding-seen:${userId}`;

export function hasSeenOnboarding(userId) {
  try {
    return localStorage.getItem(key(userId)) === "1";
  } catch {
    return true; // without storage we cannot remember, so never force it
  }
}

export function markOnboardingSeen(userId) {
  try {
    localStorage.setItem(key(userId), "1");
  } catch {
    // private browsing: nothing to do
  }
}

/** Where to go after signing in. `loadProfile` is only called if the set-up has not been seen. */
export async function destinationAfterSignIn(userId, loadProfile) {
  if (hasSeenOnboarding(userId)) return "/app";
  try {
    const profile = await loadProfile();
    return profile?.documents?.length === 0 ? "/app/onboarding" : "/app";
  } catch {
    return "/app";
  }
}
