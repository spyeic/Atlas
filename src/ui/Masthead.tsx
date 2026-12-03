import { href } from './route'
import { language, type Language, t } from '../language'
import { brand } from '../brand'
import type { Trip } from '../contract'

type Props = { trips: Trip[]; compact: boolean; changeLanguage: (value: Language) => void }

export default function Masthead({ trips, compact, changeLanguage }: Props) {
  const years = trips.flatMap((t) => [t.startDate, t.endDate]).filter(Boolean).map((d) => d!.slice(0, 4)).sort()
  const span = years.length ? (years[0] === years.at(-1) ? years[0] : `${years[0]}–${years.at(-1)}`) : null
  const hasDemo = trips.some((t) => t.demo)
  const mark = <a href={href(null)} className="wordmark" aria-label={`${brand.name} · ${t('back to the index', '返回目录')}`}>{brand.name}</a>

  return (
    <header className="masthead" data-compact={compact || undefined}>
      <div className="masthead__bar">
        <p className="masthead__mark">{mark}</p>
        <p className="masthead__edition">
          <span>{t(brand.edition, '美国自驾旅行')}</span>
          {span && <span>{span}</span>}
        </p>
        <button className="language-switch" type="button" lang={language === 'en' ? 'zh-CN' : 'en'} onClick={() => changeLanguage(language === 'en' ? 'zh-CN' : 'en')}>
          {t('简体中文', 'English')}
        </button>
      </div>
      {/* On the index the tagline is the page's heading; the wordmark stays the way home. */}
      {!compact && <h1 className="masthead__tagline" id="index-heading" tabIndex={-1}>{t(brand.tagline, '我的公路旅行地图')}</h1>}
      {hasDemo && !compact && (
        <p className="demo-banner" role="note">
          <span className="stamp">{t('Demo', '示例')}</span>
          <span>{t(brand.demoNotice, '示例旅行展示路线、照片与沿途故事。')}</span>
        </p>
      )}
    </header>
  )
}
