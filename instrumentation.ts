/**
 * Runs once when the server starts. Node-only work lives in instrumentation-node.ts; this exact
 * `if` lets Next.js leave it out of the edge build (it uses node:dns / node:net).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
