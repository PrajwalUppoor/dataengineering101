// jsdom has no media playback; stub it so the music provider can mount in render tests.
if (typeof window !== 'undefined' && typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.pause = function () {}
  HTMLMediaElement.prototype.play = function () {
    return Promise.resolve()
  }
}
