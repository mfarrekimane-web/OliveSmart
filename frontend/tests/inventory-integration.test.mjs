import assert from 'node:assert/strict'
import test from 'node:test'

const host = process.env.OLIVESMART_INVENTORY_TEST_URL
const parcel = process.env.OLIVESMART_INVENTORY_TEST_PARCEL
const job = process.env.OLIVESMART_INVENTORY_TEST_JOB
const configured = Boolean(host && parcel && job)
const base = host && new URL('/api/inventory/parcels/' + encodeURIComponent(parcel ?? ''), host)

async function response(path, method = 'GET') {
  const result = await fetch(base.href + path, { method, signal: AbortSignal.timeout(135_000) })
  assert.ok(result.ok, `${method} ${path} a renvoyé ${result.status}: ${result.ok ? '' : await result.text()}`)
  return result
}

test('PostGIS importe un comptage deux fois sans créer de doublon', { skip: !configured }, async () => {
  const endpoint = '/counting-jobs/' + encodeURIComponent(job)
  const first = await (await response(endpoint, 'POST')).json()
  const second = await (await response(endpoint, 'POST')).json()
  assert.ok(first.total > 0, 'Le résultat de test doit contenir des arbres')
  assert.equal(second.total, first.total)
  assert.equal(second.inserted, 0)

  const trees = await (await response('/trees')).json()
  const imported = trees.filter(tree => tree.treeId.startsWith(job + ':'))
  assert.equal(imported.length, first.total)
  assert.equal(new Set(imported.map(tree => tree.treeId)).size, first.total)
  assert.ok(imported.every(tree => tree.parcelId === parcel && tree.longitude === null && tree.latitude === null))
  const geojson = await (await response('/geojson')).json()
  assert.ok(geojson.features.every(feature => !String(feature.id).startsWith(job + ':')))
})

test('U-Net produit un PNG aux dimensions de la photo et le rattache au comptage',
  { skip: !(configured && process.env.OLIVESMART_TEST_SEGMENTATION === '1') }, async () => {
    const endpoint = '/counting-jobs/' + encodeURIComponent(job) + '/segmentation'
    const metadata = await (await response(endpoint, 'POST')).json()
    assert.equal(metadata.jobId, job)
    assert.ok(metadata.imageWidth > 0 && metadata.imageHeight > 0)
    assert.deepEqual(await (await response(endpoint, 'POST')).json(), metadata)
    assert.equal((await (await response('/segmentation')).json()).jobId, job)
    const trees = await (await response('/trees')).json()
    assert.ok(trees.some(tree => tree.parcelId === parcel && tree.treeId.startsWith(job + ':')))

    const png = await response(endpoint + '/mask')
    assert.equal(png.headers.get('content-type'), 'image/png')
    const content = Buffer.from(await png.arrayBuffer())
    assert.deepEqual([...content.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(content.readUInt32BE(16), metadata.imageWidth)
    assert.equal(content.readUInt32BE(20), metadata.imageHeight)
    const photo = await response(endpoint + '/photo')
    assert.match(photo.headers.get('content-type'), /^image\/(jpeg|png)$/)
  })
