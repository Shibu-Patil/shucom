import { useEffect, useState } from 'react'

/**
 * Returns the id of the section currently closest to the top of the viewport.
 * Sections below the fold mount after hydration, so the DOM is watched and the
 * section list is refreshed as soon as they appear.
 */
export function useScrollSpy(ids, offset = 160) {
  const [activeId, setActiveId] = useState(ids[0] ?? '')

  useEffect(() => {
    let sections = []
    let signature = ''

    const update = () => {
      if (!sections.length) return
      const scrollPosition = window.scrollY + offset
      let current = sections[0].id

      sections.forEach((section) => {
        const top = section.getBoundingClientRect().top + window.scrollY
        if (top <= scrollPosition) current = section.id
      })

      setActiveId(current)
    }

    const refresh = () => {
      const found = ids
        .map((id) => document.getElementById(id))
        .filter(Boolean)
        .sort(
          (a, b) =>
            a.getBoundingClientRect().top - b.getBoundingClientRect().top,
        )
      const next = found.map((section) => section.id).join('|')
      if (next !== signature) {
        signature = next
        sections = found
      }
      update()
    }

    refresh()

    const mutations = new MutationObserver(refresh)
    mutations.observe(document.body, { childList: true, subtree: true })

    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)

    return () => {
      mutations.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [ids, offset])

  return activeId
}
