"""Tests du service gRPC sans chargement des modèles de vision."""
from __future__ import annotations

import grpc
import joblib
import numpy as np
import pytest

from varietes import worker


class Context:
    def __init__(self):
        self.code = None
        self.details = None

    def abort(self, code, details):
        self.code = code
        self.details = details
        raise RuntimeError(details)


@pytest.fixture
def service(monkeypatch, tmp_path):
    # Le chemin absent force VarietyModel à prendre son classifieur simulé.
    monkeypatch.setenv("VARIETES_MODELE", str(tmp_path / "modele-absent.joblib"))
    model = worker.VarietyModel(__import__("os").environ["VARIETES_MODELE"])
    assert model.fallback
    return worker.Service(model)


@pytest.mark.parametrize(
    ("probabilities", "expected_variety", "expected_status"),
    [
        ([0.91, 0.05, 0.04], "HAOUZIA", worker.variety_pb2.CERTAIN),
        ([0.20, 0.19, 0.61], "MENARA", worker.variety_pb2.VARIETY_UNCERTAIN),
    ],
)
def test_classify_tree_returns_contract_fields(
    service, monkeypatch, probabilities, expected_variety, expected_status
):
    monkeypatch.setattr(service.model, "predict", lambda photos: np.asarray(probabilities))
    request = worker.variety_pb2.ClassifyTreeRequest(
        tree_id="arbre-01", parcel_id="parcelle-01", photos=[b"photo-1", b"photo-2"]
    )

    response = service.ClassifyTree(request, Context())

    assert response.tree_id == "arbre-01"
    assert response.parcel_id == "parcelle-01"
    assert response.variety == getattr(worker.variety_pb2, expected_variety)
    assert response.confidence == pytest.approx(max(probabilities))
    assert response.confidence_threshold == pytest.approx(0.65)
    assert response.status == expected_status


@pytest.mark.parametrize("photo_count", [1, 9])
def test_classify_tree_rejects_photo_count_outside_contract(service, photo_count):
    request = worker.variety_pb2.ClassifyTreeRequest(
        tree_id="arbre-01", parcel_id="parcelle-01", photos=[b"photo"] * photo_count
    )
    context = Context()

    with pytest.raises(RuntimeError, match="Entre 2 et 8 photos"):
        service.ClassifyTree(request, context)

    assert context.code == grpc.StatusCode.INVALID_ARGUMENT


def test_softmax_temperature_uses_temperature_then_threshold():
    probabilities = worker._softmax_temperature([[0.8, 0.2, 0.0]], temperature=2.0)[0]
    assert probabilities[0] == pytest.approx(0.665, abs=0.002)
    assert probabilities[0] >= worker.DEFAULT_THRESHOLD
    assert probabilities[0] > probabilities[1]


def test_default_threshold_is_065():
    model = worker.VarietyModel("fichier-de-modele-absent.joblib")
    assert model.threshold == pytest.approx(0.65)


def test_optional_member_selection_limits_cpu_inference(monkeypatch, tmp_path):
    bundle_path = tmp_path / "ensemble.joblib"
    joblib.dump({
        "classes": ["Haouzia", "Languedoc", "Menara"],
        "membres": [
            {"nom": "DINOv3L_6tuiles"},
            {"nom": "BioCLIP2_12tuiles"},
        ],
    }, bundle_path)
    monkeypatch.setenv("VARIETES_MEMBER", "DINOv3L_6tuiles")

    model = worker.VarietyModel(str(bundle_path))

    assert [member["nom"] for member in model.members] == ["DINOv3L_6tuiles"]
    assert model.temperature == pytest.approx(1.0)


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("imagenet", worker.IMNET),
        ("clip", worker.CLIP),
    ],
)
def test_normalisation_name_maps_to_mean_and_standard_deviation(name, expected):
    assert worker._normalisation(name) == expected


def test_normalisation_unknown_name_raises_clear_error():
    with pytest.raises(ValueError, match="normalisation inconnue: autre"):
        worker._normalisation("autre")


def test_grpc_server_uses_64_mib_message_limits(monkeypatch):
    captured = {}

    def fake_server(executor, options):
        captured["options"] = options
        return object()

    monkeypatch.setattr(worker.grpc, "server", fake_server)
    worker.create_grpc_server()

    assert list(captured["options"]) == [
        ("grpc.max_receive_message_length", 64 * 1024 * 1024),
        ("grpc.max_send_message_length", 64 * 1024 * 1024),
    ]
