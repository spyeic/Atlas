import React from 'react'
import {createRoot} from 'react-dom/client'
import AtlasMap from '../src/AtlasMap'
import {trips} from '../src/data'
function Page() {
  const [tripId,onTrip] = React.useState<string|null>(null)
  const [hoverId,onHover] = React.useState<string|null>(null)
  const [stopId,onStop] = React.useState<string|null>(null)
  return <AtlasMap {...{trips,tripId,onTrip,hoverId,onHover,stopId,onStop,dayIndex:null}} />
}
createRoot(document.querySelector('#root')!).render(<React.StrictMode><Page/></React.StrictMode>)
