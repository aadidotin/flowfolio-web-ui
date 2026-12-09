import { useSyncExternalStore } from "react"

/** The theme actually applied to <html> ("light" | "dark"). */
export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange)
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      })
      return () => observer.disconnect()
    },
    () =>
      document.documentElement.classList.contains("dark") ? "dark" : "light"
  )
}
