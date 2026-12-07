import { Cloud, Spiral, Squiggle, Star } from './doodles'

const items = [
  { Component: Star, x: '6%', y: '14%', size: 28, color: '#ffd84a', rotation: -8, duration: 7 },
  { Component: Squiggle, x: '92%', y: '10%', size: 36, color: '#7fb8a0', rotation: 10, duration: 8 },
  { Component: Spiral, x: '95%', y: '32%', size: 36, color: '#7eb1d6', rotation: -6, duration: 10 },
  { Component: Star, x: '88%', y: '54%', size: 22, color: '#ffd84a', rotation: 12, duration: 7 },
  { Component: Star, x: '48%', y: '92%', size: 18, color: '#b9dcf2', rotation: 0, duration: 8 },
] as const

const sidebarClouds = [
  { side: 'left', x: '2.6rem', y: '33%', size: 44, delay: '-3s', duration: '24s' },
  { side: 'right', x: '2.3rem', y: '43%', size: 48, delay: '-6s', duration: '26s' },
] as const

function AmbientRail({ side }: Readonly<{ side: 'left' | 'right' }>) {
  const clouds = sidebarClouds.filter((item) => item.side === side)

  return (
    <div className={`ambient-rail ambient-rail--${side}`}>
      <div className="ambient-rail-line" />

      {clouds.map(({ delay, duration, size, x, y }, index) => (
        <div
          className="ambient-cloud"
          key={`${side}-cloud-${index}`}
          style={{
            left: x,
            top: y,
            ['--ambient-delay' as string]: delay,
            ['--ambient-duration' as string]: duration,
          }}
        >
          <Cloud color="#fffdf7" size={size} stroke="#b7c5c1" />
        </div>
      ))}

      <div className="ambient-orb ambient-orb--small" style={{ top: '74%', left: '3.1rem' }} />
      <div className="ambient-orb ambient-orb--large" style={{ top: '87%', left: '0.3rem' }} />
      <div className="ambient-dot-cluster" style={{ top: '38%', left: side === 'left' ? '4.9rem' : '0.4rem' }}>
        <span />
        <span />
        <span />
      </div>
    </div>
  )
}

export function BackgroundDoodles() {
  return (
    <div aria-hidden="true" className="bg-doodles pointer-events-none absolute inset-0 z-0 overflow-x-clip">
      <AmbientRail side="left" />
      <AmbientRail side="right" />
      {items.map(({ Component, color, duration, rotation, size, x, y }, index) => (
        <div
          key={`${x}-${y}-${index}`}
          className="float-doodle absolute"
          style={{
            left: x,
            top: y,
            ['--r' as string]: `${rotation}deg`,
            animationDuration: `${duration}s`,
            animationDelay: `${-index * 0.7}s`,
          }}
        >
          <Component color={color} size={size} />
        </div>
      ))}
    </div>
  )
}
