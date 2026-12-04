import { useEffect } from 'react'

let finishScroll = null

const cleanUrl = () => {
  const { pathname, search } = window.location
  window.history.replaceState(null, '', `${pathname}${search}`)
}

const resetScroll = () => {
  if (!finishScroll) return
  finishScroll()
  finishScroll = null
}

const scrollToId = (id, smooth = true) => {
  const target = document.getElementById(id)
  if (!target) return false

  resetScroll()

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    .matches

  if (!smooth || reduceMotion) {
    target.scrollIntoView({ behavior: 'instant', block: 'start' })
    return target
  }

  // Off-screen sections use content-visibility, so their placeholder heights
  // change as a long smooth scroll reveals them and the page lands too far.
  // Lay them out first, then animate to a stable target.
  const sections = Array.from(document.querySelectorAll('#main > *, body > footer'))
  sections.forEach((section) => {
    section.dataset.prevVisibility = section.style.contentVisibility
    section.style.contentVisibility = 'visible'
  })
  void document.body.offsetHeight

  target.scrollIntoView({ behavior: 'smooth', block: 'start' })

  let timer
  const restore = () => {
    sections.forEach((section) => {
      section.style.contentVisibility = section.dataset.prevVisibility || ''
      delete section.dataset.prevVisibility
    })
    window.clearTimeout(timer)
    window.removeEventListener('scrollend', restore)
    finishScroll = null
  }
  finishScroll = restore

  // `scrollend` is not available in every browser, hence the fallback timer.
  window.addEventListener('scrollend', restore, { once: true })
  timer = window.setTimeout(restore, 1400)

  return target
}

/**
 * In-page anchors scroll smoothly to their section without leaving a #fragment
 * in the address bar. Plain href="#id" markup is kept so links still work if
 * JS is unavailable or if the target hasn't mounted yet.
 */
export function useHashScroll(ready = true) {
  useEffect(() => {
    const handleClick = (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }

      const link = event.target.closest?.('a[href^="#"]')
      if (!link || link.target === '_blank') return

      const hash = link.getAttribute('href')
      if (!hash || hash === '#') return

      const id = decodeURIComponent(hash.slice(1))
      const target = scrollToId(id)
      if (!target) return

      // The skip link must also move keyboard focus, not just scroll.
      if (link.classList.contains('skip-link')) {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
        target.focus({ preventScroll: true })
      }

      event.preventDefault()
      cleanUrl()
    }

    document.addEventListener('click', handleClick)
    return () => {
      document.removeEventListener('click', handleClick)
      resetScroll()
    }
  }, [])

  // Deep links only resolve once the below-the-fold sections have mounted.
  useEffect(() => {
    if (!ready || !window.location.hash) return
    scrollToId(decodeURIComponent(window.location.hash.slice(1)), false)
    cleanUrl()
  }, [ready])
}
