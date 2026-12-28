import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { loadParcelInventory } from '../src/features/crowns/inventory.ts'

const exampleUrl = new URL('../src/features/crowns/example.geojson.json', import.meta.url)

test('le GeoJSON décrit une parcelle et ses arbres en longitude/latitude', async () => {
  const collection = JSON.parse(await readFile(exampleUrl, 'utf8'))
  assert.equal(collection.type, 'FeatureCollection')
  const parcels = new Set()
  const trees = new Set()
  for (const f of collection.features) {
    assert.equal(f.type, 'Feature')
    const { properties, geometry } = f
    if (properties.kind === 'parcel') {
      assert.equal(f.id, properties.parcelId)
      assert.equal(geometry.type, 'Polygon')
      for (const ring of geometry.coordinates) {
        assert.ok(ring.length >= 4)
        assert.deepEqual(ring[0], ring.at(-1))
        ring.forEach(checkPosition)
      }
      parcels.add(properties.parcelId)
    } else {
      assert.equal(properties.kind, 'tree')
      assert.equal(f.id, properties.treeId)
      assert.equal(geometry.type, 'Point')
      checkPosition(geometry.coordinates)
      trees.add(properties.treeId)
    }
  }
  assert.equal(parcels.size, 1)
  assert.equal(trees.size, 2)
  assert.equal(collection.features.length, parcels.size + trees.size)
  for (const { properties } of collection.features) assert.ok(parcels.has(properties.parcelId))

  function checkPosition(position) {
    assert.equal(position.length, 2)
    const [longitude, latitude] = position
    assert.ok(Number.isFinite(longitude) && longitude >= -180 && longitude <= 180)
    assert.ok(Number.isFinite(latitude) && latitude >= -90 && latitude <= 90)
    assert.ok(longitude < 0 && latitude > 0, 'exemple WGS84 autour de Meknès')
  }
})

test('React affiche le masque et la carte de démonstration', async () => {
  const vite = await createServer({
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  })
  try {
    const { CrownsPage } = await vite.ssrLoadModule('/src/features/crowns/CrownsPage.tsx')
    const html = renderToStaticMarkup(createElement(CrownsPage))
    assert.match(html, /<h1>Couronnes et carte<\/h1>/)
    assert.match(html, /type="checkbox" checked=""/)
    assert.match(html, /class="crown-mask"/)
    assert.match(html, /aria-label="Carte Leaflet de la parcelle"/)
    assert.match(html, /label for="inventory-parcel"/)
    assert.match(html, /Sans coordonnées/)
    assert.match(html, /3 au total · 2 sur la carte · 1 sans coordonnées/)
    assert.match(html, /Indicateurs de la parcelle/)
    assert.doesNotMatch(html, /analytics-service absent/)
    assert.doesNotMatch(html, /Source non raccordée/)
  } finally {
    await vite.close()
  }
})

test('le formulaire lit la liste et le GeoJSON de la parcelle saisie', async () => {
  const urls = []
  const trees = [{ treeId: 'sans-gps', longitude: null, latitude: null }]
  const geojson = { type: 'FeatureCollection', features: [] }
  const request = async url => {
    urls.push(url)
    return Response.json(url.endsWith('/trees') ? trees : geojson)
  }
  const signal = new AbortController().signal
  assert.deepEqual(await loadParcelInventory(' parcelle 1 ', signal, request), { trees, geojson })
  assert.deepEqual(urls, ['/api/inventory/parcels/parcelle%201/trees', '/api/inventory/parcels/parcelle%201/geojson'])
  await assert.rejects(() => loadParcelInventory(' ', signal, request), /identifiant/)
  await assert.rejects(() => loadParcelInventory('abc', signal,
    async () => Response.json({}, { status: 404 })), /introuvable/)
})
