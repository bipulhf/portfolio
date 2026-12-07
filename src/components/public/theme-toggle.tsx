import { PUBLIC_THEME_OPTIONS, type PublicTheme } from "~/lib/public-theme";
import { prefetchThemeStylesheet, usePublicTheme } from '~/components/public/public-theme'
import { cx } from '~/components/portfolio/lib/styles'
import { prefetchStudioScene } from '~/components/public/prefetch-studio'

/** Warm whatever a theme needs before it is picked: the 3D scene for Studio, its stylesheet for Minimal. */
function prefetchFor(theme: PublicTheme) {
  return () => (theme === 'studio' ? prefetchStudioScene() : prefetchThemeStylesheet(theme))
}

const options = PUBLIC_THEME_OPTIONS

export function ThemeToggle({
  className,
}: Readonly<{
  className?: string
}>) {
  const { setTheme, theme } = usePublicTheme()

  return (
    <div
      aria-label="Switch portfolio theme"
      className={cx('public-theme-toggle', className)}
      role="group"
    >
      {options.map((option) => {
        const active = theme === option.value

        return (
          <button
            aria-pressed={active}
            className={cx('public-theme-toggle__button', active && 'is-active')}
            key={option.value}
            onClick={() => setTheme(option.value)}
            onFocus={prefetchFor(option.value)}
            onPointerEnter={
              prefetchFor(option.value)
            }
            type="button"
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
