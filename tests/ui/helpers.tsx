import { cleanup, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App'
import { MusicProvider } from '../../src/components/MusicProvider'
import { progress } from '../../src/lib/progress'

export function useFreshState() {
  beforeEach(() => {
    localStorage.clear()
    progress.reset()
  })
  afterEach(cleanup)
}

export function renderAt(path: string) {
  const user = userEvent.setup()
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <MusicProvider>
        <App />
      </MusicProvider>
    </MemoryRouter>,
  )
  return { user, ...utils }
}
