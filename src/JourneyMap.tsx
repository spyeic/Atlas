import { lazy, Suspense, useCallback, useState } from 'react'
import type { MapProps } from './contract'
import { t } from './language'
import { supportsWebGL } from './map/vector-kit'
import type { FailReason } from './map/VectorMap'

// Both map engines load on demand so the journal renders first.
const VectorMap = lazy(() => import('./map/VectorMap'))
const OverviewMap = lazy(() => import('./AtlasMap'))

type Mode = { kind: 'vector' } | { kind: 'overview'; reason: FailReason }

/**
 * The atlas map. The detailed vector map (Clarity cartography with place pills) needs WebGL and the
 * OpenFreeMap tile service; without either, the bundled overview map takes over and the journal
 * keeps working.
 */
export default function JourneyMap(props: MapProps) {
  const [mode, setMode] = useState<Mode>(() => (supportsWebGL() ? { kind: 'vector' } : { kind: 'overview', reason: 'webgl' }))
  const [loading, setLoading] = useState(true)
  const ready = useCallback(() => setLoading(false), [])
  const fallback = (reason: FailReason) => {
    setLoading(true)
    setMode({ kind: 'overview', reason })
  }

  return <div className="journey-map" data-engine={mode.kind} data-ready={!loading || undefined}>
    <Suspense fallback={null}>
      {mode.kind === 'vector'
        ? <VectorMap {...props} onReady={ready} onFail={fallback} />
        : <OverviewMap {...props} onReady={ready} />}
    </Suspense>
    {loading && <div className="atlas-loader" role="status">
      <span className="atlas-compass" aria-hidden="true" />
      <span>{t('Opening the atlas…', '正在展开地图…')}</span>
    </div>}
    {!loading && mode.kind === 'overview' && <p className="journey-map__fallback" role="status">
      {mode.reason === 'webgl'
        ? t('This browser cannot draw the detailed map, so the overview map is shown.', '此浏览器无法显示详细地图，已切换为概览地图。')
        : t('The detailed map could not load, so the offline overview map is shown.', '详细地图暂时无法加载，已切换为离线概览地图。')}
    </p>}
  </div>
}
