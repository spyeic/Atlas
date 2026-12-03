import { t } from '../language'
import { useState, type CSSProperties } from 'react'
import type { Photo } from '../contract'
import { photoRatio } from './photo-layout'

type Props = {
  photo: Photo
  className?: string
  /** Above-the-fold hero image: load eagerly at high priority. */
  priority?: boolean
  /** When given, the image becomes a button that opens the lightbox. */
  onOpen?: () => void
  caption?: boolean
  /** Keep the photograph's own shape (between 3:4 and 2:1) instead of the frame's fixed crop. */
  natural?: boolean
  style?: CSSProperties
}

/** A photograph set like a plate: fixed aspect box (or its own shape), caption beneath, graceful when missing. */
export default function Figure({ photo, className, priority, onOpen, caption = true, natural = false, style }: Props) {
  const [broken, setBroken] = useState(false)
  const ratio = natural ? photoRatio(photo) : undefined
  const image = broken ? (
    <span className="figure__missing" role="img" aria-label={photo.alt}>
      <span aria-hidden="true">{t("Photograph unavailable", '照片暂时无法显示')}</span>
    </span>
  ) : (
    <img
      src={photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => setBroken(true)}
    />
  )
  return (
    <figure className={['figure', className].filter(Boolean).join(' ')} style={ratio ? { ...style, '--ratio': String(ratio) } as CSSProperties : style}>
      {onOpen && !broken ? (
        <button type="button" className="figure__frame figure__button" onClick={onOpen} aria-label={t(`Enlarge photograph: ${photo.alt}`, `放大照片：${photo.alt}`)}>
          {image}
        </button>
      ) : (
        <span className="figure__frame">{image}</span>
      )}
      {caption && photo.caption && <figcaption>{photo.caption}</figcaption>}
    </figure>
  )
}
