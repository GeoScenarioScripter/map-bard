"""Offline reconstruction. Run without flags to check, with --write to regenerate."""
import csv
import json
import sys
from pathlib import Path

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


site, = table("glacier.csv")
location = [float(site[k]) for k in ("longitude", "latitude")]
records = table("mass_balance.csv")
values = {int(r["year"]): round(1000 * float(r["annual_balance"])) for r in records}
assert len(records) == len(values) == 13
assert all(r["glacier_id"] == site["id"] == "1282" for r in records)
assert set(range(2006, 2021)) - values.keys() == {2016, 2017}
series = []
for year in range(2006, 2021):
    fields = {"glacier": "timorion", "date": f"{year}-01-01", "balance_mm": values.get(year)}
    series.append(feature(f"timorion-{year}", location, fields))
    if year in (2006, 2010, 2014, 2020):
        assert values[year] < 0
        emit(year, [feature("timorion", location, {**fields, "loss_mm": -values[year]})])
emit("series", series)


def evaluate():
    from datetime import date
    from itertools import combinations
    from statistics import median

    observed = {f["id"]: f["properties"]["balance_mm"] for f in load("data/series.geojson")["features"]
                if f["properties"]["balance_mm"] is not None}
    assert observed["timorion-2015"] == mutation["before"]

    def slope():
        points = [(date(int(k[-4:]), 1, 1), v) for k, v in observed.items()]
        return median((y - x) / (end - start).days
                      for (start, x), (end, y) in combinations(points, 2))

    expected = {"observed": len(observed), "missing": 15 - len(observed),
                "balance-trend": slope(), "endpoint": observed["timorion-2020"] - observed["timorion-2006"]}
    for year in (2006, 2010, 2014, 2020):
        expected[f"balance-{year}"] = observed[f"timorion-{year}"]
    observed[mutation["featureId"]] = mutation["after"]
    return expected, slope()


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
