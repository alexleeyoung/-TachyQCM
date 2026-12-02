This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Authentication setup (Auth.js v5)

Variables are listed in `.env.example`. Generate `AUTH_SECRET` with `npx auth secret` (use a different one in production).

### Google sign-in

1. In the [Google Cloud Console](https://console.cloud.google.com), create a project (e.g. `TachyQCM`).
2. **OAuth consent screen** (Google Auth Platform): app name **TachyQCM**, your support email, audience **External**, then add the TachyQCM logo under Branding. While the app is in *Testing*, only the listed test users can sign in; publish it before launch.
3. **Clients → Create client** of type **Web application**:
   - Authorized JavaScript origins: `http://localhost:3000` and `https://<domain>`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google` and `https://<domain>/api/auth/callback/google`
4. Copy the client ID and secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` (in `.env` locally, in the Vercel project settings for production).

Preview deployments have their own URLs, which Google doesn't accept as wildcards: Google sign-in only works on localhost and the production domain.

### Emails (Resend)

Set `RESEND_API_KEY` and `EMAIL_FROM`. Until a domain is verified in Resend, `onboarding@resend.dev` only delivers to the Resend account's own address. Without a key, development prints the verification and reset links in the server console.

### Rate limiting (Upstash)

Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (Upstash Redis, available from the Vercel Marketplace). Without them, rate limiting is disabled and a warning is logged.

### Tests

`npm test` runs the Vitest suite (`tests/`).
