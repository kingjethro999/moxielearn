export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureReliableNodeNetworking } = await import("./lib/network");
    ensureReliableNodeNetworking();
  }
}
