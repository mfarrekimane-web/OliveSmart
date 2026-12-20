import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const examplesUrl = new URL('../examples/', import.meta.url)
const openapiUrl = new URL('../openapi.yaml', import.meta.url)
const protoUrl = new URL('../variety.proto', import.meta.url)
const varieties = new Set(['Haouzia', 'Languedoc', 'Menara'])

async function readExample(name) {
  return JSON.parse(await readFile(new URL(name, examplesUrl), 'utf8'))
}

test('la requête de prédiction fournit parcelId, treeId et des photos rapprochées', async () => {
  const request = await readExample('predict-request.json')
  assert.ok(request.parcelId)
  assert.ok(request.treeId)
  assert.ok(Array.isArray(request.photos) && request.photos.length >= 2 && request.photos.length <= 8)
  assert.ok(request.photos.every(photo => /\.(jpe?g|png) \(image\/(jpeg|png)\)$/i.test(photo)))
})

test('l’exemple multipart OpenAPI correspond au schéma et décrit des fichiers binaires', async () => {
  const contract = await readFile(openapiUrl, 'utf8')
  const requestPath = contract.slice(contract.indexOf('/api/varieties/predict:'), contract.indexOf('/api/orchards/'))
  assert.match(requestPath, /multipart\/form-data:/)
  assert.match(requestPath, /arbreDemo01:\s+summary:[^\n]*\n\s+value:\s*parcelId:\s+parcelle-demo\s+treeId:\s+arbre-demo-01\s+photos:\s*- <binaire JPEG[^\n]*\n\s+- <binaire PNG/i)
  assert.match(contract, /photos:\s*type: array\s+minItems: 2\s+maxItems: 8[\s\S]*?items:\s+type: string\s+format: binary/)
})

for (const [name, uncertain] of [
  ['predict-response-certain.json', false],
  ['predict-response-incertain.json', true],
]) {
  test(`${name} respecte le contrat de prédiction`, async () => {
    const request = await readExample('predict-request.json')
    const response = await readExample(name)
    assert.ok(response.parcelId)
    assert.ok(response.treeId)
    assert.ok(varieties.has(response.variety))
    assert.ok(Number.isFinite(response.confidence) && response.confidence >= 0 && response.confidence <= 1)
    assert.ok(Number.isFinite(response.confidenceThreshold) && response.confidenceThreshold >= 0 && response.confidenceThreshold <= 1)
    assert.equal(response.status, response.confidence < response.confidenceThreshold ? 'variété incertaine' : 'certain')
    if (uncertain) assert.ok(response.confidence < response.confidenceThreshold)
    else assert.ok(response.confidence >= response.confidenceThreshold)
    if (response.treeId === request.treeId) assert.equal(response.parcelId, request.parcelId)
  })
}

test('la distribution contient uniquement les variétés prévues', async () => {
  const distribution = await readExample('variety-distribution-response.json')
  assert.ok(distribution.parcelId)
  for (const item of distribution.varieties) {
    assert.ok(varieties.has(item.variety))
    assert.ok(Number.isInteger(item.count) && item.count >= 0)
  }
})

test('le contrat gRPC reprend variétés, confiance et statut de l’OpenAPI', async () => {
  const contract = await readFile(openapiUrl, 'utf8')
  const proto = await readFile(protoUrl, 'utf8')

  for (const variety of ['Haouzia', 'Languedoc', 'Menara']) {
    assert.match(contract, new RegExp(variety))
    assert.match(proto, new RegExp(`\\b${variety.toUpperCase()}\\b`))
  }
  assert.match(contract, /confidence:/)
  assert.match(proto, /float confidence\s*=/)
  assert.match(contract, /enum:\s*\[certain, variété incertaine\]/)
  assert.match(proto, /CERTAIN\s*=/)
  assert.match(proto, /VARIETY_UNCERTAIN\s*=/)
  assert.match(proto, /string tree_id\s*=/)
  assert.match(proto, /string parcel_id\s*=/)
  assert.match(proto, /repeated bytes photos\s*=/)
})
