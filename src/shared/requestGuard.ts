/**
 * GitSight companion request guard.
 *
 * STACK-AGNOSTIC and pure. The companion binds to loopback, but any website
 * open in the user's browser can still send requests to a loopback port. This
 * decides which ones to serve, so a page cannot read a private repo or fire a
 * stash mutation:
 *
 *   - `Host` must be a loopback name. Blocks DNS rebinding, where an attacker
 *     domain is re-pointed at 127.0.0.1 and so looks same-origin.
 *   - `Origin`, when sent, must be loopback too. Any loopback port is fine:
 *     the Vite dev server proxies from a different one.
 *
 * Tests: test/git/requestGuard.test.ts
 */

function isLoopbackHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  );
}

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function isLocalRequest(headers: { host?: string; origin?: string }): boolean {
  const host = headers.host ? hostnameOf(`http://${headers.host}`) : null;
  if (!host || !isLoopbackHostname(host)) return false;
  if (headers.origin === undefined) return true;
  // An opaque origin serialises as "null", which fails to parse -> rejected.
  const origin = hostnameOf(headers.origin);
  return origin !== null && isLoopbackHostname(origin);
}
