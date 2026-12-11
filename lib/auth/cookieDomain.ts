// Which Domain the Supabase session cookies are set on, by request host.
//
// - Platform and shop subdomains (paziatech.co.ke, *.paziatech.co.ke): the
//   shared COOKIE_DOMAIN (".paziatech.co.ke"), so one sign-in covers them all.
//   This is exactly what was set before for every host.
// - A shop's custom domain: no Domain (a host-only cookie). The browser rejects
//   a ".paziatech.co.ke" cookie there, so customers could never stay signed in.
// - Development: no Domain, as before.
//
// When the host is unknown (empty), keep the shared domain: the old behaviour.

const DEFAULT_COOKIE_DOMAIN = ".paziatech.co.ke";

interface CookieDomainOptions {
  isProduction?: boolean;
  cookieDomain?: string;
}

export function cookieDomainFor(
  host: string | null | undefined,
  {
    isProduction = process.env.NODE_ENV === "production",
    cookieDomain = process.env.COOKIE_DOMAIN || DEFAULT_COOKIE_DOMAIN,
  }: CookieDomainOptions = {},
): string | undefined {
  if (!isProduction) return undefined;

  const hostname = (host ?? "").split(":")[0].trim().toLowerCase().replace(/\.$/, "");
  if (!hostname) return cookieDomain;

  const base = cookieDomain.replace(/^\./, "").toLowerCase();
  if (hostname === base || hostname.endsWith(`.${base}`)) return cookieDomain;

  return undefined;
}
