import { t } from '../language'
import { useState, type CSSProperties } from 'react'
import type { Photo } from '../contract'

type Props = {
  photo: Photo
  className?: string
  /** Above-the-fold hero image: load eagerly at high priority. */
  priority?: boolean
  /** When given, the image becomes a button that opens the lightbox. */
  onOpen?: () => void
  caption?: boolean
  style?: CSSProperties
}

/** A photograph set like a plate: fixed aspect box, caption beneath, graceful when missing. */
export default function Figure({ photo, className, priority, onOpen, caption = true, style }: Props) {
  const [broken, setBroken] = useState(false)
  const image = broken ? (
    <span className="figure__missing" role="img" aria-label={photo.alt}>
      <span aria-hidden="true">{t("Photograph unavailable", '照片暂时无法显示')}</span>
    </span>
  ) : (
    <img
      src={photo.src}
      alt={photo.alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => setBroken(true)}
    />
  )
  return (
    <figure className={['figure', className].filter(Boolean).join(' ')} style={style}>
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
