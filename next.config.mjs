/** @type {import('next').NextConfig} */
const PORTAL_URL = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://bhargava-portal.vercel.app').replace(/\/$/, '');
const ADMISSIONS_URL = (process.env.NEXT_PUBLIC_ADMISSIONS_URL || PORTAL_URL).replace(/\/$/, '');

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
];

const nextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: '52mb' }, serverComponentsExternalPackages: ['unpdf'] },
  // Public website holds NO logins. All authentication, dashboards and admissions forms live on Bhargava Portal.
  async redirects() {
    const alias = (source, destination, permanent = false) => ({ source, destination, permanent });
    return [
      alias('/vision', '/about#vision', true),
      alias('/courses', '/programs', true),
      alias('/courses/:slug', '/programs/:slug', true),
      // Auth & Smart Campus -> Bhargava Portal
      alias('/login', `${PORTAL_URL}/login`),
      alias('/app', `${PORTAL_URL}/app`),
      alias('/app/:path*', `${PORTAL_URL}/app/:path*`),
      alias('/crm', `${PORTAL_URL}/crm`),
      alias('/crm/:path*', `${PORTAL_URL}/crm/:path*`),
      alias('/dashboard', `${PORTAL_URL}/crm`),
      alias('/dashboard/:path*', `${PORTAL_URL}/crm/:path*`),
      alias('/student', `${PORTAL_URL}/app/login?as=student`),
      alias('/parent', `${PORTAL_URL}/app/login?as=parent`),
      // Software tools & portal apps live strictly on Bhargava Portal
      alias('/open-book', `${PORTAL_URL}/login`),
      alias('/open-book/:path*', `${PORTAL_URL}/login`),
      alias('/knowledge-base', `${PORTAL_URL}/login`),
      alias('/knowledge-base/:path*', `${PORTAL_URL}/login`),
      alias('/voice-assistant', `${PORTAL_URL}/login`),
      // Admissions Portal -> Bhargava Portal Admissions
      alias('/apply', `${ADMISSIONS_URL}/apply`),
      alias('/track', `${ADMISSIONS_URL}/track`),
      alias('/visit', `${ADMISSIONS_URL}/visit`),
      alias('/scholarship', `${ADMISSIONS_URL}/scholarship`),
      alias('/bsat', `${ADMISSIONS_URL}/scholarship`),
    ];
  },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      { source: '/kb-sw.js', headers: [{ key: 'Service-Worker-Allowed', value: '/app/' }, { key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
};

export default nextConfig;
