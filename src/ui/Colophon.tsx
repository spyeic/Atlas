import { t } from '../language'
import { brand } from '../brand'

type Props = { issues: string[]; hasDemo: boolean }

export default function Colophon({ issues, hasDemo }: Props) {
  return (
    <footer className="colophon">
      {issues.length > 0 && (
        <details className="issues">
          <summary>
            <span className="mono">{t("Survey notes", '数据说明')}</span>
            {t(`${issues.length} route files could not be read`, `${issues.length} 个路线文件读取失败`)}
          </summary>
          <p>{t("These files were skipped. Everything else in the atlas is unaffected.", '已跳过这些文件，其余路线可以正常浏览。')}</p>
          <ul>
            {issues.map((issue, i) => (
              <li key={i} className="mono">{issue}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="colophon__mark">
        <span className="wordmark wordmark--small">{brand.name}</span>
        {brand.keeper && <span> · {t('kept by','记录人')} {brand.keeper}</span>}
      </p>
      {hasDemo && <p className="colophon__demo">{t(brand.demoNotice, '示例内容仅供浏览。')}</p>}
      <p className="colophon__note">{t(brand.colophon, '底图数据来源见地图署名。')}</p>
    </footer>
  )
}
