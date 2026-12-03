import { useLayoutEffect, useRef, useState } from 'react'
import type { Photo } from '../contract'
import Figure from './Figure'
import { placeInColumns } from './photo-layout'

type Props = {
  photos: Photo[]
  /** Opens the lightbox at this photograph's position in `photos`. */
  onOpen: (index: number) => void
}

type Layout = ReturnType<typeof placeInColumns>

/**
 * A two-column waterfall: each photograph keeps its own shape and, in authored order, drops into
 * the shorter column. The list stays in authored order for keyboards and screen readers; only the
 * positions move. Before it is measured, or without ResizeObserver, it is a top-aligned two-column grid.
 */
export default function PhotoWall({ photos, onOpen }: Props) {
  const list = useRef<HTMLUListElement>(null)
  const [layout, setLayout] = useState<Layout | null>(null)

  useLayoutEffect(() => {
    const node = list.current
    if (!node || photos.length < 2 || typeof ResizeObserver !== 'function') return
    const items = Array.from(node.children) as HTMLElement[]
    // Re-measures whenever a card changes height: the sheet resizes, a caption wraps, a fallback image loads.
    const measure = () => {
      const gap = parseFloat(getComputedStyle(node).rowGap) || 0
      const next = placeInColumns(items.map((item) => item.getBoundingClientRect().height), gap)
      setLayout((current) => (current && same(current, next) ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const item of items) observer.observe(item)
    return () => {
      observer.disconnect()
      setLayout(null)
    }
  }, [photos])

  return (
    <ul
      ref={list}
      className="photos__grid"
      data-masonry={layout ? '' : undefined}
      style={layout ? { blockSize: `${layout.height}px` } : undefined}
    >
      {photos.map((photo, i) => {
        const place = layout?.places[i]
        return (
          <li key={`${photo.src}-${i}`} data-column={place?.column} style={place ? { insetBlockStart: `${place.top}px` } : undefined}>
            <Figure photo={photo} caption={false} natural onOpen={() => onOpen(i)} />
          </li>
        )
      })}
    </ul>
  )
}

function same(a: Layout, b: Layout): boolean {
  return Math.abs(a.height - b.height) < 0.5 && a.places.length === b.places.length &&
    a.places.every((place, i) => place.column === b.places[i].column && Math.abs(place.top - b.places[i].top) < 0.5)
}
