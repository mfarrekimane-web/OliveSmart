import type { FeatureCollection } from 'geojson'

export interface InventoryTree {
  treeId: string
  longitude: number | null
  latitude: number | null
}

export interface CrownMask {
  jobId: string
  imageWidth: number
  imageHeight: number
}

export function segmentationUrl(parcelId: string, jobId: string): string {
  const parcel = '/api/inventory/parcels/' + encodeURIComponent(parcelId)
  return parcel + '/counting-jobs/' + encodeURIComponent(jobId) + '/segmentation'
}

export async function loadCrownMask(parcelId: string, signal: AbortSignal): Promise<CrownMask | null> {
  const response = await fetch('/api/inventory/parcels/' + encodeURIComponent(parcelId) + '/segmentation', { signal })
  if (response.status === 204) return null
  if (!response.ok) throw new Error('Le masque enregistré est indisponible.')
  return response.json()
}

export async function segmentCountingJob(parcelId: string, jobId: string, signal: AbortSignal): Promise<CrownMask> {
  const id = jobId.trim()
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Saisis l’identifiant complet du comptage.')
  }
  const response = await fetch(segmentationUrl(parcelId, id), { method: 'POST', signal })
  if (response.status === 404) throw new Error('La photo ou le comptage est introuvable.')
  if (response.status === 409) throw new Error('Ce comptage doit être terminé et appartenir à cette parcelle.')
  if (!response.ok) throw new Error('Le worker U-Net n’a pas pu générer le masque.')
  return response.json()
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
