/**
 * Race's own car, seen from the side, nose to the right: a low open-wheel racer with a rear wing,
 * a driver's helmet and a number roundel. The body takes the lane's colour (currentColor); the
 * outline stays dark so the car reads on every theme's asphalt.
 *
 * The wheels turn with the distance driven: their angle comes from the car's --p in CSS
 * (globals.css, `.car-wheel`), so they spin while the car moves and stop when it stops, with no
 * JavaScript per frame.
 */
const OUTLINE = '#1a1328'

export function Car() {
  return (
    <svg viewBox="0 0 64 28" aria-hidden="true" focusable="false">
      {/* Rear wing: two struts and the blade. */}
      <path d="M7 15 L9 7 M11 15 L12 7" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" />
      <rect x="3" y="4" width="13" height="4" rx="1.5" fill="currentColor" stroke={OUTLINE} strokeWidth="1.5" />
      {/* Body: a long low wedge from the engine cover to the nose cone. */}
      <path
        d="M5 20 C5 15 8 13 14 13 L24 13 C26 9 31 7 36 8 L40 13 L54 15 C59 16 62 18 62 20 C62 22 60 22.5 57 22.5 L8 22.5 C6 22.5 5 21.5 5 20 Z"
        fill="currentColor"
        stroke={OUTLINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* A light racing stripe and the front wing. */}
      <path d="M14 17 L58 18.2" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M52 22.5 L63 22.5 L63 19.5" fill="none" stroke={OUTLINE} strokeWidth="1.8" strokeLinejoin="round" />
      {/* The driver's helmet and visor. */}
      <circle cx="31" cy="9.5" r="4" fill="#fffef7" stroke={OUTLINE} strokeWidth="1.5" />
      <path d="M31.5 8 L35 8.6 L34.4 10.8 L31.5 10.6 Z" fill={OUTLINE} />
      {/* Number roundel. */}
      <circle cx="45" cy="17.5" r="2.6" fill="#fffef7" stroke={OUTLINE} strokeWidth="1" />
      <Wheel cx={14} />
      <Wheel cx={51} />
    </svg>
  )
}

/** A tyre with three spokes, so its turning shows. */
function Wheel({ cx }: { cx: number }) {
  return (
    <g className="car-wheel">
      <circle cx={cx} cy="21.5" r="5.5" fill={OUTLINE} />
      <circle cx={cx} cy="21.5" r="3" fill="#c9c3d9" />
      <path d={`M${cx} 18.5 V24.5 M${cx - 2.6} 20 L${cx + 2.6} 23 M${cx - 2.6} 23 L${cx + 2.6} 20`} stroke={OUTLINE} strokeWidth="1.1" />
      <circle cx={cx} cy="21.5" r="0.9" fill={OUTLINE} />
    </g>
  )
}
