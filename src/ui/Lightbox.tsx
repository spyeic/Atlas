import { t } from '../language'
import { useEffect, useRef } from 'react'
import type { Photo } from '../contract'

type Props = {
  photos: Photo[]
  index: number | null
  onIndex: (index: number | null) => void
  title: string
}

/** Native modal dialog: Esc / back gesture closes, focus returns to the opener. */
export default function Lightbox({ photos, index, onIndex, title }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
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

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      aria-label={t(`${title} photographs`, `${title}照片`)}
      onClose={() => onIndex(null)}
      onClick={(event) => {
        if (event.target === event.currentTarget) onIndex(null)
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') step(1)
        else if (event.key === 'ArrowLeft') step(-1)
      }}
    >
      {photo && (
        <div className="lightbox__inner">
          <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} />
          <div className="lightbox__bar">
            <p className="lightbox__caption">
              <span className="mono">{index! + 1} / {photos.length}</span>
              {photo.caption ?? photo.alt}
            </p>
            <div className="lightbox__controls">
              {photos.length > 1 && (
                <>
                  <button type="button" onClick={() => step(-1)} aria-label={t('Previous photograph', '上一张照片')}>←</button>
                  <button type="button" onClick={() => step(1)} aria-label={t('Next photograph', '下一张照片')}>→</button>
                </>
              )}
              <button type="button" onClick={() => onIndex(null)} data-autofocus>{t("Close", '关闭')}</button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
