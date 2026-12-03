import { t } from '../language'
import { useEffect, useRef, type CSSProperties } from 'react'
import type { Photo } from '../contract'

type Props = {
  photos: Photo[]
  index: number | null
  onIndex: (index: number | null) => void
  title: string
  /** Photographs from this position on are private ones, unlocked with the trip's password. */
  privateFrom?: number
}

/**
 * Native modal dialog: Esc / back gesture closes, focus returns to the opener.
 *
 * The dialog is a fixed frame the size of the viewport, so nothing inside it can resize it. Close sits in the
 * top-right corner; previous and next sit at the middle of the side rails, or in the bottom corners on a
 * portrait phone. The photograph is fitted into a size-contained stage between them, and the caption line
 * has its own row, so a portrait, a panorama or a long caption never moves a control.
 */
export default function Lightbox({ photos, index, onIndex, title, privateFrom = photos.length }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  // A press that starts on the dark ground, not one that ends there after selecting the caption, closes the dialog.
  const pressedOnGround = useRef(false)
  const open = index !== null && index >= 0 && index < photos.length

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    if (open && !node.open) {
      node.showModal()
      node.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    if (!open && node.open) node.close()
  }, [open])

  const photo = open ? photos[index] : null
  const step = (delta: number) => {
    if (index === null) return
    onIndex((index + delta + photos.length) % photos.length)
  }
  const ground = (target: EventTarget) => target instanceof Element && target.hasAttribute('data-ground')
  // With its measured size the photograph is fitted by the stylesheet before it loads; without one it is simply
  // held inside the stage.
  const fit = photo?.width && photo.height
    ? { '--photo-w': photo.width, '--photo-ratio': photo.width / photo.height } as CSSProperties
    : undefined

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      data-ground
      aria-label={t(`${title} photographs`, `${title}照片`)}
      onClose={() => onIndex(null)}
      onPointerDown={(event) => { pressedOnGround.current = ground(event.target) }}
      onClick={(event) => {
        if (pressedOnGround.current && ground(event.target)) onIndex(null)
        pressedOnGround.current = false
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') step(1)
        else if (event.key === 'ArrowLeft') step(-1)
      }}
    >
      {photo && (
        <div className="lightbox__frame" data-ground data-single={photos.length > 1 ? undefined : ''}>
          <figure className="lightbox__figure" data-ground>
            <div className="lightbox__stage" data-ground>
              {/* Keyed so a new photograph never shows the last one's pixels in its own box while it decodes. */}
              <img
                key={photo.src}
                className="lightbox__photo"
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                data-fit={fit ? '' : undefined}
                style={fit}
              />
            </div>
            <figcaption className="lightbox__caption" aria-live="polite" aria-atomic="true">
              <span className="lightbox__count">{index! + 1} / {photos.length}</span>
              {index! >= privateFrom && <span className="stamp">{t('Private', '私密')}</span>}
              <span className="lightbox__text">{photo.caption ?? photo.alt}</span>
            </figcaption>
          </figure>
          {photos.length > 1 && (
            <>
              <button type="button" className="lightbox__control lightbox__control--previous" onClick={() => step(-1)} aria-label={t('Previous photograph', '上一张照片')}>
                <Glyph d="M10 3.5 5.5 8l4.5 4.5" />
              </button>
              <button type="button" className="lightbox__control lightbox__control--next" onClick={() => step(1)} aria-label={t('Next photograph', '下一张照片')}>
                <Glyph d="m6 3.5 4.5 4.5L6 12.5" />
              </button>
            </>
          )}
          <button type="button" className="lightbox__control lightbox__control--close" onClick={() => onIndex(null)} aria-label={t('Close', '关闭')} data-autofocus>
            <Glyph d="m4 4 8 8m0-8-8 8" />
          </button>
        </div>
      )}
    </dialog>
  )
}

/** Drawn with the same pen as the day switch's steps. */
function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  )
}
