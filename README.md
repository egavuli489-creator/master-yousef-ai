# MASTER YOUSEF AI — Setup & deployment

## Requirements
- Node.js 20 or newer
- A Supabase project
- An OpenAI-compatible chat-completions provider and its API key

## 1. Supabase setup
1. Create a Supabase project.
2. For a **new database**, run all of `supabase/schema.sql` in SQL Editor.
3. For an **existing database**, run only the atomic usage functions section beginning at `-- Atomic usage reservation` in `supabase/schema.sql`. Do not rerun the table creation statements.
4. In Authentication → URL Configuration, add your production site URL and the allowed `/chat` redirect URL.
5. Copy the Project URL, anon key, and service-role key from Project Settings → API.

## 2. Environment variables
Copy `.env.example` to `.env.local` and fill in the values. Keep `SUPABASE_SERVICE_ROLE_KEY` and `AI_API_KEY` server-only. Never add `NEXT_PUBLIC_` to either secret.

## 3. AI provider
Set `AI_BASE_URL` to the provider's API base URL (without `/chat/completions`), `AI_API_KEY` to its secret key, and `AI_MODEL` to a model actually supported by that provider. The app does not fabricate replies if the provider is unavailable.

## 4. Run locally
```bash
npm install
npm run dev
```

## 5. First administrator
Register an account, then run this once in Supabase SQL Editor, replacing the email:
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## 6. Deploy
Connect the repository to your hosting provider and configure the same environment variables there. Redeploy after changing environment variables.

## Implemented in this source
- Email sign-up, sign-in, and password reset
- Auth-protected chat and admin routes
- Conversation history and streaming responses from a configured provider
- Per-user monthly quota and serialized request/rate reservations (requires the latest SQL functions)
- Supabase row-level security policies
- Basic admin user list, role changes, account suspension, and quota-limit updates

## Not implemented
- Dedicated user dashboard
- Specialist AI tools
- Admin analytics, detailed error-log viewer, and platform-settings UI
- Language switcher

## Verification status
This archive was reviewed and source-level fixes were applied. A production build and live Supabase/provider test have **not** been completed. Install dependencies and run `npm run build`, then test registration, email confirmation, chat streaming, quota exhaustion, rate limiting, and admin actions in a non-production Supabase project before public deployment.
