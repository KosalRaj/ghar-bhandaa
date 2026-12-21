/**
 * @file Better Auth Server Initialization.
 * @description Configures and instantiates the Better Auth instance with Drizzle ORM SQLite adapter
 * and TanStack Start cookie management.
 */

import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { env as cfEnv, waitUntil } from 'cloudflare:workers'
import { getDB } from '#/db/index'
import * as schema from '#/db/schema'
import { sendAccountEmail } from '#/lib/email.server'
import type { AccountEmail } from '#/lib/email.server'

/**
 * Creates and configures the Better Auth server instance using the provided Cloudflare environment.
 *
 * @param env - Optional environment object containing the Cloudflare D1 `DB` binding. If not provided, falls back to `cloudflare:workers` global `env`.
 * @returns Configured Better Auth instance with email/password authentication and TanStack Start cookies plugin.
 * @throws Error if the Cloudflare D1 `DB` binding is missing from the environment context.
 *
 * @example
 * ```ts
 * const auth = getAuth(context.env)
 * const session = await auth.api.getSession({ headers })
 * ```
 */
export function getAuth(env?: any) {
  const actualEnv = env?.DB ? env : cfEnv
  if (!actualEnv || !actualEnv.DB) {
    throw new Error(
      `Cloudflare D1 DB binding is required but not provided in env context. Resolved: ${JSON.stringify(
        Object.keys(actualEnv || {}),
      )}`,
    )
  }
  const db = getDB(actualEnv.DB)

  // Sent after the response, so its timing does not reveal which addresses have an account.
  const send = async (kind: AccountEmail, to: string, path: string) => {
    const link = new URL(path, getRequestUrl().origin).href
    waitUntil(
      sendAccountEmail(actualEnv, kind, to, link).catch((err) =>
        console.error(`Could not send the ${kind} email:`, err),
      ),
    )
  }

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }) =>
        send('reset', user.email, `/reset-password?token=${token}`),
      onExistingUserSignUp: ({ user }) =>
        send('existing', user.email, '/forgot-password'),
      // The reset link was opened from the inbox, so the address is confirmed too. This lets the
      // real owner take over an account that someone else registered with their address.
      onPasswordReset: async ({ user }) => {
        await db
          .update(schema.user)
          .set({ emailVerified: true })
          .where(eq(schema.user.id, user.id))
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      // Confirming does not sign in: the password may have been chosen by someone else.
      autoSignInAfterVerification: false,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: ({ user, token }) =>
        send(
          'confirm',
          user.email,
          `/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent('/login?notice=confirmed')}`,
        ),
    },
    // The app calls these from its own server functions, which limit how often they run.
    disabledPaths: [
      '/sign-up/email',
      '/request-password-reset',
      '/send-verification-email',
    ],
    // Cloudflare sets this header. Visitors can fake the default, `x-forwarded-for`, to avoid the
    // sign-in limit.
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    plugins: [tanstackStartCookies()],
  })
}
