"""U-Net inference on a 512 px RGB tile or a raw aerial photo."""

import argparse
from pathlib import Path

import cv2
import numpy as np
import segmentation_models_pytorch as smp
import torch

TILE = 512
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def load_model(weights: Path, device: torch.device):
    model = smp.Unet(encoder_name="resnet34", encoder_weights=None, classes=1)
    model.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True), strict=True)
    return model.to(device).eval()


@torch.inference_mode()
def predict_mask(model, rgb: np.ndarray, device: torch.device, *, aerial_photo: bool) -> np.ndarray:
    height, width = rgb.shape[:2]
    if aerial_photo:
        rgb = cv2.resize(rgb, (max(1, round(width / 2)), max(1, round(height / 2))),
                         interpolation=cv2.INTER_AREA)
    elif (height, width) != (TILE, TILE):
        raise ValueError("Une tuile doit mesurer 512 × 512. Pour une photo brute, utilise --photo.")

    processed_height, processed_width = rgb.shape[:2]
    mask = np.zeros((processed_height, processed_width), dtype=np.uint8)
    for y in range(0, processed_height, TILE):
        for x in range(0, processed_width, TILE):
            patch = rgb[y:y + TILE, x:x + TILE]
            patch_height, patch_width = patch.shape[:2]
            if patch_height != TILE or patch_width != TILE:
                patch = cv2.copyMakeBorder(patch, 0, TILE - patch_height, 0, TILE - patch_width,
                                           cv2.BORDER_REPLICATE)
            normalized = (patch.astype(np.float32) / 255 - MEAN) / STD
            tensor = torch.from_numpy(normalized.transpose(2, 0, 1)).unsqueeze(0).to(device)
            binary = (model(tensor)[0, 0] > 0).to(torch.uint8).cpu().numpy() * 255
            mask[y:y + patch_height, x:x + patch_width] = binary[:patch_height, :patch_width]

    if aerial_photo:
        return cv2.resize(mask, (width, height), interpolation=cv2.INTER_NEAREST)
    return mask


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("output", type=Path, help="Chemin du masque PNG")
    parser.add_argument("--weights", type=Path, default=Path("modeles/unet_resnet34.pt"))
    parser.add_argument("--photo", action="store_true", help="Traiter une photo brute à demi-résolution")
    parser.add_argument("--threads", type=int, default=2)
    args = parser.parse_args()
    if args.output.suffix.lower() != ".png":
        parser.error("La sortie doit être un fichier .png")
    if args.threads < 1:
        parser.error("--threads doit être positif")
    bgr = cv2.imread(str(args.image))
    if bgr is None:
        parser.error(f"Image inaccessible ou invalide : {args.image}")
    if not args.weights.is_file():
        parser.error(f"Poids introuvables : {args.weights}")

    torch.set_num_threads(args.threads)
    device = torch.device("cpu")
    model = load_model(args.weights, device)
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    mask = predict_mask(model, rgb, device, aerial_photo=args.photo)
    if not cv2.imwrite(str(args.output), mask):
        raise OSError(f"Impossible d’écrire le masque : {args.output}")
    print(f"Masque PNG créé : {mask.shape[1]} × {mask.shape[0]}")


if __name__ == "__main__":
    main()
