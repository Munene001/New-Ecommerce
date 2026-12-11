// The visitor's IP address, for lead tracking (shop_leads, shopowner_leads).
//
// Behind Cloudflare and nginx, x-forwarded-for is a chain such as
// "2c0f:...:74ce, 162.158.231.138" (visitor, then proxies). Storing the whole
// chain overflowed ip_address (varchar(45)) and the insert failed.
//
// Order: cf-connecting-ip (Cloudflare's visitor IP), then the first entry of
// x-forwarded-for, then x-real-ip. At most 45 characters (the longest IPv6
// text form), or null.

const MAX_IP_LENGTH = 45;

interface HeaderSource {
  get(name: string): string | null;
}

export function clientIpFrom(headers: HeaderSource): string | null {
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
    headers.get("x-real-ip"),
  ];

  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (ip) return ip.slice(0, MAX_IP_LENGTH);
  }
  return null;
}
