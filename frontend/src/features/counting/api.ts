export interface CountingResult {
  count: number
  imageWidth: number
  imageHeight: number
  tileCount: number
  detections: {
    xMin: number
    yMin: number
    xMax: number
    yMax: number
    confidence: number
  }[]
}

type Job =
  | { status: 'PENDING' | 'RUNNING' }
  | { status: 'FAILED'; error?: string }
  | { status: 'COMPLETED'; result: CountingResult }

type AccessToken = () => string | Promise<string>

const path = '/api/detections/jobs'
const MAX_WAIT_MS = 120_000

class CountingConnectionError extends Error {}

async function request<T>(url: string, init: RequestInit, token?: AccessToken): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  const value = await token?.()
  if (value) headers.set('Authorization', `Bearer ${value}`)

  let response: Response
  try {
    response = await fetch(url, { ...init, headers })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new CountingConnectionError('La passerelle OliveSmart est inaccessible. Vérifie que le backend est démarré.')
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error('Connecte-toi avec un compte autorisé à accéder à cette parcelle.')
  }
  if (response.status === 413) throw new Error('La photo dépasse la taille acceptée par le serveur.')
  if (response.status >= 500) {
    throw new CountingConnectionError('Le service de comptage est indisponible. Vérifie la connexion à la passerelle.')
  }
  if (response.ok && !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Le service de comptage est indisponible. Vérifie la connexion à la passerelle.')
  }
  if (!response.ok) throw new Error(`La demande a été refusée (HTTP ${response.status}). Vérifie la photo et la parcelle.`)
  return response.json()
}

function pause(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, 900)
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
  })
}

export async function countTrees(
  photo: File,
  parcelId: string,
  signal: AbortSignal,
  onStatus: (status: 'PENDING' | 'RUNNING') => void,
  token?: AccessToken,
  onJobCreated?: (id: string) => void,
): Promise<CountingResult> {
  const form = new FormData()
  form.set('image', photo)
  form.set('parcelId', parcelId)
  const deadline = AbortSignal.timeout(MAX_WAIT_MS)
  const requestSignal = AbortSignal.any([signal, deadline])

  try {
    const created = await request<{ id: string }>(path, { method: 'POST', body: form, signal: requestSignal }, token)
    if (typeof created.id !== 'string' || !created.id.trim()) throw new Error('La passerelle n’a pas fourni d’identifiant de traitement.')
    onJobCreated?.(created.id)

    const jobPath = `${path}/${encodeURIComponent(created.id)}`
    while (!requestSignal.aborted) {
      let job: Job
      try {
        job = await request<Job>(jobPath, { signal: requestSignal }, token)
      } catch (error) {
        if (!(error instanceof CountingConnectionError)) throw error
        await pause(requestSignal)
        continue
      }
      switch (job.status) {
        case 'FAILED':
          throw new Error(job.error || 'Le modèle n’a pas pu traiter cette image.')
        case 'COMPLETED':
          if (!job.result || !Array.isArray(job.result.detections) || job.result.count !== job.result.detections.length ||
              !(job.result.imageWidth > 0) || !(job.result.imageHeight > 0)) {
            throw new Error('Le résultat de comptage est incomplet.')
          }
          return job.result
        case 'PENDING':
        case 'RUNNING':
          onStatus(job.status)
          await pause(requestSignal)
          break
        default:
          throw new Error('Le service a renvoyé un statut de traitement inconnu.')
      }
    }
    throw requestSignal.reason
  } catch (error) {
    if (deadline.aborted && !signal.aborted) throw new Error('Le traitement prend trop de temps. Réessaie dans un instant.')
    throw error
  }
}
