import { useEffect, useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { countTrees } from './api'
import type { CountingResult } from './api'
import example from './example.json'

type Status = 'idle' | 'uploading' | 'PENDING' | 'RUNNING' | 'COMPLETED'
type Props = { getAccessToken?: () => string | Promise<string> }

const statusText = {
  idle: 'Prêt à analyser',
  uploading: 'Envoi de la photo…',
  PENDING: 'En file d’attente…',
  RUNNING: 'Comptage en cours…',
  COMPLETED: 'Comptage terminé',
}

export function CountingPage({ getAccessToken }: Props) {
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [parcelId, setParcelId] = useState('')
  const [showExample, setShowExample] = useState(true)
  const [result, setResult] = useState<CountingResult>()
  const [jobId, setJobId] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [showBoxes, setShowBoxes] = useState(true)
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const busy = status === 'uploading' || status === 'PENDING' || status === 'RUNNING'

  useEffect(() => {
    if (!file) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => () => active.current?.abort(), [])

  function selectPhoto(next?: File) {
    if (!next || busy) return
    if (!['image/jpeg', 'image/png'].includes(next.type) || next.size === 0 || next.size > 20 * 1024 * 1024) {
      setError('Choisis une image JPG ou PNG de 20 Mio maximum.')
      return
    }
    setFile(next)
    setShowExample(false)
    setShowBoxes(true)
    setResult(undefined)
    setStatus('idle')
    setError('')
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    selectPhoto(event.dataTransfer.files[0])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || !parcelId.trim() || active.current) return
    const controller = new AbortController()
    active.current = controller
    setResult(undefined)
    setShowBoxes(true)
    setError('')
    setStatus('uploading')
    try {
      setResult(await countTrees(file, parcelId.trim(), controller.signal, setStatus, getAccessToken, setJobId))
      setStatus('COMPLETED')
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(failure instanceof Error ? failure.message : 'Une erreur est survenue pendant le comptage.')
      setStatus('idle')
    } finally {
      active.current = null
    }
  }

  function restoreExample() {
    setShowExample(true)
    setStatus('idle')
    setResult(undefined)
    setError('')
    setFile(undefined)
    setShowBoxes(true)
    if (input.current) input.current.value = ''
  }

  const displayed: CountingResult | undefined = showExample ? example : result
  const image = showExample ? './exemple-oliveraie.jpg' : preview

  return (
    <main className="shell main">
      <h1>Compter les oliviers</h1>
      <p className="intro">Envoie une photo aérienne pour repérer les oliviers d’une parcelle.</p>
      <div className="layout">
        <section className="card form-card" aria-labelledby="import-title">
          <h2 id="import-title">Importer une photo</h2>
          <form onSubmit={submit}>
            <label htmlFor="parcel">Identifiant de la parcelle</label>
            <input id="parcel" value={parcelId} onChange={event => setParcelId(event.target.value)}
              placeholder="Ex. parcelle-01" required maxLength={100} disabled={busy} />
            <div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={event => {
              event.preventDefault()
              if (!busy) setDragging(true)
            }} onDragLeave={() => setDragging(false)} onDrop={drop}>
              <input ref={input} id="photo" type="file" accept="image/jpeg,image/png" className="visually-hidden"
                aria-label="Photo aérienne" tabIndex={-1} disabled={busy} onChange={event => {
                  selectPhoto(event.target.files?.[0])
                  event.target.value = ''
                }} />
              <button className="choose" type="button" onClick={() => input.current?.click()} disabled={busy} aria-describedby="photo-hint">
                {file ? 'Changer la photo' : 'Choisir une photo'}
              </button>
              <span id="photo-hint">{file ? file.name : 'ou dépose-la ici · JPG ou PNG · 20 Mio max.'}</span>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {!busy && file && !parcelId.trim() && <p id="counting-hint">Saisis l’identifiant de la parcelle pour lancer le comptage.</p>}
            <button className="primary" type="submit" disabled={busy || !file || !parcelId.trim()}
              aria-describedby={file && !parcelId.trim() ? 'counting-hint' : undefined}>
              {busy ? statusText[status] : 'Lancer le comptage'}
            </button>
          </form>
          <button className="example-link" type="button" onClick={restoreExample} disabled={busy}>Voir un exemple réel</button>
        </section>
        <section className="card result-card" aria-labelledby="result-title" aria-busy={busy}>
          <header className="result-header">
            <div>
              <h2 id="result-title">Résultat du comptage</h2>
              <p className="result-status" role="status">{showExample ? 'Exemple réel · YOLOv8m' : statusText[status]}</p>
            </div>
            {displayed && <div className="count"><strong>{displayed.count}</strong><span>oliviers détectés</span></div>}
          </header>
          {image ? (
            <div className="photo">
              <img src={image} alt={showExample ? 'Photo aérienne de l’oliveraie utilisée pour le test' : 'Aperçu de la photo aérienne envoyée'} />
              {showBoxes && displayed && <div className="boxes" aria-hidden="true">
                {displayed.detections.map((box, index) => (
                  <span key={index} style={{
                    left: `${100 * box.xMin / displayed.imageWidth}%`,
                    top: `${100 * box.yMin / displayed.imageHeight}%`,
                    width: `${100 * (box.xMax - box.xMin) / displayed.imageWidth}%`,
                    height: `${100 * (box.yMax - box.yMin) / displayed.imageHeight}%`,
                  }} />
                ))}
              </div>}
            </div>
          ) : <p className="empty">L’aperçu de ta photo s’affichera ici.</p>}
          {result && !showExample && jobId && <p className="crowns-note">Identifiant du comptage <code>{jobId}</code></p>}
          {displayed && <div className="result-footer">
            <label><input type="checkbox" checked={showBoxes} onChange={event => setShowBoxes(event.target.checked)} /> Afficher les rectangles</label>
            <span>{displayed.tileCount} tuiles analysées</span>
          </div>}
        </section>
      </div>
      {showExample && <p className="credit">Photo d’exemple provenant du jeu <a href="https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection">OliveTreeCrownsDb · CC BY 4.0</a>.</p>}
    </main>
  )
}
