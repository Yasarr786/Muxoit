import { lookup } from "dns/promises";
import net from "net";
import { UserError } from "../media";

function priv(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === "::1" || l === "::" || /^f[cd]/.test(l) || l.startsWith("fe80") || (l.startsWith("::ffff:") && priv(l.slice(7)));
}

/** Rejects non-http(s), credentials, odd ports, and hosts that resolve to private/loopback addresses. */
export async function validateUrl(raw: unknown): Promise<URL> {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2000) throw new UserError("Paste a valid video URL.");
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new UserError("That does not look like a valid URL."); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new UserError("Only http(s) links are supported.");
  if (u.username || u.password) throw new UserError("Links containing a username or password are not allowed.");
  if (process.env.ALLOW_PRIVATE_URLS === "1") return u; // testing only
  if (u.port && u.port !== "80" && u.port !== "443") throw new UserError("Links with unusual ports are not allowed.");
  const h = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const blocked = new UserError("That address is not allowed (private or local network).");
  if (net.isIP(h)) { if (priv(h)) throw blocked; return u; }
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) throw blocked;
  try {
    const addrs = await lookup(h, { all: true });
    if (!addrs.length || addrs.some((a) => priv(a.address))) throw blocked;
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError("Could not resolve that website's address.");
  }
  return u;
}
