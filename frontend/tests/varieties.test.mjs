import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
const photo = (name, type = 'image/jpeg') => new File(['photo'], name, { type })

test('valide les identifiants requis, le nombre et le format des photos', async () => {
  try {
    const { validatePredictionInput } = await vite.ssrLoadModule('/src/features/varieties/prediction.ts')
    assert.equal(validatePredictionInput({ parcelId: '', treeId: '', photos: [] }).length, 3)
    assert.deepEqual(validatePredictionInput({ parcelId: 'p', treeId: 't', photos: [photo('one.jpg')] }), ['Choisis 2 à 8 photos.'])
    assert.ok(validatePredictionInput({ parcelId: 'p', treeId: 't', photos: [photo('1.jpg'), photo('2.gif', 'image/gif')] }).some(error => error.includes('JPEG ou PNG')))
    assert.deepEqual(validatePredictionInput({ parcelId: ' p ', treeId: ' t ', photos: [photo('1.jpg'), photo('2.png', 'image/png')] }), [])
    assert.ok(validatePredictionInput({ parcelId: 'p', treeId: 't', photos: Array.from({ length: 9 }, (_, i) => photo(`${i}.jpg`)) }).some(error => error.includes('2 à 8')))
  } finally { await vite.close() }
})

test('construit le FormData multipart demandé par OpenAPI', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const { buildPredictionFormData } = await server.ssrLoadModule('/src/features/varieties/prediction.ts')
    const form = buildPredictionFormData({ parcelId: ' parcelle-demo ', treeId: ' arbre-demo-01 ', photos: [photo('cote.jpg'), photo('dessus.png', 'image/png')] })
    assert.equal(form.get('parcelId'), 'parcelle-demo')
    assert.equal(form.get('treeId'), 'arbre-demo-01')
    assert.equal(form.getAll('photos').length, 2)
    assert.equal(form.getAll('photos')[0].name, 'cote.jpg')
    assert.throws(() => buildPredictionFormData({ parcelId: '', treeId: '', photos: [] }), /obligatoire/)
  } finally { await server.close() }
})

test('affiche les résultats selon le statut du contrat', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const { VarietyResult } = await server.ssrLoadModule('/src/features/varieties/VarietiesPage.tsx')
    const certainHtml = renderToStaticMarkup(createElement(VarietyResult, { result: { variety: 'Haouzia', confidence: .91, confidenceThreshold: .72, status: 'sur', parcelId: 'p', treeId: 't' } }))
    const uncertainHtml = renderToStaticMarkup(createElement(VarietyResult, { result: { variety: 'Menara', confidence: .61, confidenceThreshold: .72, status: 'incertain', parcelId: 'p', treeId: 't' }, canReview: true }))
    assert.match(certainHtml, /Sur/)
    assert.match(certainHtml, /Haouzia/)
    assert.match(certainHtml, /91 %/)
    assert.match(uncertainHtml, /Incertain – vérification humaine/)
    assert.match(uncertainHtml, /signalée pour vérification humaine/)
    assert.match(uncertainHtml, /Correction de la variété/)
    assert.match(uncertainHtml, /Valider/)
    assert.match(uncertainHtml, /Menara/)
    assert.match(uncertainHtml, /61 %/)
  } finally { await server.close() }
})

test('rend le champ photos sans interface de démonstration', async () => {
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const { VarietiesPage } = await server.ssrLoadModule('/src/features/varieties/VarietiesPage.tsx')
    const html = renderToStaticMarkup(createElement(VarietiesPage))
    assert.match(html, /<input[^>]*id="variety-photos"[^>]*type="file"[^>]*accept="image\/jpeg,image\/png"[^>]*multiple(?:=""|\s|>)/)
    assert.doesNotMatch(html, /Exemple affiché/)
    assert.match(html, /Prédire la variété/)
    assert.doesNotMatch(html, /Les prédictions incertaines sont ajoutées à la file de vérification/)
    assert.doesNotMatch(html, /Le premier calcul peut prendre quelques minutes sur CPU/)
  } finally { await server.close() }
})

