// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import Header from '#/components/Header'
import { authClient } from '#/lib/auth-client'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: any) => <a href={to}>{children}</a>,
}))
vi.mock('#/lib/auth-client', () => ({ authClient: { useSession: vi.fn() } }))

it('hydrates signed-out HTML when the browser already has a session', async () => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  const useSession = vi.mocked(authClient.useSession as any)
  const container = document.createElement('div')
  document.body.append(container)

  useSession.mockReturnValue({ data: null })
  container.innerHTML = renderToString(<Header />)
  expect(container.textContent).toContain('Sign In')

  useSession.mockReturnValue({ data: { user: { name: 'Ram' } } })
  const onRecoverableError = vi.fn()
  const root = await act(async () =>
    hydrateRoot(container, <Header />, { onRecoverableError }),
  )

  expect(onRecoverableError).not.toHaveBeenCalled()
  expect(container.textContent).toContain('Dashboard')
  await act(async () => root.unmount())
})
