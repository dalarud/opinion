export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.AUTO_SYNC !== "off" && !process.env.NETLIFY && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const { startSchedule } = await import("./lib/sync");
    startSchedule();
  }
}
