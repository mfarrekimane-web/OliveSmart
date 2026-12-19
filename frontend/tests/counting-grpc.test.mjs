import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import grpc from '@grpc/grpc-js'
import protoLoader from '@grpc/proto-loader'

const address = process.env.OLIVESMART_COUNTING_GRPC_ADDRESS
const photo = process.env.OLIVESMART_COUNTING_GRPC_IMAGE || new URL('../public/exemple-oliveraie.jpg', import.meta.url)

test('CountTrees renvoie des rectangles valides pour une photo aérienne', async t => {
  assert.ok(address, 'Renseigne OLIVESMART_COUNTING_GRPC_ADDRESS pour lancer ce test.')
  const proto = fileURLToPath(new URL('../../comptage/counting.proto', import.meta.url))
  const definitions = protoLoader.loadSync(proto, { defaults: true })
  const { CountingService } = grpc.loadPackageDefinition(definitions).olivesmart.counting.v1
  const client = new CountingService(address, grpc.credentials.createInsecure())
  t.after(() => client.close())

  const image = await readFile(photo)
  const response = await new Promise((resolve, reject) => {
    client.countTrees({ image, grid: 3 }, { deadline: Date.now() + 90_000 }, (error, value) => {
      if (error) reject(error)
      else resolve(value)
    })
  })

  const { count, detections, imageWidth, imageHeight, tileCount } = response
  assert.equal(tileCount, 9)
  assert.ok(imageWidth > 0 && imageHeight > 0, 'Les dimensions doivent être positives.')
  assert.ok(count > 0, 'La photo de référence doit contenir des arbres détectés.')
  assert.equal(count, detections.length)
  for (const { xMin, yMin, xMax, yMax, confidence } of detections) {
    assert.ok(xMin >= 0 && xMin < xMax && xMax <= imageWidth)
    assert.ok(yMin >= 0 && yMin < yMax && yMax <= imageHeight)
    assert.ok(confidence >= Math.fround(0.4) && confidence <= 1)
  }

  const expected = process.env.OLIVESMART_COUNTING_EXPECTED
  if (expected) assert.equal(count, Number(expected))
  t.diagnostic(`${count} oliviers détectés et ${detections.length} rectangles dans ${tileCount} tuiles.`)
})
