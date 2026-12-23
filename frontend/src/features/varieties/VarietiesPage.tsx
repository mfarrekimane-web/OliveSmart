import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { authenticatedFetch } from '../auth/session'
import { buildPredictionFormData, validatePredictionInput } from './prediction'
import type { VarietyPrediction } from './prediction'

export function VarietyResult({ result }: { result: VarietyPrediction }) {
  const uncertain = result.status === 'incertain'
  return <section className="card result-card variety-result" aria-labelledby="variety-result-title">
    <div className="result-header"><h2 id="variety-result-title">Résultat de la prédiction</h2></div>
    <p className={`variety-status ${uncertain ? 'uncertain' : 'certain'}`} role="status">
      {uncertain ? 'Incertain – vérification humaine' : 'Sur'}
    </p>
    <dl className="prediction-details">
      <div><dt>Variété</dt><dd>{result.variety}</dd></div>
      <div><dt>Score</dt><dd>{Math.round(result.confidence * 100)} %</dd></div>
      <div><dt>Parcelle</dt><dd>{result.parcelId}</dd></div>
      <div><dt>Arbre</dt><dd>{result.treeId}</dd></div>
    </dl>
  </section>
}

export function VarietiesPage() {
  const [parcelId, setParcelId] = useState('')
  const [treeId, setTreeId] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [result, setResult] = useState<VarietyPrediction | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const urls = photos.map(photo => URL.createObjectURL(photo))
    setPreviews(urls)
    return () => urls.forEach(URL.revokeObjectURL)
  }, [photos])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = { parcelId, treeId, photos }
    const validationErrors = validatePredictionInput(input)
    setErrors(validationErrors)
    setResult(null)
    if (validationErrors.length) return

    setLoading(true)
    try {
      const response = await authenticatedFetch('/api/varieties/predict', {
        method: 'POST',
        body: buildPredictionFormData(input),
      })
      if (!response.ok) {
        const message = await response.text()
        throw new Error(message || `La prédiction a échoué (HTTP ${response.status}).`)
      }
      const prediction = await response.json() as VarietyPrediction
      if (!['sur', 'incertain'].includes(prediction.status) || !prediction.variety || !Number.isFinite(prediction.confidence)) {
        throw new Error('La réponse du service de prédiction est invalide.')
      }
      setResult(prediction)
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Échec de la requête de prédiction.'])
    } finally {
      setLoading(false)
    }
  }

  return <main className="shell main">
    <h1>Variétés</h1>
    <p className="intro">Envoie 2 à 8 photos rapprochées d’un olivier pour obtenir une prédiction.</p>
    <div className="varieties-layout">
      <section className="card form-card" aria-labelledby="variety-form-title">
        <h2 id="variety-form-title">Photos rapprochées</h2>
        <form onSubmit={submit} noValidate>
          <label htmlFor="variety-parcel">Identifiant de parcelle (parcelId)</label>
          <input id="variety-parcel" value={parcelId} onChange={event => setParcelId(event.target.value)} required />
          <label htmlFor="variety-tree">Identifiant de l’arbre (treeId)</label>
          <input id="variety-tree" value={treeId} onChange={event => setTreeId(event.target.value)} required />
          <label htmlFor="variety-photos">Photos JPEG ou PNG (2 à 8)</label>
          <input id="variety-photos" type="file" accept="image/jpeg,image/png" multiple onChange={event => {
            setPhotos(Array.from(event.target.files ?? []))
            setErrors([])
          }} />
          <p className="muted">Les photos sélectionnées seront envoyées au service de prédiction.</p>
          {previews.length > 0 && <div className="photo-previews" aria-label="Aperçus des photos sélectionnées">
            {previews.map((src, index) => <img key={src} src={src} alt={`Aperçu de la photo ${index + 1}`} />)}
          </div>}
          {errors.length > 0 && <ul className="form-errors" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
          {loading && <p role="status">Prédiction en cours…</p>}
          <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Envoi en cours…' : 'Prédire la variété'}</button>
        </form>
      </section>
      {result && <VarietyResult result={result} />}
    </div>
  </main>
}
