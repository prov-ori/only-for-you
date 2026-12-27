# Private Vercel deployment
This branch is for Vercel, not GitHub Pages. **Do not enable GitHub Pages for it.**
1. Import repository into a personal Vercel project. Select Other framework, build command npm run build, output dist. Deploy this branch (or make it the production branch after verifying).
2. Add server-only environment variables OFY_ALLOWED_EMAILS (exactly two comma-separated Google emails) and OFY_SESSION_SECRET (at least 32 cryptographically random characters, never expose to browser). Add for production and preview if used. Redeploy.
3. In the existing Supabase project, add exact HTTPS production URL including /login.html to Authentication / URL Configuration / Redirect URLs. Keep the existing calendar URLs.
4. Test unauthenticated requests to /, /config.js, /images/<file>, /videos/<file>, /letters/<file>, and source/build files. Only /login.html, /login.js, /supabase.js and /robots.txt are intentionally public. Direct protected URLs return 401 or redirect without personal content. Test with both allowed Google accounts, unknown account, logout, and mobile.
5. After live verification, unpublish and disable GitHub Pages (source branch None) and make the GitHub repository private. No prior public copies can be guaranteed deleted.
The site uses the existing Supabase progress table. Prior device-only progress remains on the original domain; progress synced to Supabase follows the user.
Offline download is disabled for privacy. Authorized viewers can still copy content they receive. Server sessions expire in at most 15 minutes and renew while the app is active. 
