import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const [pipeline, properties] = await Promise.all([
  readFile(new URL('Jenkinsfile', root), 'utf8'),
  readFile(new URL('sonar-project.properties', root), 'utf8'),
])

test('la pipeline lance le scanner et attend le Quality Gate', () => {
  assert.match(pipeline, /tool 'SonarScanner'/)
  assert.match(pipeline, /withSonarQubeEnv\('OliveSmart SonarQube'\)/)
  assert.match(pipeline, /waitForQualityGate abortPipeline: true/)
  assert.match(pipeline, /ci\/test-jenkins-sonar\.test\.mjs/)
})

test('JaCoCo produit les rapports des trois services Java importés par SonarQube', () => {
  for (const module of ['api-gateway', 'detection', 'inventaire']) {
    assert.match(pipeline, new RegExp(`'${module}'`))
  }
  assert.match(pipeline, /"\$\{it\}\/target\/site\/jacoco\/jacoco\.xml"/)
  assert.match(pipeline, /sonar\.coverage\.jacoco\.xmlReportPaths=/)
})

test('la configuration Sonar analyse les sources et exclut les sorties générées', () => {
  assert.match(properties, /^sonar\.projectKey=olivesmart$/m)
  assert.match(properties, /frontend\/src/)
  assert.match(properties, /api-gateway\/src\/main\/java/)
  assert.match(properties, /comptage\/worker\.py/)
  assert.match(properties, /varietes\/worker\.py/)
  assert.match(properties, /\*\*\/node_modules\/\*\*/)
  assert.match(properties, /\*\*\/target\/\*\*/)
})
