export function demoMode(env: Record<string, string | undefined>) {
  if (env.DEMO_LOGIN !== "true") return;
  try {
    const origin = new URL(env.APP_ORIGIN ?? ""),
      database = new URL(env.DATABASE_URL ?? "");
    const local = (host: string) =>
      ["localhost", "127.0.0.1", "[::1]"].includes(host);
    if (
      !["postgres:", "postgresql:"].includes(database.protocol) ||
      !database.hostname ||
      !/^\/[a-z0-9_-]*_demo$/i.test(database.pathname) ||
      database.searchParams.has("database")
    )
      return;
    if (
      env.MOIT_ENV === "staging" &&
      env.NODE_ENV === "production" &&
      origin.protocol === "https:" &&
      env.APP_ORIGIN === origin.origin
    )
      return "staging";
    if (
      (!env.MOIT_ENV || env.MOIT_ENV === "development") &&
      env.NODE_ENV !== "production" &&
      origin.protocol === "http:" &&
      local(origin.hostname) &&
      local(database.hostname)
    )
      return "local";
  } catch {
    return;
  }
}

export function demoEnabled(env: Record<string, string | undefined>) {
  return demoMode(env) !== undefined;
}
