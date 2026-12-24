"""Offline reconstruction. Run without flags to check, with --write to regenerate."""
import csv
import json
import sys
from math import cos, radians, hypot
from pathlib import Path


sys.dont_write_bytecode = True
from model import chamber

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"


def table(name):
    with (RAW / name).open(encoding="utf8", newline="") as f:
        return list(csv.DictReader(f))


def emit(name, features):
    contents = {"type": "FeatureCollection", "features": features}
    path = ROOT / "data" / (str(name) + ".geojson")
    payload = (json.dumps(contents, ensure_ascii=False, indent=2) + "\n").encode()
    if sys.argv[1:] == ["--write"]:
        path.write_bytes(payload)
    elif path.read_bytes() != payload:
        raise ValueError(f"Source mismatch for {path}")


def feature(key, coordinates, properties, kind="Point"):
    return {"type": "Feature", "id": key, "properties": properties,
            "geometry": {"type": kind, "coordinates": coordinates}}



points = {int(r["vertex"]): [round(float(r[k]), 6) for k in ("longitude", "latitude")]
          for r in table("rhine.csv")}
assert list(points) == list(range(27, 244))
emit("river", [feature("rhine", list(points.values()), {"name": "Rhine"}, "LineString")])

# Normalised arclength on the simplified line in a local equirectangular plane.
x = 111320 * cos(radians(points[27][1]))
dist = {27: 0}
for i in range(28, 244):
    a, b = points[i-1], points[i]
    dist[i] = dist[i-1] + hypot((b[0] - a[0]) * x, (b[1] - a[1]) * 110540)

for month, column in (("06", "june_kt"), ("09", "september_kt")):
    stations = []
    first = 27
    for row in table("freight.csv"):
        assert int(row["start_vertex"]) == first
        last = int(row["end_vertex"])
        mid = min(range(first, last+1), key=lambda i: abs(2 * dist[i] - dist[first] - dist[last]))
        stations.append(feature("reach-" + row["code"], points[mid], {
            "section": row["section"], "month": "2017-" + month,
            "tonnes_per_day": float(row[column]) * 1000 / 30,
            "start_fraction": round(dist[first] / dist[243], 9),
            "end_fraction": round(dist[last] / dist[243], 9)
        }))
        first = last
    assert first == 243 and len(stations) == 4
    emit("2017-" + month, stations)

lock, = table("lock.csv")
dims = {k: float(lock[k]) for k in ("length_m", "width_m", "lift_m")}
emit("lock", [feature(lock["id"], [float(lock["longitude"]), float(lock["latitude"])], dims)])
path = ROOT / "data" / "chamber.glb"
payload = chamber(**dims)
if sys.argv[1:] == ["--write"]:
    path.write_bytes(payload)
elif path.read_bytes() != payload:
    raise ValueError(f"Source mismatch for {path}")


def evaluate():
    def index(month):
        return {f["id"]: f["properties"]["tonnes_per_day"]
                for f in load(f"data/2017-{month}.geojson")["features"]}

    old, new = index("06"), index("09")
    expected = {f"{k}-change": new[k] - old[k] for k in old}
    props = load("data/lock.geojson")["features"][0]["properties"]
    expected.update(length=props["length_m"], width=props["width_m"])
    return expected, mutation["after"] - old[mutation["featureId"]]


def load(path):
    return json.loads((ROOT / path).read_bytes())


mutation = load("mutations.json")
source, = [f for f in load(mutation["file"])["features"] if f["id"] == mutation["featureId"]]
assert source["properties"][mutation["attribute"]] == mutation["before"] != mutation["after"]
claims = load("oracle.json")["claims"]
expected, revised = evaluate()
assert len(claims) == len(expected) == len({c["id"] for c in claims})
for claim in claims:
    assert abs(claim["value"] - expected[claim["id"]]) < 1e-9, claim
assert abs(mutation["revisedValue"] - revised) < 1e-9
assert mutation["revisedValue"] != expected[mutation["claimId"]]
print(f"{ROOT.name} passed reconstruction, {len(claims)} claims and one synthetic revision")
