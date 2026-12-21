/**
 * @file UI Preference Server Functions.
 * @description Reads display preferences from cookies so the first render matches them.
 */

import { createServerFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

/** Whether the portal sidebar should start expanded. Defaults to `true`. */
export const getSidebarOpen = createServerFn({ method: 'GET' }).handler(
  () => getCookie('sidebar_state') !== 'false',
)
