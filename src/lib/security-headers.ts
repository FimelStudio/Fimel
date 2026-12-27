// Kept identical on the Workers renderer and the static asset host.
export const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' https: data: blob:",
    "media-src 'self' blob:", "worker-src 'self' blob:",
    "connect-src 'self' https://studiofimel.com https://download.studiofimel.com https://api.github.com https://*.supabase.co https://cloudflareinsights.com",
    "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
  ].join('; '),
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Strict-Transport-Security':'max-age=86400',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
};
