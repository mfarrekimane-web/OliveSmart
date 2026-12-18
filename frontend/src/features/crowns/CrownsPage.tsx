import { useState } from 'react'
import type { FeatureCollection } from 'geojson'
import countingExample from '../counting/example.json'
import geojsonExample from './example.geojson.json'
import { ParcelMap } from './ParcelMap'

const parcel = geojsonExample as FeatureCollection

export function CrownsPage() {
  const [showMask, setShowMask] = useState(true)
  const { imageWidth, imageHeight, detections } = countingExample

  return <main className="shell main">
    <h1>Couronnes et carte</h1>
    <p className="intro">Visualiser un masque de démonstration et les positions d’une parcelle fictive.</p>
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
        <ParcelMap geojson={parcel} />
        <p className="crowns-note">Coordonnées fictives autour de Meknès. Le contour représente la parcelle et les points les arbres.</p>
      </section>
    </div>
    <p className="credit">Photo d’exemple provenant du jeu <a href="https://huggingface.co/datasets/Project-AgML/olive_tree_crown_detection">OliveTreeCrownsDb · CC BY 4.0</a>.</p>
  </main>
}
