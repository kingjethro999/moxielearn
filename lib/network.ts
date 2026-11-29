import dns from "node:dns";
import net from "node:net";

let configured = false;

/**
 * Node 24's Happy Eyeballs attempt timeout defaults to 250ms, which can abort
 * TLS handshakes on IPv6-disabled Linux hosts before IPv4 fallback succeeds.
 */
export function ensureReliableNodeNetworking(): void {
  if (configured) return;
  configured = true;
  try {
    dns.setDefaultResultOrder("ipv4first");
  } catch {
    // Ignore in runtimes that disallow DNS ordering overrides.
  }
  try {
    if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
      net.setDefaultAutoSelectFamilyAttemptTimeout(3000);
    }
  } catch {
    // Ignore if unavailable.
  }
}
