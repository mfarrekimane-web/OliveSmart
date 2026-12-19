"""Tests de la logique de comptage avec un modèle simulé."""
import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from PIL import Image

from predire import compter_oliviers


def resultat_model(rectangle=None, classe="olive_tree"):
    if rectangle is None:
        return SimpleNamespace(names={0: classe}, boxes=None)
    boxes = Mock()
    boxes.xyxy.cpu.return_value.tolist.return_value = [rectangle]
    boxes.conf.cpu.return_value.tolist.return_value = [0.9]
    return SimpleNamespace(names={0: classe}, boxes=boxes)


class TestCompterOliviers(unittest.TestCase):
    def test_neuf_tuiles_et_replacement_du_rectangle_dans_la_photo(self):
        model = Mock()
        model.predict.side_effect = (
            [[resultat_model()]] * 8 + [[resultat_model([1, 2, 3, 4])]]
        )
        with Image.new("RGB", (19, 17)) as image:
            result = compter_oliviers(image, model)

        self.assertEqual((result["largeur"], result["hauteur"]), (19, 17))
        self.assertEqual(result["nombre_tuiles"], 9)
        self.assertEqual(result["nombre_oliviers"], 1)
        self.assertEqual(result["detections"], [{"boite_xyxy": [13, 13, 15, 15], "confiance": 0.9}])
        self.assertEqual(model.predict.call_count, 9)
        self.assertEqual(model.predict.call_args_list[-1].args[0].size, (7, 6))

    def test_une_tuile_sans_detection_renvoie_un_total_nul(self):
        model = Mock()
        model.predict.return_value = [resultat_model()]
        with Image.new("L", (12, 10)) as image:
            result = compter_oliviers(image, model, seuil=0.6, grille=1)

        self.assertEqual(result["nombre_tuiles"], 1)
        self.assertEqual(result["nombre_oliviers"], 0)
        self.assertEqual(result["detections"], [])
        model.predict.assert_called_once()
        self.assertEqual(model.predict.call_args.args[0].mode, "RGB")
        self.assertEqual(model.predict.call_args.kwargs["conf"], 0.6)

    def test_refuse_les_entrees_invalides_avant_la_prediction(self):
        model = Mock()
        for taille, params in [
            ((12, 10), {"grille": 2}),
            ((12, 10), {"seuil": 0}),
            ((12, 10), {"seuil": 1.1}),
            ((2, 10), {}),
        ]:
            with self.subTest(taille=taille, params=params):
                with Image.new("RGB", taille) as image:
                    with self.assertRaises(ValueError):
                        compter_oliviers(image, model, **params)
        model.predict.assert_not_called()

    def test_refuse_une_classe_inattendue(self):
        model = Mock()
        model.predict.return_value = [resultat_model(classe="autre")]
        with Image.new("RGB", (12, 10)) as image:
            with self.assertRaisesRegex(ValueError, "olive_tree"):
                compter_oliviers(image, model, grille=1)
