import { useEffect, useRef, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import type { Map } from 'leaflet'
import 'leaflet/dist/leaflet.css'

export function ParcelMap({ geojson }: { geojson: FeatureCollection }) {
  const container = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const element = container.current
    if (!element) return
    let map: Map | undefined
    let cancelled = false

    void import('leaflet').then(({ map: createMap, tileLayer, geoJSON, circleMarker }) => {
      if (cancelled) return
      map = createMap(element).setView([33.8812, -5.5586], 17)
      tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map)
      const overlay = geoJSON(geojson, {
        style: { color: '#285940', weight: 3, fillOpacity: 0.18 },
        pointToLayer: (_, coordinates) =>
          circleMarker(coordinates, { radius: 7, color: '#fff', weight: 2, fillColor: '#285940', fillOpacity: 1 }),
        onEachFeature: (feature, layer) => {
          const title = document.createElement('span')
          title.textContent = feature.properties?.treeId ?? feature.properties?.name ?? 'Parcelle'
          layer.bindTooltip(title)
        },
      }).addTo(map)
      const bounds = overlay.getBounds()
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [25, 25], maxZoom: 18 })
    }).catch(() => {
      if (!cancelled) setUnavailable(true)
    })

    return () => {
      cancelled = true
      map?.remove()
    }
  }, [geojson])

  return <>
    <div className="parcel-map" ref={container} role="region" aria-label="Carte Leaflet de la parcelle de démonstration" />
    {unavailable && <p className="crowns-note" role="status">La carte est indisponible.</p>}
  </>
}
