import { useSyncExternalStore } from 'react'
import { authClient } from '#/lib/auth-client'

const subscribe = () => () => {}

/**
 * Current session for pages whose server render does not know the user.
 *
 * The auth client may already hold a session while React is still hydrating,
 * which would not match the signed-out HTML from the server. This reports no
 * session until hydration is done, then the real one.
 */
export function useHydratedSession() {
  const { data: session } = authClient.useSession()
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  return hydrated ? session : null
}
