import assert from 'node:assert/strict'
import test from 'node:test'
import { countTrees } from '../src/features/counting/api.ts'

const photo = new File(['photo'], 'oliveraie.jpg', { type: 'image/jpeg' })
const result = {
  count: 1,
  imageWidth: 100,
  imageHeight: 90,
  tileCount: 9,
  detections: [{ xMin: 10, yMin: 15, xMax: 25, yMax: 30, confidence: 0.86 }],
}
const run = (onStatus = () => {}, token) => countTrees(photo, 'parcelle-demo', new AbortController().signal, onStatus, token)

test('envoie la photo et le jeton puis suit le job jusqu’aux rectangles', async t => {
  const responses = [
    { id: 'job-1' },
    { status: 'PENDING' },
    { status: 'RUNNING' },
    { status: 'COMPLETED', result },
  ]
  const requests = t.mock.method(globalThis, 'fetch', async () => Response.json(responses.shift()))
  const states = []

  assert.deepEqual(await run(state => states.push(state), () => 'jeton-test'), result)
  assert.deepEqual(states, ['PENDING', 'RUNNING'])
  assert.deepEqual(requests.mock.calls.map(call => call.arguments[0]), [
    '/api/detections/jobs',
    '/api/detections/jobs/job-1',
    '/api/detections/jobs/job-1',
    '/api/detections/jobs/job-1',
  ])
  for (const call of requests.mock.calls) {
    assert.equal(call.arguments[1].headers.get('Authorization'), 'Bearer jeton-test')
  }
  const upload = requests.mock.calls[0].arguments[1]
  assert.equal(upload.method, 'POST')
  assert.equal(upload.body.get('image').name, 'oliveraie.jpg')
  assert.equal(upload.body.get('parcelId'), 'parcelle-demo')
})

test('reprend le message d’erreur du job', async t => {
  const responses = [{ id: 'job-1' }, { status: 'FAILED', error: 'Image illisible.' }]
  t.mock.method(globalThis, 'fetch', async () => Response.json(responses.shift()))
  await assert.rejects(run(), /Image illisible/)
})

test('refuse un total qui ne correspond pas aux rectangles', async t => {
  const responses = [{ id: 'job-1' }, { status: 'COMPLETED', result: { ...result, count: 2 } }]
  t.mock.method(globalThis, 'fetch', async () => Response.json(responses.shift()))
  await assert.rejects(run(), /résultat de comptage est incomplet/)
})

test('explique le refus d’accès à la parcelle', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  await assert.rejects(run(), /compte autorisé/)
})

test('reprend le suivi après une coupure sans renvoyer la photo', async t => {
  const responses = [
    Response.json({ id: 'job-1' }),
    new TypeError('Connexion coupée'),
    new Response(null, { status: 503 }),
    Response.json({ status: 'COMPLETED', result }),
  ]
  const requests = t.mock.method(globalThis, 'fetch', async () => {
    const response = responses.shift()
    if (response instanceof Error) throw response
    return response
  })

  assert.deepEqual(await run(), result)
  assert.deepEqual(requests.mock.calls.map(call => call.arguments[1].method ?? 'GET'), ['POST', 'GET', 'GET', 'GET'])
})
