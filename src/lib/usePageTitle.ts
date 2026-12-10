import { useEffect } from 'react'

const SITE_TITLE = document.title

/** Names the browser tab while a page is open. */
export function usePageTitle(title: string | undefined): void {
  useEffect(() => {
    if (!title) return
    document.title = `${title} · Lumen`
    return () => {
      document.title = SITE_TITLE
    }
  }, [title])
}
