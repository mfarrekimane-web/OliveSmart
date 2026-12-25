"""Worker gRPC de classification des variétés d'olivier."""
from __future__ import annotations

import io
import gc
import os
import sys
import threading
import time
from concurrent import futures
from pathlib import Path

import grpc
import joblib
import numpy as np
from PIL import Image
from sklearn.dummy import DummyClassifier

try:
    import variety_pb2
    import variety_pb2_grpc
except ImportError:
    # Les stubs sont générés depuis le contrat suivi dans le dépôt.
    from grpc_tools import protoc
    _HERE = Path(__file__).resolve().parent
    protoc.main(["grpc_tools.protoc", f"-I{_HERE}", f"--python_out={_HERE}",
                 f"--grpc_python_out={_HERE}", str(_HERE / "variety.proto")])
    sys.path.insert(0, str(_HERE))
    import variety_pb2
    import variety_pb2_grpc


CLASSES = ["Haouzia", "Languedoc", "Menara"]
DEFAULT_THRESHOLD = 0.65
GRPC_MAX_MESSAGE_LENGTH = 64 * 1024 * 1024
GRPC_SERVER_OPTIONS = (
    ("grpc.max_receive_message_length", GRPC_MAX_MESSAGE_LENGTH),
    ("grpc.max_send_message_length", GRPC_MAX_MESSAGE_LENGTH),
)
IMNET = ([.485, .456, .406], [.229, .224, .225])
CLIP = ([.48145466, .4578275, .40821073], [.26862954, .26130258, .27577711])


def _normalisation(name):
    if not isinstance(name, str):
        return name
    normalisations = {"imagenet": IMNET, "clip": CLIP}
    try:
        return normalisations[name.lower()]
    except KeyError:
        raise ValueError(f"normalisation inconnue: {name}") from None


def _get(obj, name, default=None):
    return obj.get(name, default) if isinstance(obj, dict) else getattr(obj, name, default)


def _softmax_temperature(probabilities, temperature):
    p = np.clip(np.asarray(probabilities, dtype=np.float64), 1e-12, 1.0)
    logits = np.log(p) / float(temperature)
    logits -= logits.max(axis=1, keepdims=True)
    exp = np.exp(logits)
    return exp / exp.sum(axis=1, keepdims=True)


def _tiles(image, zones, size, margin=.125):
    image = image.convert("RGB")
    width, height = image.size
    # La référence prévoit une préparation paysage à 3072 x 2304.
    if height > width:
        image = image.rotate(90, expand=True)
    image = image.resize((3072, 2304), Image.Resampling.BICUBIC)
    if zones == "6tuiles":
        nx, ny = 3, 2
    elif zones == "12tuiles":
        nx, ny = 4, 3
    elif zones == "coins":
        w, h = int(.22 * 3072), int(.22 * 2304)
        return [image.crop((x, y, x+w, y+h)).resize((size, size), Image.Resampling.BICUBIC)
                for x in (0, 3072-w) for y in (0, 2304-h)]
    else:
        raise ValueError(f"zones inconnues: {zones}")
    tile_w, tile_h = 3072 * (1 - 2 * margin) / nx, 2304 * (1 - 2 * margin) / ny
    return [image.crop((int(margin*3072+i*tile_w), int(margin*2304+j*tile_h),
                        int(margin*3072+(i+1)*tile_w), int(margin*2304+(j+1)*tile_h)))
            .resize((size, size), Image.Resampling.BICUBIC)
            for j in range(ny) for i in range(nx)]


class VarietyModel:
    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()
        self.bundle = None
        self.fallback = not Path(path).is_file()
        self.simulated = DummyClassifier(strategy="prior")
        self.simulated.fit([[0], [1], [2]], [0, 1, 2])
        if not self.fallback:
            self.bundle = joblib.load(path)
            self.classes = list(_get(self.bundle, "classes", CLASSES))
            self.temperature = float(_get(self.bundle, "temperature", 1.0))
            self.threshold = float(_get(self.bundle, "seuil_incertain", DEFAULT_THRESHOLD))
            self.members = list(_get(self.bundle, "membres", _get(self.bundle, "members", [])))
            selected_member = os.environ.get("VARIETES_MEMBER", "").strip()
            if selected_member:
                selected = [member for member in self.members if _get(member, "nom") == selected_member]
                if len(selected) != 1:
                    available = ", ".join(str(_get(member, "nom")) for member in self.members)
                    raise ValueError(f"Membre variétés inconnu: {selected_member}. Disponibles: {available}")
                self.members = selected
                self.temperature = float(_get(selected[0], "temperature", 1.0))
                self.threshold = float(_get(selected[0], "seuil_incertain", DEFAULT_THRESHOLD))
                print(f"Mode variété limité au membre: {selected_member}", flush=True)
        else:
            self.classes, self.temperature, self.threshold, self.members = CLASSES, 1., DEFAULT_THRESHOLD, []

    def _load_extractor(self, members):
        import torch
        member = members[0]
        kind = str(_get(member, "extracteur", "timm")).lower()
        name = _get(member, "modele")
        if "open_clip" in kind or "clip" in kind:
            import open_clip
            model = open_clip.create_model(name or "hf-hub:imageomics/bioclip-2", pretrained=None)
            encode = model.encode_image
        else:
            import timm
            model = timm.create_model(name, pretrained=True, num_classes=0, dynamic_img_size=True)

            def encode(x, m=model):
                tokens = m.forward_features(x)
                return torch.cat((tokens[:, 0], tokens[:, m.num_prefix_tokens:].mean(1)), 1)

        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        model.to(device).eval()
        print(f"Extracteur chargé: {_get(member, 'nom', name)}", flush=True)
        return model, encode, device

    def _member_features(self, member, images, encode, device):
        import torch
        size = int(_get(member, "taille_tuile", 448))
        zone_list = _get(member, "zones", ["6tuiles"])
        zone_list = [zone_list] if isinstance(zone_list, str) else zone_list
        kind = str(_get(member, "extracteur", "timm")).lower()
        default_norm = "clip" if "clip" in kind else "imagenet"
        mean_values, std_values = _normalisation(_get(member, "normalisation", default_norm))
        mean = torch.tensor(mean_values, device=device).view(1, 3, 1, 1)
        std = torch.tensor(std_values, device=device).view(1, 3, 1, 1)
        result = []
        for image_index, image in enumerate(images, start=1):
            vectors = []
            for zone in zone_list:
                tiles = _tiles(image, zone, size)
                batch = np.stack([np.asarray(tile, dtype=np.float32) / 255 for tile in tiles])
                tensor = torch.from_numpy(batch).permute(0, 3, 1, 2).to(device)
                tensor = (tensor - mean) / std
                with torch.inference_mode():
                    vector = encode(tensor).float().mean(0, keepdim=True).cpu().numpy()
                vectors.append(vector)
            features = np.concatenate(vectors, axis=1)
            if bool(_get(member, "correction_par_seance", False)):
                correction = _get(member, "correction")
                if correction is not None:
                    features = features - np.asarray(correction)
            result.append(features)
            print(f"Photo traitée: {image_index}/{len(images)} par {_get(member, 'nom', 'membre')}", flush=True)
        return result

    def _member_probabilities(self, member, features_by_photo):
        classifier = _get(member, "classifieur", _get(member, "classifier"))
        probabilities = []
        for features in features_by_photo:
            p = classifier.predict_proba(features)[0]
            result = np.zeros(len(self.classes), dtype=float)
            for label, value in zip(classifier.classes_, p):
                result[self.classes.index(label) if isinstance(label, str) else int(label)] = value
            probabilities.append(result)
        return probabilities

    def predict(self, photo_bytes):
        if self.fallback:
            return np.asarray(self.simulated.predict_proba([[0]])[0], dtype=float)
        import torch
        torch.set_num_threads(max(1, os.cpu_count() or 1))
        images = [Image.open(io.BytesIO(raw)).convert("RGB") for raw in photo_bytes]
        probabilities_by_photo = [[] for _ in images]
        groups = {}
        for member in self.members:
            key = (str(_get(member, "extracteur", "timm")).lower(), _get(member, "modele"))
            groups.setdefault(key, []).append(member)
        with self.lock:
            for group in groups.values():
                started = time.monotonic()
                model, encode, device = self._load_extractor(group)
                try:
                    for member in group:
                        member_features = self._member_features(member, images, encode, device)
                        member_probs = self._member_probabilities(member, member_features)
                        for index, probabilities in enumerate(member_probs):
                            probabilities_by_photo[index].append(probabilities)
                finally:
                    del encode, model
                    gc.collect()
                    if device.type == "cuda":
                        torch.cuda.empty_cache()
                    print(f"Extracteur libéré, durée: {time.monotonic() - started:.1f} s", flush=True)
        photo_probs = [np.mean(member_probs, axis=0) for member_probs in probabilities_by_photo]
        averaged = np.mean(photo_probs, axis=0, keepdims=True)
        return _softmax_temperature(averaged, self.temperature)[0]


class Service(variety_pb2_grpc.VarietyClassificationServiceServicer):
    def __init__(self, model):
        self.model = model

    def ClassifyTree(self, request, context):
        if not 2 <= len(request.photos) <= 8:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Entre 2 et 8 photos sont requises")
        try:
            probabilities = self.model.predict(request.photos)
        except Exception as exc:
            context.abort(grpc.StatusCode.INTERNAL, f"Classification impossible: {exc}")
        idx = int(np.argmax(probabilities))
        score = float(probabilities[idx])
        return variety_pb2.ClassifyTreeResponse(
            tree_id=request.tree_id, parcel_id=request.parcel_id,
            variety=getattr(variety_pb2, self.model.classes[idx].upper()),
            confidence=score,
            status=(variety_pb2.VARIETY_UNCERTAIN if score < self.model.threshold else variety_pb2.CERTAIN),
            confidence_threshold=self.model.threshold,
        )


def main():
    model_path = Path(os.environ.get("VARIETES_MODELE", "modeles/varietes/olivesmart_varietes_ensemble.joblib"))
    if not model_path.is_file():
        raise SystemExit(f"Modèle de variétés introuvable : {model_path}")
    model = VarietyModel(str(model_path))
    server = create_grpc_server()
    variety_pb2_grpc.add_VarietyClassificationServiceServicer_to_server(Service(model), server)
    server.add_insecure_port(os.environ.get("VARIETES_GRPC_ADDRESS", "[::]:50053"))
    server.start()
    server.wait_for_termination()


def create_grpc_server():
    return grpc.server(
        futures.ThreadPoolExecutor(max_workers=4), options=GRPC_SERVER_OPTIONS
    )


if __name__ == "__main__":
    main()
