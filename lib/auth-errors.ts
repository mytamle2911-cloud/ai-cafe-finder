export function isInvalidAccessTokenError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;

  const authError = error as { status?: unknown; code?: unknown };
  return authError.status === 401 || authError.code === "bad_jwt";
}
