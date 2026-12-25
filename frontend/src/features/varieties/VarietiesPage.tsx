import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { authenticatedFetch, keycloak } from '../auth/session'
import { buildPredictionFormData, validatePredictionInput } from './prediction'
import type { VarietyPrediction } from './prediction'

function CorrectionForm({ result }: { result: VarietyPrediction }) {
  const [variety, setVariety] = useState(result.variety)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const response = await authenticatedFetch(`/api/varieties/verification/${encodeURIComponent(result.parcelId)}/${encodeURIComponent(result.treeId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variety }),
      })
      if (!response.ok) throw new Error((await response.text()) || `La correction a échoué (HTTP ${response.status}).`)
      setMessage(`Correction enregistrée : ${variety}.`)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'La correction n’a pas été enregistrée.')
    } finally {
      setSaving(false)
    }
  }

  return <form className="correction-form" onSubmit={submit}>
    <label htmlFor="verified-variety">Correction de la variété</label>
    <div>
      <select id="verified-variety" value={variety} onChange={event => setVariety(event.target.value)}>
        <option>Haouzia</option><option>Languedoc</option><option>Menara</option>
      </select>
      <button type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Valider'}</button>
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </form>
}

export function VarietyResult({ result, canReview = false }: { result: VarietyPrediction; canReview?: boolean }) {
  const uncertain = result.status === 'incertain'
  return <section className="card result-card variety-result" aria-labelledby="variety-result-title">
    <div className="result-header"><h2 id="variety-result-title">Résultat de la prédiction</h2></div>
    <p className={`variety-status ${uncertain ? 'uncertain' : 'certain'}`} role="status">
      {uncertain ? 'Incertain – vérification humaine' : 'Sur'}
    </p>
    {uncertain && <p className="review-notice">Cette prédiction est signalée pour vérification humaine.</p>}
    <dl className="prediction-details">
      <div><dt>Variété</dt><dd>{result.variety}</dd></div>
      <div><dt>Score</dt><dd>{Math.round(result.confidence * 100)} %</dd></div>
      <div><dt>Parcelle</dt><dd>{result.parcelId}</dd></div>
      <div><dt>Arbre</dt><dd>{result.treeId}</dd></div>
    </dl>
    {uncertain && canReview && <CorrectionForm result={result} />}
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
        <p className="muted review-queue-note">Les prédictions incertaines sont ajoutées à la file de vérification. Les corrections sont réservées au rôle admin; aucun service de notification n’est raccordé.</p>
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
          {loading && <p role="status">Prédiction en cours… Le premier calcul peut prendre quelques minutes sur CPU.</p>}
          <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Envoi en cours…' : 'Prédire la variété'}</button>
        </form>
      </section>
      {result && <VarietyResult result={result} canReview={keycloak.hasRealmRole('admin')} />}
    </div>
  </main>
}
