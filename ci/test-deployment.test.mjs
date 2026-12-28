import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const pipeline = readFileSync(new URL('../Jenkinsfile', import.meta.url), 'utf8')
const compose = readFileSync(new URL('../compose.deploy.yaml', import.meta.url), 'utf8')
const deploy = readFileSync(new URL('./deploy.ps1', import.meta.url), 'utf8')
const nginx = readFileSync(new URL('../frontend/nginx.conf', import.meta.url), 'utf8')

test('le déploiement après validation est réservé à main sur Windows', () => {
  assert.match(pipeline, /Quality Gate SonarQube[\s\S]*Construire les images Docker[\s\S]*Deployer en local[\s\S]*Verifier le deploiement/)
  assert.match(pipeline, /env\.LOCAL_CD[\s\S]*main[\s\S]*!isUnix\(\)/)
  assert.equal((pipeline.match(/when \{ expression \{ env\.LOCAL_CD == 'true' \} \}/g) || []).length, 3)
})

test('le frontend est servi comme image Nginx avec un health check', () => {
  assert.match(compose, /frontend:[\s\S]*build: \.\/frontend[\s\S]*127\.0\.0\.1:5173:80[\s\S]*healthcheck:/)
  assert.match(nginx, /proxy_pass http:\/\/\$backend/)
  for (const target of ['tree-detection-service:8080', 'orchard-inventory-service:8080', 'api-gateway:8084']) {
    assert.ok(nginx.includes(target))
  }
})

test('les contrôles après déploiement vérifient les API et cinq cibles Prometheus', () => {
  assert.match(deploy, /127\.0\.0\.1:5173/)
  assert.match(deploy, /authorization_endpoint/)
  assert.match(deploy, /actuator\/health/)
  for (const job of ['gateway', 'comptage', 'inventaire', 'keycloak', 'prometheus']) {
    assert.ok(deploy.includes(job))
  }
})
