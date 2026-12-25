import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { FeatureCollection } from 'geojson'
import countingExample from '../counting/example.json'
import geojsonExample from './example.geojson.json'
import { ParcelMap } from './ParcelMap'
import { loadCrownMask, loadParcelInventory, segmentationUrl, segmentCountingJob } from './inventory'
import type { CrownMask, InventoryTree } from './inventory'

const parcel = geojsonExample as FeatureCollection
const exampleTrees: InventoryTree[] = [
  { treeId: 'arbre-demo-01', longitude: -5.5589, latitude: 33.8811 },
  { treeId: 'arbre-demo-02', longitude: -5.5584, latitude: 33.8814 },
  { treeId: 'arbre-demo-03', longitude: null, latitude: null },
]

export function CrownsPage() {
  const [showMask, setShowMask] = useState(true)
  const [parcelId, setParcelId] = useState('')
  const [jobId, setJobId] = useState('')
  const [mask, setMask] = useState<CrownMask | null>(null)
  const [inventory, setInventory] = useState<{ parcelId: string; trees: InventoryTree[]; geojson: FeatureCollection } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const { imageWidth, imageHeight, detections } = countingExample
  const trees = inventory?.trees ?? exampleTrees
  const located = trees.filter(tree => tree.latitude !== null && tree.longitude !== null).length
  const maskUrl = inventory && mask ? segmentationUrl(inventory.parcelId, mask.jobId) : null
  const unlocated = trees.length - located
  const maskState = mask ? 'Disponible' : inventory ? 'Indisponible' : 'Exemple'

  useEffect(() => () => pending.current?.abort(), [])

  async function loadInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    setLoading(true)
    setError('')
    try {
      const id = parcelId.trim()
      const [next, nextMask] = await Promise.all([
        loadParcelInventory(id, request.signal), loadCrownMask(id, request.signal),
      ])
      if (!request.signal.aborted) {
        setInventory({ ...next, parcelId: id })
        setMask(nextMask)
        setJobId('')
      }
    } catch (failure) {
      if (!request.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Inventaire indisponible.')
      }
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }

  async function launchSegmentation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!inventory || loading) return
    const id = inventory.parcelId
    const request = new AbortController()
    pending.current = request
    setLoading(true)
    setError('')
    try {
      const nextMask = await segmentCountingJob(id, jobId, request.signal)
      const next = await loadParcelInventory(id, request.signal)
      if (!request.signal.aborted) {
        setMask(nextMask)
        setShowMask(true)
        setInventory({ ...next, parcelId: id })
      }
    } catch (failure) {
      if (!request.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Segmentation indisponible.')
      }
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }

  return <main className="shell main">
    <h1>Couronnes et carte</h1>
    <p className="intro">Visualiser les couronnes segmentées et consulter l’inventaire d’une parcelle.</p>
    <section className="orchard-summary" aria-label="Indicateurs de la parcelle">
      <article className="summary-card"><span>Arbres recensés</span><strong>{trees.length}</strong><small>{inventory ? 'Inventaire chargé' : 'Jeu de démonstration'}</small></article>
      <article className="summary-card"><span>Localisés</span><strong>{located}</strong><small>Positions affichables sur la carte</small></article>
      <article className="summary-card"><span>Sans coordonnées</span><strong>{unlocated}</strong><small>À compléter dans l’inventaire</small></article>
      <article className="summary-card"><span>Masque de couronnes</span><strong className="summary-state">{maskState}</strong><small>{mask ? 'Résultat U-Net enregistré' : inventory ? 'Aucun résultat pour cette parcelle' : 'Illustration de démonstration'}</small></article>
    </section>
    <section className="external-status" aria-label="Disponibilité des autres sources de données">
      <div><span className="status-dot unavailable" aria-hidden="true" /><p><strong>Analyse avancée</strong><small>analytics-service absent; synthèse calculée depuis l’inventaire</small></p></div>
      <div><span className="status-dot unavailable" aria-hidden="true" /><p><strong>Météo</strong><small>Source non raccordée</small></p></div>
      <div><span className="status-dot unavailable" aria-hidden="true" /><p><strong>Imagerie satellite</strong><small>Source non raccordée</small></p></div>
    </section>
    <div className="crowns-layout">
      <section className="card result-card" aria-labelledby="crown-mask-title">
        <div className="result-header"><h2 id="crown-mask-title">Masque de couronnes</h2></div>
        {maskUrl ? <div className="photo segmentation-photo">
          <img src={maskUrl + '/photo'} alt="Photo aérienne du comptage" width={mask?.imageWidth} height={mask?.imageHeight} />
          {showMask && <img className="segmentation-overlay" src={maskUrl + '/mask'} alt="Masque U-Net des couronnes" />}
        </div> : !inventory ? <div className="photo">
          <img src="./exemple-oliveraie.jpg" alt="Vue aérienne de l’oliveraie utilisée comme exemple" />
          {showMask && <div className="crown-mask" aria-hidden="true">
            {detections.map(({ xMin, yMin, xMax, yMax }, index) => <span key={index} style={{
              left: `${xMin / imageWidth * 100}%`,
              top: `${yMin / imageHeight * 100}%`,
              width: `${(xMax - xMin) / imageWidth * 100}%`,
              height: `${(yMax - yMin) / imageHeight * 100}%`,
            }} />)}
          </div>}
        </div> : <p className="crowns-note">Aucun masque enregistré pour cette parcelle.</p>}
        <div className="result-footer">
          {(maskUrl || !inventory) && <label><input type="checkbox" checked={showMask} onChange={event => setShowMask(event.target.checked)} /> Afficher le masque</label>}
        </div>
        {inventory ? <form className="inventory-form" onSubmit={launchSegmentation}>
          <label htmlFor="segmentation-job">Identifiant du comptage terminé</label>
          <div>
            <input id="segmentation-job" value={jobId} onChange={event => setJobId(event.target.value)} required />
            <button type="submit" disabled={loading || !jobId.trim()}>Segmenter</button>
          </div>
          {loading && jobId.trim() && <p role="status">Traitement du comptage en cours…</p>}
        </form> : <p className="crowns-note">Ellipses indicatives construites à partir des rectangles de l’exemple.</p>}
      </section>
      <section className="card result-card" aria-labelledby="crown-map-title">
        <div className="result-header"><h2 id="crown-map-title">Carte de la parcelle</h2></div>
        <form className="inventory-form" onSubmit={loadInventory}>
          <label htmlFor="inventory-parcel">Identifiant de la parcelle</label>
          <div>
            <input id="inventory-parcel" value={parcelId} onChange={event => setParcelId(event.target.value)} required />
            <button type="submit" disabled={loading || !parcelId.trim()}>{loading ? 'Chargement…' : 'Charger'}</button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
        <ParcelMap geojson={inventory?.geojson ?? parcel} />
        <div className="inventory-trees" aria-live="polite">
          <h3>{inventory ? `Arbres de la parcelle ${inventory.parcelId}` : 'Arbres de démonstration'}</h3>
          <p>{trees.length} au total · {located} sur la carte · {trees.length - located} sans coordonnées</p>
          {trees.length === 0 ? <p>Aucun arbre enregistré.</p> : <ul>
            {trees.map(tree => <li key={tree.treeId}>
              <strong>{tree.treeId}</strong>
              <span>{tree.latitude === null || tree.longitude === null ? 'Sans coordonnées' : 'Sur la carte'}</span>
            </li>)}
          </ul>}
        </div>
      </section>
    </div>
    {!inventory && <p className="credit">Photo d’exemple provenant du jeu <a href="https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection">OliveTreeCrownsDb · CC BY 4.0</a>.</p>}
  </main>
}
