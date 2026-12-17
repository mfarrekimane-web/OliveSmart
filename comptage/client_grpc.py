"""Client de démonstration pour CountTrees."""

import argparse
import sys
from pathlib import Path

import grpc
from google.protobuf.json_format import MessageToJson

import counting_pb2
import counting_pb2_grpc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--adresse", default="127.0.0.1:50051")
    parser.add_argument("--grille", type=int, choices=(1, 3), default=3)
    args = parser.parse_args()
    try:
        requete = counting_pb2.CountTreesRequest(image=args.image.read_bytes(), grid=args.grille)
        with grpc.insecure_channel(args.adresse) as canal:
            client = counting_pb2_grpc.CountingServiceStub(canal)
            resultat = client.CountTrees(requete, timeout=90)
    except OSError as erreur:
        parser.error(str(erreur))
    except grpc.RpcError as erreur:
        print(f"{erreur.code().name}: {erreur.details()}", file=sys.stderr)
        return 1
    print(MessageToJson(resultat, always_print_fields_with_no_presence=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
