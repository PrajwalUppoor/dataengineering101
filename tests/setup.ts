import { MotionGlobalConfig } from 'framer-motion'

// Tests check structure and content, not motion: make every animation finish instantly.
MotionGlobalConfig.skipAnimations = true

if (typeof window !== 'undefined') {
  // Use framer-motion's JS animation path instead of the DOM's Web Animations API.
  if (typeof Element !== 'undefined') delete (Element.prototype as { animate?: unknown }).animate
  // No media playback in DOM test environments; stub it so the music provider can mount.
  if (typeof HTMLMediaElement !== 'undefined') {
    HTMLMediaElement.prototype.pause = function () {}
    HTMLMediaElement.prototype.play = function () {
      return Promise.resolve()
    }
  }
  // Browser APIs the DOM test environment lacks
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  ;(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IO
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
}
