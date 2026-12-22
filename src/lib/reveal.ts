/** Scrolls just far enough to show `el`; does nothing when it is already on screen. */
export const reveal = (el: Element | null) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
