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

## Tester le worker gRPC

Le contrat [counting.proto](counting.proto) fournit l'appel `CountTrees` au futur service Spring. La requête contient une image JPEG ou PNG de 20 Mio maximum et peut préciser la grille et le seuil de confiance. La réponse contient le total, les dimensions et les boîtes en pixels. Une seule inférence est exécutée à la fois. En cas d'appel concurrent, Spring peut remettre la demande en file d'attente.

À la racine du dépôt, après la préparation de l'environnement Python décrite ci-dessus :

```powershell
.\comptage\.venv\Scripts\python.exe -m pip install -r comptage/requirements-worker.txt
.\comptage\.venv\Scripts\python.exe -m grpc_tools.protoc -Icomptage --python_out=comptage --grpc_python_out=comptage comptage/counting.proto
.\comptage\.venv\Scripts\python.exe comptage/client_grpc.py --image "C:/chemin/photo.jpg"
```

Ces commandes supposent que le worker est démarré par le fichier Compose à la racine. Pour un essai sans Docker, définissez `$env:OLIVESMART_MODEL_PATH` dans PowerShell et exécutez `.\comptage\.venv\Scripts\python.exe comptage/worker.py` dans un terminal. Lancez ensuite le client dans un autre terminal.
