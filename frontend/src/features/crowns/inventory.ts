import type { FeatureCollection } from 'geojson'

export interface InventoryTree {
  treeId: string
  longitude: number | null
  latitude: number | null
}

export async function loadParcelInventory(
  parcelId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<{ trees: InventoryTree[]; geojson: FeatureCollection }> {
  const id = parcelId.trim()
  if (!id) throw new Error('Saisis un identifiant de parcelle.')
  const base = '/api/inventory/parcels/' + encodeURIComponent(id)

  async function read(resource: string) {
    const response = await request(base + resource, { signal, headers: { Accept: 'application/json' } })
    if (response.status === 404) throw new Error('Parcelle introuvable.')
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Inventaire indisponible. Vérifie que le service est démarré.')
    }
    return response.json()
  }

  const [trees, geojson] = await Promise.all([read('/trees'), read('/geojson')])
  if (!Array.isArray(trees) || geojson?.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
    throw new Error('La réponse de l’inventaire est invalide.')
  }
  return { trees, geojson }
}
