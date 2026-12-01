// @vitest-environment happy-dom
/** Music player (JioSaavn API, mocked) and the reels feed. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MUSIC_API } from '../../src/lib/music'
import { modules } from '../../src/content'
import { progress } from '../../src/lib/progress'
import { renderAt, useFreshState } from './helpers'

useFreshState()

const song = (id: string, name: string) => ({
  id,
  name,
  duration: 120,
  image: [{ quality: '150x150', url: `https://c.saavncdn.com/${id}.jpg` }],
  downloadUrl: [{ quality: '160kbps', url: `https://aac.saavncdn.com/${id}.mp4` }],
  artists: { primary: [{ name: `Artist ${id}` }] },
})
let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchMock = vi.fn(async (url: string) => {
    const q = new URL(url).searchParams.get('query')!
    return new Response(JSON.stringify({ success: true, data: { results: [song(`${q}-1`, `${q} one`), song(`${q}-2`, `${q} two`)] } }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('study music', () => {
  it('loads songs from the JioSaavn API on play and shows what is playing', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    expect(screen.getByText('Press play to load songs')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Play music' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pause music' })).toBeTruthy())
    expect(fetchMock).toHaveBeenCalledWith(`${MUSIC_API}/api/search/songs?query=lofi%20instrumental&limit=20`, expect.anything())
    const before = screen.getByText(/lofi instrumental (one|two)/).textContent
    await user.click(screen.getByRole('button', { name: 'Next song' }))
    await waitFor(() => expect(screen.getByText(/lofi instrumental (one|two)/).textContent).not.toBe(before))
    await user.click(screen.getByRole('button', { name: 'Previous song' }))
    await user.click(screen.getByRole('button', { name: 'Pause music' }))
    expect(screen.getByRole('button', { name: 'Play music' })).toBeTruthy()
  })

  it('switching mood fetches that mood and volume can change', async () => {
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    await user.click(screen.getByRole('radio', { name: 'Piano' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('query=piano%20instrumental'), expect.anything()))
    expect(screen.getByRole('radio', { name: 'Piano' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0.2' } })
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('0.2')
  })

  it('explains a sleeping or failing music server', async () => {
    fetchMock.mockImplementation(async () => new Response('down', { status: 503 }))
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    await user.click(screen.getByRole('button', { name: 'Play music' }))
    await waitFor(() => expect(screen.getByText(/music server is waking up or unreachable/)).toBeTruthy())
  })

  it('explains an empty mood', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ data: { results: [] } }), { status: 200 }))
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    await user.click(screen.getByRole('button', { name: 'Play music' }))
    await waitFor(() => expect(screen.getByText(/No songs came back for this mood/)).toBeTruthy())
  })

  it('closes with Escape, the close button or a click outside', async () => {
    const { user } = renderAt('/')
    const open = () => user.click(screen.getByRole('button', { name: 'Study music' }))
    await open()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText('Press play to load songs')).toBeNull())
    await open()
    await user.click(screen.getByRole('button', { name: 'Close music panel' }))
    await waitFor(() => expect(screen.queryByText('Press play to load songs')).toBeNull())
    await open()
    fireEvent.mouseDown(document.body)
    await waitFor(() => expect(screen.queryByText('Press play to load songs')).toBeNull())
  })

  it('reports blocked playback', async () => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = () => Promise.reject(new Error('NotAllowedError'))
    const { user } = renderAt('/')
    await user.click(screen.getByRole('button', { name: 'Study music' }))
    await user.click(screen.getByRole('button', { name: 'Play music' }))
    await waitFor(() => expect(screen.getByText(/blocked playback/)).toBeTruthy())
    HTMLMediaElement.prototype.play = play
  })
})

describe('reels', () => {
  const total = modules.reduce((a, m) => a + m.reels.length, 0)
  it('starts without music, then saves and filters reels', async () => {
    const { user } = renderAt('/reels')
    expect(screen.getByRole('heading', { name: `${total} reels, one idea each` })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Start without music' }))
    await waitFor(() => expect(screen.queryByText('Start without music')).toBeNull())
    expect(fetchMock).not.toHaveBeenCalled()
    const first = screen.getAllByRole('region')[0]
    expect(within(first).getByText(modules[0].reels[0].hook.split(' ')[0])).toBeTruthy()
    await user.click(within(first).getByRole('button', { name: 'Save reel' }))
    expect(progress.get().savedReels).toEqual(['1-0'])
    await user.click(screen.getByRole('button', { name: 'Saved (1)' }))
    expect(screen.getAllByRole('region')).toHaveLength(1)
    await user.click(within(screen.getAllByRole('region')[0]).getByRole('button', { name: 'Remove from saved' }))
    expect(screen.getByText('No saved reels yet')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show all reels' }))
    expect(screen.getAllByRole('region')).toHaveLength(total)
  })

  it('reveals lines over time and pauses on tap', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderAt('/reels')
    fireEvent.click(screen.getByRole('button', { name: 'Start without music' }))
    const first = screen.getAllByRole('region')[0]
    await act(async () => vi.advanceTimersByTime(1000))
    expect(within(first).getAllByRole('listitem').length).toBe(1)
    await act(async () => vi.advanceTimersByTime(2400))
    expect(within(first).getAllByRole('listitem').length).toBe(2)
    fireEvent.click(within(first).getByRole('button', { name: 'Pause reel' }))
    await act(async () => vi.advanceTimersByTime(5000))
    expect(within(first).getAllByRole('listitem').length).toBe(2)
    expect(within(first).getByText('Paused')).toBeTruthy()
    vi.useRealTimers()
  })

  it('starts with music, toggles auto-scroll and handles keyboard shortcuts', async () => {
    const { user } = renderAt('/reels')
    await user.click(screen.getByRole('button', { name: /Start with music/ }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const auto = screen.getByRole('button', { name: 'Auto-scroll' })
    expect(auto.getAttribute('aria-pressed')).toBe('true')
    await user.click(auto)
    expect(auto.getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'j' })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'm' })
    await user.click(screen.getByRole('button', { name: 'Next reel' }))
    await user.click(screen.getByRole('button', { name: 'Previous reel' }))
    await user.selectOptions(screen.getByLabelText('Music mood'), 'chill')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('query=chill%20beats'), expect.anything()))
    expect(screen.getByRole('link', { name: 'Close reels' }).getAttribute('href')).toBe('/')
  })

  it('every reel links to its lesson', () => {
    renderAt('/reels')
    const links = screen.getAllByRole('link', { name: 'Open the full lesson' }).map((a) => a.getAttribute('href'))
    expect(links).toHaveLength(total)
    for (const h of links) expect(modules.some((m) => `/learn/${m.slug}` === h)).toBe(true)
  })
})
