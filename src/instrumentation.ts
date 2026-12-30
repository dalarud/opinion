export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.AUTO_SYNC !== "off" && !process.env.CLOUDFLARE) {
    const { startSchedule } = await import("./lib/sync");
    startSchedule();
  }
}
