# Coding Standards

## TypeScript

- Strict mode enabled
- No `any` types - use proper typing or `unknown`
- Define interfaces for all props, API responses, and data models
- Use type inference where obvious, explicit types where helpful

## React

- Functional components only (no class components)
- Use hooks for state and side effects
- Keep components focused - one job per component
- Extract reusable logic into custom hooks

## Next.js

- Server components by default
- Only use `'use client'` when needed (interactivity, hooks, browser APIs)
- Use Server Actions for form submissions and simple mutations
- Use API routes when you need:
  
  
  
  - Long-running operations
  - Specific HTTP status codes or headers
  - Endpoints for future mobile/CLI clients
  - Third-party integrations
- Otherwise, fetch data directly in server components
- Dynamic routes if it needed

## Tailwind CSS v4

**CRITICAL**: We are using Tailwind CSS v4, which uses CSS-based configuration.

- **DO NOT** create `tailwind.config.ts` or `tailwind.config.js` files (those are for v3)
- All theme configuration must be done in CSS using the `@theme` directive in `src/app/globals.css`
- Use CSS custom properties for colors, spacing, etc.
- No JavaScript-based config allowed

Example v4 configuration:

```css
@import "tailwindcss";

@theme {
  --color-primary: oklch(50% 0.2 250);
}

## File Organization

- Components: `src/components/[feature]/ComponentName.tsx`
- Pages: `src/app/[route]/page.tsx`
- Server Actions: `src/actions/[feature].ts`
- Types: `src/types/[feature].ts`
- Lib/Utils: `src/lib/[utility].ts`

## Naming

- Components: PascalCase (`ItemCard.tsx`)
- Files: Match component name or kebab-case
- Functions: camelCase
- Constants: SCREAMING_SNAKE_CASE
- Types/Interfaces: PascalCase (no prefix)

## Styling

- Tailwind CSS for all styling
- Use shadcn/ui components where applicable
- No inline styles
- Dark mode first, light mode as option

## Database

- Use Prisma ORM for all database operations
- Always use `prisma migrate dev` for schema changes (not `db push`)
- Run `prisma migrate status` before committing to verify migrations are in sync
- Production deployments must run `prisma migrate deploy` before the app starts

## Data Fetching

- Server components fetch directly with Prisma
- Client components use Server Actions
- Validate all inputs with Zod

## Error Handling

- Use try/catch in Server Actions
- Return `{ success, data, error }` pattern from actions
- Display user-friendly error messages via toast

## Testing

Vitest (`npm test`), configured in `vitest.config.mts`.

- **What we test**: utilities (pure code in `src/lib/`: rules, validation, formatting, URL state, reducers) and Server Actions (`src/actions/`). **No component tests**: no `.tsx` tests, no DOM, no React Testing Library. UI is checked in the browser.
- **Where**: `tests/<feature>/<name>.test.ts` for utilities, `tests/actions/<action-file>.test.ts` for Server Actions (e.g. `tests/actions/favorites.test.ts`).
- **Utilities**: call the function directly, no mocks. Put the logic you want to test in `src/lib/` as pure functions (inject dependencies such as the clock or a sender, like `redeemCodeWith` and `verifyCredentials`).
- **Server Actions**: mock what the action calls, not the action. `vi.mock` the services (`@/server/...`), `@/server/auth`, `@/server/rate-limit`, and Next with `tests/helpers/next.ts` (`navigationMock()`, `cacheMock()`; `redirect()` throws `redirectError(url)`). Then test the action's own job: invalid input refused before any service call, auth / active session / rate limit checked, each service refusal mapped to its French message, thrown errors turned into the generic message, the redirect target.
- **No database in unit tests**: `@/lib/prisma` is mocked when a module imports it. Queries, transactions and constraints are covered by the `npm run *:check` scripts on the Neon dev branch.
- Every bug fix in a utility or an action gets a test that would have caught it.
- Mock call counts are reset before each test (`clearMocks`); set per-test return values with `mockResolvedValueOnce`.

## Code Quality

- No commented-out code unless specified
- No unused imports or variables
- Keep functions under 50 lines when possible
```
