# Comptage des oliviers sur une photo

Ce script utilise le **YOLOv8m entraîné sur la classe `olive_tree`** dans `Comptage_SmartOlive.ipynb`. Il renvoie un nombre d’oliviers et des rectangles en pixels.

## Préparer le modèle

Utiliser le fichier entraîné `best.pt` du dossier Google Drive `Mon Drive/olive_projet/runs_yolo`, ou le fichier `best.onnx` produit par la cellule d’export. Dans Colab, l’export est enregistré dans `/content/runs_olive/yolov8m_adamw/weights/best.onnx` avant tout téléchargement. Le fichier générique `yolov8m.pt` correspond aux poids de départ.

Le notebook entraîne et évalue aussi Faster R-CNN, mais son code n’exporte pas ses poids. Cette commande utilise les poids YOLO du projet.

## Installer et lancer sur Windows

Depuis la racine du dépôt, dans PowerShell :

```powershell
python -m venv comptage/.venv
.\comptage\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.\comptage\.venv\Scripts\python.exe -m pip install -r comptage/requirements.txt
.\comptage\.venv\Scripts\python.exe comptage/predire.py --image "C:/chemin/photo.jpg" --poids "C:/chemin/best.pt"
```

L’option `--grille 1` traite une image déjà découpée en tuile. Sans cette option, une photo est découpée en **neuf tuiles**. Le seuil de confiance par défaut est **0,40**, le seuil de suppression des boîtes redondantes à l’intérieur d’une tuile est **0,50** et la taille d’entrée est **1 024 pixels**, comme dans le notebook. Une couronne à cheval sur deux tuiles peut donner deux détections.

La sortie JSON contient `nombre_oliviers` et `detections`. Chaque détection contient `boite_xyxy` (gauche, haut, droite, bas) et `confiance`. Après le découpage, le script replace les rectangles dans les coordonnées de la photo entière.
