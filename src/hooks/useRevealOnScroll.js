import { useEffect } from 'react'

/**
 * Adds `.is-visible` to any element carrying `data-reveal` once it enters
 * the viewport. Motion is skipped for users who prefer reduced motion.
 * A MutationObserver makes it work for content mounted after first paint.
 */
export function useRevealOnScroll() {
  useEffect(() => {
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    if (reduceMotion || !('IntersectionObserver' in window)) {
      const showAll = () => {
        document
          .querySelectorAll('[data-reveal]:not(.is-visible)')
          .forEach((element) => element.classList.add('is-visible'))
      }
      showAll()
      const fallbackObserver = new MutationObserver(showAll)
      fallbackObserver.observe(document.body, { childList: true, subtree: true })
      return () => fallbackObserver.disconnect()
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    )

    const watch = (root) => {
      root
        .querySelectorAll('[data-reveal]:not(.is-visible)')
        .forEach((element) => observer.observe(element))
    }
    watch(document)

    const mutations = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== 1) return
          if (node.matches?.('[data-reveal]:not(.is-visible)')) {
            observer.observe(node)
          }
          if (node.querySelectorAll) watch(node)
        })
      })
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      mutations.disconnect()
    }
  }, [])
}
