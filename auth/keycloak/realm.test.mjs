import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const realmUrl = new URL('./realm-olivesmart.json', import.meta.url)
const openapiUrl = new URL('../../varietes/openapi.yaml', import.meta.url)

const realm = JSON.parse(await readFile(realmUrl, 'utf8'))

test('le realm importable se nomme olivesmart', () => {
  assert.equal(realm.realm, 'olivesmart')
  assert.equal(realm.enabled, true)
})

test('le frontend est public et utilise le flux standard avec PKCE S256', () => {
  const client = realm.clients.find(item => item.clientId === 'olivesmart-frontend')
  assert.ok(client)
  assert.equal(client.publicClient, true)
  assert.equal(client.standardFlowEnabled, true)
  assert.equal(client.implicitFlowEnabled, false)
  assert.equal(client.directAccessGrantsEnabled, false)
  assert.equal(client.serviceAccountsEnabled, false)
  assert.equal(client.attributes['pkce.code.challenge.method'], 'S256')
  assert.ok(!client.secret, 'un client public ne contient pas de secret')
  assert.ok(client.redirectUris.includes('http://localhost:5173/*'))
  assert.ok(client.redirectUris.includes('http://127.0.0.1:5173/*'))
})

test('les rôles agriculteur et admin sont déclarés', () => {
  const roles = new Set(realm.roles.realm.map(role => role.name))
  assert.ok(roles.has('agriculteur'))
  assert.ok(roles.has('admin'))
})

test('deux groupes exploitation distincts ont chacun un utilisateur', () => {
  const groups = new Set(realm.groups.map(group => group.name))
  assert.deepEqual(groups, new Set(['exploitation-a', 'exploitation-b']))
  const usersByGroup = new Map([...groups].map(group => [group, realm.users.filter(user => user.groups.includes(`/${group}`))]))
  for (const users of usersByGroup.values()) assert.equal(users.length, 1)
  assert.equal(realm.users.length, 2)
  assert.ok(realm.users.every(user => user.realmRoles.includes('agriculteur')))
})

test('le mapper place le groupe exploitation dans le jeton JWT', () => {
  const client = realm.clients.find(item => item.clientId === 'olivesmart-frontend')
  const mapper = client.protocolMappers.find(item => item.name === 'exploitation claim')
  assert.ok(mapper)
  assert.equal(mapper.protocolMapper, 'oidc-group-membership-mapper')
  assert.equal(mapper.config['claim.name'], 'exploitation')
  assert.equal(mapper.config['full.path'], 'false')
  assert.equal(mapper.config['access.token.claim'], 'true')
  for (const user of realm.users) {
    const group = user.groups[0].slice(1)
    assert.ok(realm.groups.some(item => item.name === group))
  }
})

test('le contrat variétés exige un Bearer JWT', async () => {
  const contract = await readFile(openapiUrl, 'utf8')
  assert.match(contract, /bearerAuth:[\s\S]*?type: http\s+scheme: bearer\s+bearerFormat: JWT/)
  assert.match(contract, /\/api\/varieties\/predict:[\s\S]*?security:\s*- bearerAuth: \[\]/)
  assert.match(contract, /\/api\/orchards\/\{id\}\/variety-distribution:[\s\S]*?security:\s*- bearerAuth: \[\]/)
})

test('aucun mot de passe réel ou identifiant de client confidentiel n’est suivi', () => {
  for (const user of realm.users) {
    assert.equal(user.credentials, undefined)
    assert.equal(user.password, undefined)
  }
  for (const client of realm.clients) assert.equal(client.secret, undefined)
})
