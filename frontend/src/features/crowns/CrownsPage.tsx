import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { FeatureCollection } from 'geojson'
import countingExample from '../counting/example.json'
import geojsonExample from './example.geojson.json'
import { ParcelMap } from './ParcelMap'
import { loadParcelInventory } from './inventory'
import type { InventoryTree } from './inventory'

const parcel = geojsonExample as FeatureCollection
const exampleTrees: InventoryTree[] = [
  { treeId: 'arbre-demo-01', longitude: -5.5589, latitude: 33.8811 },
  { treeId: 'arbre-demo-02', longitude: -5.5584, latitude: 33.8814 },
  { treeId: 'arbre-demo-03', longitude: null, latitude: null },
]

export function CrownsPage() {
  const [showMask, setShowMask] = useState(true)
  const [parcelId, setParcelId] = useState('')
  const [inventory, setInventory] = useState<{ parcelId: string; trees: InventoryTree[]; geojson: FeatureCollection } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const { imageWidth, imageHeight, detections } = countingExample
  const trees = inventory?.trees ?? exampleTrees

  useEffect(() => () => pending.current?.abort(), [])

  async function loadInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    setLoading(true)
    setError('')
    try {
      const next = await loadParcelInventory(parcelId, request.signal)
      if (!request.signal.aborted) setInventory({ ...next, parcelId: parcelId.trim() })
    } catch (failure) {
      if (!request.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Inventaire indisponible.')
      }
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }

  return <main className="shell main">
    <h1>Couronnes et carte</h1>
    <p className="intro">Visualiser le masque de démonstration et consulter l’inventaire d’une parcelle.</p>
    <div className="crowns-layout">
      <section className="card result-card" aria-labelledby="crown-mask-title">
        <div className="result-header"><h2 id="crown-mask-title">Masque de couronnes</h2></div>
        <div className="photo">
          <img src="./exemple-oliveraie.jpg" alt="Vue aérienne de l’oliveraie utilisée comme exemple" />
          {showMask && <div className="crown-mask" aria-hidden="true">
            {detections.map(({ xMin, yMin, xMax, yMax }, index) => <span key={index} style={{
              left: `${xMin / imageWidth * 100}%`,
              top: `${yMin / imageHeight * 100}%`,
              width: `${(xMax - xMin) / imageWidth * 100}%`,
              height: `${(yMax - yMin) / imageHeight * 100}%`,
            }} />)}
          </div>}
        </div>
        <div className="result-footer">
          <label><input type="checkbox" checked={showMask} onChange={event => setShowMask(event.target.checked)} /> Afficher le masque</label>
        </div>
        <p className="crowns-note">Ellipses indicatives construites à partir des rectangles de l’exemple.</p>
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
          {trees.length === 0 ? <p>Aucun arbre enregistré.</p> : <ul>
            {trees.map(tree => <li key={tree.treeId}>
              <strong>{tree.treeId}</strong>
              <span>{tree.latitude === null || tree.longitude === null ? 'Sans coordonnées' : 'Sur la carte'}</span>
            </li>)}
          </ul>}
        </div>
      </section>
    </div>
    <p className="credit">Photo d’exemple provenant du jeu <a href="https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection">OliveTreeCrownsDb · CC BY 4.0</a>.</p>
  </main>
}
