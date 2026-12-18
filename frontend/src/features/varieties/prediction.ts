export type VarietyPrediction = {
  parcelId: string
  treeId: string
  variety: string
  confidence: number
  confidenceThreshold: number
  status: 'certain' | 'variété incertaine'
}

export type PredictionInput = { parcelId: string; treeId: string; photos: File[] }

export function validatePredictionInput(input: PredictionInput): string[] {
  const errors: string[] = []
  if (!input.parcelId.trim()) errors.push('L’identifiant de parcelle est obligatoire.')
  if (!input.treeId.trim()) errors.push('L’identifiant de l’arbre est obligatoire.')
  if (input.photos.length < 2 || input.photos.length > 8) errors.push('Choisis 2 à 8 photos.')
  if (input.photos.some(photo => !['image/jpeg', 'image/png'].includes(photo.type))) errors.push('Les photos doivent être au format JPEG ou PNG.')
  return errors
}

/** Prépare le corps multipart défini dans varietes/openapi.yaml, sans envoyer de requête. */
export function buildPredictionFormData(input: PredictionInput): FormData {
  const errors = validatePredictionInput(input)
  if (errors.length) throw new Error(errors.join(' '))
  const form = new FormData()
  form.set('parcelId', input.parcelId.trim())
  form.set('treeId', input.treeId.trim())
  for (const photo of input.photos) form.append('photos', photo, photo.name)
  return form
}


