import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { language, setLanguage, t } from '../../src/language'
import { comparisonTrip } from './comparison-trip'
import ClarityOption from './ClarityOption'
import RoadOption from './RoadOption'
import StayOption from './StayOption'
import { buildPreview } from './preview'
import type { OptionProps } from './shared'
import { CameraBus } from './useMapLibre'

type OptionId = 'a' | 'b' | 'c'
type View = 'compare' | OptionId
const IDS: OptionId[] = ['a', 'b', 'c']

type Meta = { letter: string; name: () => string; ref: () => string; pitch: () => string; good: () => string[]; cost: () => string[]; Map: (props: OptionProps) => ReactNode }
const OPTIONS: Record<OptionId, Meta> = {
  a: {
    letter: 'A', name: () => t('Clarity', '晴空'), ref: () => t('After Apple Maps', '参照 Apple 地图'),
    pitch: () => t('Bright modern map: soft relief, vivid water, gold highways, a blue directions line and labels that make room for waypoints.', '明亮的现代地图：柔和地形、清透水色、金色高速，蓝色导航线，路点标签由引擎自动避让。'),
    good: () => [t('Most legible and familiar at every zoom', '各级缩放都最清楚、最熟悉'), t('Optional 3D terrain makes Big Sur’s cliffs read', '可开 3D 地形，大苏尔海崖立体可读'), t('Day filter and place callout stay light', '按天筛选与地点气泡轻巧不打扰')],
    cost: () => [t('Least distinctive; close to a navigation app', '个性最弱，接近导航应用'), t('3D costs more tiles and GPU', '3D 需要更多瓦片和 GPU')],
    Map: ClarityOption,
  },
  b: {
    letter: 'B', name: () => t('Road trip', '公路'), ref: () => t('After Roadtrippers', '参照 Roadtrippers'),
    pitch: () => t('Outdoors road atlas: strong terrain, hatched public lands, real highway shields, peak heights, a heavy orange drive line and a playable timeline.', '户外公路地图：明显地形、斜线公共土地、真实公路盾牌与山峰海拔，粗橙色行车线和可播放的行程时间轴。'),
    good: () => [t('Strongest sense of the drive: miles, hours, road numbers', '驾驶叙事最强：里程、时长、公路编号一目了然'), t('Playback retells the trip leg by leg', '播放可按段重温整趟行程'), t('Terrain and public land explain the scenery', '地形与公共土地解释了沿途风景')],
    cost: () => [t('Densest; crowded on small screens', '信息最密，小屏偏拥挤'), t('Orange route competes with road colours if overused', '橙色路线与公路配色需克制')],
    Map: RoadOption,
  },
  c: {
    letter: 'C', name: () => t('Stay', '旅居'), ref: () => t('After Airbnb', '参照 Airbnb'),
    pitch: () => t('A calm, near-monochrome base that steps back: place pills, photo and locator cards, a fine charcoal route and day filters.', '安静的近单色底图，把舞台让给地点：胶囊地点标签、照片与定位卡片、细炭灰路线和按天筛选。'),
    good: () => [t('Cleanest; puts places and stories first', '最干净，突出地点和故事'), t('Cards and pills stay in sync, easy on touch', '卡片与地图标签联动，触屏顺手'), t('Lightest to load: no terrain tiles', '加载最轻：不需要地形瓦片')],
    cost: () => [t('Least geography: no relief or road numbers', '地理信息最少：无地形、无公路编号'), t('Relies on good photos and writing', '依赖照片和文字质量')],
    Map: StayOption,
  },
}

function readView(): View {
  const hash = location.hash.replace('#', '')
  return hash === 'a' || hash === 'b' || hash === 'c' ? hash : 'compare'
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (notify) => { const m = matchMedia(query); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify) },
    () => matchMedia(query).matches,
  )
}

function useLanguage() {
  return useSyncExternalStore(
    (notify) => { window.addEventListener('atlas-language', notify); return () => window.removeEventListener('atlas-language', notify) },
    () => language,
  )
}

export default function App() {
  const lang = useLanguage()
  const wide = useMedia('(min-width: 1100px)')
  const [view, setView] = useState<View>(readView)
  const [sync, setSync] = useState(true)
  const [epoch, setEpoch] = useState(0)
  const bus = useMemo(() => new CameraBus(), [])
  bus.enabled = sync
  const preview = useMemo(() => buildPreview(comparisonTrip, lang === 'zh-CN'), [lang])

  useEffect(() => {
    const onHash = () => setView(readView())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.title = t('Road Atlas · Map style options', 'Road Atlas · 地图风格方案')
  }, [lang])

  const shown: View = !wide && view === 'compare' ? 'a' : view
  function choose(next: View) {
    setView(next)
    history.replaceState(null, '', next === 'compare' ? location.pathname + location.search : '#' + next)
  }
  const visible = shown === 'compare' ? IDS : [shown]

  return <div className="mo-page" data-view={shown === 'compare' ? 'compare' : 'single'}>
    <header className="mo-top">
      <div className="mo-title">
        <a className="mo-mark" href="../">Road Atlas</a>
        <h1>{t('Map style options', '地图风格方案')}</h1>
        <p>{t('Same California Coast route, same starting camera. Pan, zoom and try each one; the final style is your choice.', '同一条加州海岸路线、同一初始视角。拖动、缩放、逐一试用，最终风格由你决定。')}</p>
      </div>
      <div className="mo-controls">
        <fieldset className="mo-switch">
          <legend className="sr-only">{t('View', '视图')}</legend>
          {(wide ? (['compare', ...IDS] as View[]) : IDS).map((value) => <label key={value}>
            <input type="radio" name="mo-view" checked={shown === value} onChange={() => choose(value)} />
            <span>{value === 'compare' ? t('Side by side', '并排对比') : `${OPTIONS[value].letter} · ${OPTIONS[value].name()}`}</span>
          </label>)}
        </fieldset>
        {shown === 'compare' && <label className="mo-check"><input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />{t('Link cameras', '同步视角')}</label>}
        {shown === 'compare' && <button type="button" className="mo-button" onClick={() => setEpoch((n) => n + 1)}>{t('Reset all', '全部复位')}</button>}
        <button type="button" className="mo-lang" lang={lang === 'en' ? 'zh-CN' : 'en'} onClick={() => setLanguage(lang === 'en' ? 'zh-CN' : 'en')}
        >{lang === 'en' ? '中文' : 'EN'}<span className="sr-only">{lang === 'en' ? '：切换为中文' : ': switch to English'}</span></button>
      </div>
    </header>
    {!preview ? <p className="mo-empty">{t('The California Coast trip is missing from content/trips.', 'content/trips 中缺少加州海岸路线。')}</p> : <>
      <main className="mo-stage">
        {visible.map((id) => {
          const meta = OPTIONS[id]
          return <section key={id} className="mo-panel" data-option={id} aria-labelledby={'mo-' + id}>
            <header className="mo-panel-head">
              <h2 id={'mo-' + id}><span className="mo-letter" aria-hidden="true">{meta.letter}</span>{meta.name()}<small>{meta.ref()}</small></h2>
              {shown === 'compare' && <button type="button" className="mo-button" onClick={() => choose(id)}>{t('Open full size', '单独查看')}</button>}
            </header>
            <div className="mo-frame">
              <meta.Map key={`${id}-${epoch}`} preview={preview} lang={lang} bus={shown === 'compare' ? bus : undefined} />
            </div>
          </section>
        })}
      </main>
      <section className="mo-notes" aria-labelledby="mo-notes">
        <h2 id="mo-notes">{t('Trade-offs', '取舍')}</h2>
        <div className="mo-note-grid">
          {IDS.map((id) => {
            const meta = OPTIONS[id]
            return <article key={id} className="mo-note" data-option-note={id}>
              <h3><span className="mo-letter" aria-hidden="true">{meta.letter}</span>{meta.name()} <small>{meta.ref()}</small></h3>
              <p>{meta.pitch()}</p>
              <h4>{t('Strengths', '优点')}</h4>
              <ul>{meta.good().map((x) => <li key={x}>{x}</li>)}</ul>
              <h4>{t('Costs', '代价')}</h4>
              <ul>{meta.cost().map((x) => <li key={x}>{x}</li>)}</ul>
            </article>
          })}
        </div>
        <p className="mo-credits">
          {t('All three use real geography from ', '三个方案都使用真实地理数据：')}
          <a href="https://openfreemap.org">OpenFreeMap</a> · <a href="https://openmaptiles.org">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>{t('; A and B add ', '；A、B 另用 ')}
          <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a>{t('. The route is snapped to roads with ', '。路线经 ')}<a href="https://project-osrm.org/">OSRM</a>{t(' from the demo itinerary. No account or key is needed. Bixby Bridge photo: Andrew A / Unsplash. The main atlas is unchanged.', ' 按示例行程贴合真实道路。无需账号或密钥。比克斯比溪大桥照片：Andrew A / Unsplash。主地图集保持不变。')}
        </p>
      </section>
    </>}
  </div>
}
