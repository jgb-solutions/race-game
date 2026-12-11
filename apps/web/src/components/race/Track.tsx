import type { CSSProperties, RefCallback } from 'react'
import { Car } from './Car'

export type Lane = {
  id: string
  label: string
  /** The car's paint: a CSS colour. */
  color: string
  you?: boolean
  ghost?: boolean
  /** The place once this car has finished (1 to 5), shown at the line. */
  place?: string
  /** A fixed position (0 to 1), for a still picture of a race; a live race sets it through carRef. */
  p?: number
}

/**
 * The race track: a lane per car, a start line and a chequered finish. The track draws the cars;
 * the race moves them, by setting each car's --p (0 to 1) every frame through `carRef`, so no
 * React render runs while they move (globals.css, "The track").
 */
export function Track({
  lanes,
  carRef,
  label,
  children,
}: {
  lanes: readonly Lane[]
  carRef?: (id: string) => RefCallback<HTMLDivElement>
  /** The track's name for screen readers; leave it out where the track is only a picture. */
  label?: string
  /** Drawn over the track, centred: the start lights. */
  children?: React.ReactNode
}) {
  return (
    <div className="track" role={label ? 'group' : undefined} aria-label={label}>
      {lanes.map((lane) => (
        <div key={lane.id} className="lane" data-you={lane.you || undefined} style={{ '--lane-color': lane.color } as CSSProperties}>
          <span className="lane-name" title={lane.label}>
            {lane.label}
          </span>
          <div className="lane-road">
            <div
              ref={carRef?.(lane.id)}
              className="car"
              data-ghost={lane.ghost || undefined}
              style={lane.p === undefined ? undefined : ({ '--p': lane.p } as CSSProperties)}
            >
              <Car />
            </div>
          </div>
          {lane.place && <span className="lane-place">{lane.place}</span>}
        </div>
      ))}
      <span className="finish" aria-hidden="true" />
      {children && <div className="track-overlay absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  )
}
