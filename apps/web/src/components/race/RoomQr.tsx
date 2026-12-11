import { useMemo } from 'react'
import { encode } from 'uqr'

/**
 * The room link as a QR code, for a friend on the same couch: drawn as one SVG path from uqr's grid
 * (no innerHTML, no image request), dark on a white tile so phone cameras read it in either theme.
 */
export function RoomQr({ url, label }: { url: string; label: string }) {
  const { d, size } = useMemo(() => {
    const qr = encode(url, { border: 4, ecc: 'M' })
    let path = ''
    qr.data.forEach((row, y) => row.forEach((dark, x) => dark && (path += `M${x} ${y}h1v1h-1z`)))
    return { d: path, size: qr.size }
  }, [url])
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      width={160}
      height={160}
      shapeRendering="crispEdges"
      className="shrink-0 rounded-lg border-2 border-edge bg-white"
    >
      <path d={d} fill="#000" />
    </svg>
  )
}
