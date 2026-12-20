import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import certain from '../../../../varietes/examples/predict-response-certain.json'
import uncertain from '../../../../varietes/examples/predict-response-incertain.json'
import { validatePredictionInput } from './prediction'
import type { VarietyPrediction } from './prediction'
import { authenticatedFetch } from '../auth/session'

export function VarietyResult({ result }: { result: VarietyPrediction }) {
  const certainResult = result.status === 'certain'
  return <section className="card result-card variety-result" aria-labelledby="variety-result-title">
    <div className="result-header"><h2 id="variety-result-title">Résultat d’exemple</h2></div>
    <p className={`variety-status ${certainResult ? 'certain' : 'uncertain'}`} role="status">
      {certainResult ? 'Certain' : 'variété incertaine'}
    </p>
    <dl className="prediction-details">
      <div><dt>Variété</dt><dd>{result.variety}</dd></div>
      <div><dt>Confiance</dt><dd>{Math.round(result.confidence * 100)} %</dd></div>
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
  const [sample, setSample] = useState<'certain' | 'uncertain'>('certain')
  const [requestStatus, setRequestStatus] = useState('')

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
    setRequestStatus('')
    const endpoint = import.meta.env.VITE_VARIETIES_API_URL
    if (validationErrors.length || !endpoint) return
    try {
      const body = new FormData()
      body.set('parcelId', parcelId.trim())
      body.set('treeId', treeId.trim())
      for (const photo of photos) body.append('photos', photo, photo.name)
      const response = await authenticatedFetch(endpoint, { method: 'POST', body })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      setRequestStatus('Prédiction envoyée.')
    } catch (error) {
      setRequestStatus(error instanceof Error ? error.message : 'Échec de la requête.')
    }
  }

  const result = (sample === 'certain' ? certain : uncertain) as VarietyPrediction
  return <main className="shell main">
    <h1>Variétés</h1>
    <p className="intro">Sélectionne des photos rapprochées d’un olivier pour préparer une prédiction.</p>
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
          <p className="muted">Les photos restent locales dans cette démonstration.</p>
          {previews.length > 0 && <div className="photo-previews" aria-label="Aperçus des photos sélectionnées">
            {previews.map((src, index) => <img key={src} src={src} alt={`Aperçu de la photo ${index + 1}`} />)}
          </div>}
          {errors.length > 0 && <ul className="form-errors" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
          {requestStatus && <p role="status">{requestStatus}</p>}
          <button className="primary-button" type="submit">Valider les informations</button>
        </form>
      </section>
      <section className="variety-demo">
        <label htmlFor="sample-result">Exemple affiché</label>
        <select id="sample-result" value={sample} onChange={event => setSample(event.target.value as 'certain' | 'uncertain')}>
          <option value="certain">Résultat certain</option>
          <option value="uncertain">Variété incertaine</option>
        </select>
        <VarietyResult result={result} />
      </section>
    </div>
  </main>
}
