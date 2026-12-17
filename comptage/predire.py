"""Comptage d'oliviers sur une image avec le YOLOv8m du projet."""

import argparse
import json
import sys
from contextlib import redirect_stdout
from pathlib import Path

from PIL import Image

TAILLE_YOLO = 1024
SEUIL_CONFIANCE = 0.40
SEUIL_IOU = 0.50


def compter_oliviers(image, modele, seuil=SEUIL_CONFIANCE, grille=3, appareil="cpu"):
    """Renvoie les boîtes dans le repère en pixels de l'image d'origine."""
    if grille not in (1, 3):
        raise ValueError("La grille doit valoir 1 (tuile) ou 3 (photo complète).")
    if not 0 < seuil <= 1:
        raise ValueError("Le seuil de confiance doit être dans ]0, 1].")

    image = image.convert("RGB")
    largeur, hauteur = image.size
    if min(largeur, hauteur) < grille:
        raise ValueError("L'image est trop petite pour la grille choisie.")

    detections = []
    for ligne in range(grille):
        for colonne in range(grille):
            gauche, droite = colonne * largeur // grille, (colonne + 1) * largeur // grille
            haut, bas = ligne * hauteur // grille, (ligne + 1) * hauteur // grille
            tuile = image.crop((gauche, haut, droite, bas))
            resultat = modele.predict(
                tuile,
                imgsz=TAILLE_YOLO,
                conf=seuil,
                iou=SEUIL_IOU,
                classes=[0],
                device=appareil,
                verbose=False,
            )[0]
            if resultat.names != {0: "olive_tree"}:
                raise ValueError("Le modèle doit avoir la seule classe olive_tree du notebook.")
            if resultat.boxes is None:
                continue
            rectangles = resultat.boxes.xyxy.cpu().tolist()
            scores = resultat.boxes.conf.cpu().tolist()
            for (x1, y1, x2, y2), score in zip(rectangles, scores, strict=True):
                detections.append({
                    "boite_xyxy": [x1 + gauche, y1 + haut, x2 + gauche, y2 + haut],
                    "confiance": score,
                })

    return {
        "largeur": largeur,
        "hauteur": hauteur,
        "nombre_tuiles": grille * grille,
        "nombre_oliviers": len(detections),
        "detections": detections,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True, help="Photo aérienne ou tuile.")
    parser.add_argument("--poids", type=Path, required=True, help="Modèle YOLO .pt ou .onnx du projet.")
    parser.add_argument("--grille", type=int, choices=(1, 3), default=3, help="1 pour une tuile, 3 pour une photo complète.")
    parser.add_argument("--seuil", type=float, default=SEUIL_CONFIANCE)
    parser.add_argument("--appareil", default="cpu", help="cpu ou indice GPU, par exemple 0.")
    args = parser.parse_args()

    if args.poids.suffix.lower() not in (".pt", ".onnx") or not args.poids.is_file():
        parser.error("Indique un fichier local de poids YOLO entraîné (.pt ou .onnx).")
    if not args.image.is_file():
        parser.error(f"Image introuvable : {args.image}")

    try:
        with Image.open(args.image) as image, redirect_stdout(sys.stderr):
            from ultralytics import YOLO

            modele = YOLO(str(args.poids), task="detect")
            resultat = compter_oliviers(image, modele, args.seuil, args.grille, args.appareil)
    except (OSError, ValueError) as erreur:
        parser.error(str(erreur))

    print(json.dumps(resultat, ensure_ascii=False))


if __name__ == "__main__":
    main()
