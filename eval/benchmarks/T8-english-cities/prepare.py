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


def extract(city, row, year):
    canopy = json.loads((RAW / f"{city}.json").read_bytes())
    power = json.loads((RAW / f"{city}-temp.json").read_bytes())
    temperature = power["properties"]["parameter"]["T2M"][f"{year}07"]
    assert power["parameters"]["T2M"]["units"] == "C"
    assert temperature != power["header"]["fill_value"]
    assert canopy["status"] == "Completed" and canopy["designated"] == "Urban"
    return feature(row["Area Code"], power["geometry"]["coordinates"][:2], {
        "city": row["Area Name"], "july": year, "financial_year": row["Time period"],
        "temperature_c": temperature,
        "admissions_per_10k": float(row["Value"]) / 10,
        "lower_95_per_10k": float(row["Lower CI 95.0 limit"]) / 10,
        "upper_95_per_10k": float(row["Upper CI 95.0 limit"]) / 10,
        "ward": canopy["wardname"], "ward_code": canopy["wardcode"],
        "canopy_pct": canopy["percancov"], "canopy_se_pp": canopy["standerr"],
        "survey_year": canopy["survyear"] or None
    })


by_year = {}
for year in (2022, 2023):
    cities = [extract(row["Area Name"].split(" upon")[0], row, year)
              for row in table("admissions.csv") if row["Time period"].startswith(str(year))]
    assert len(cities) == len({f["id"] for f in cities}) == 6
    by_year[year] = {f["id"]: f["geometry"] for f in cities}
    emit(year, cities)
assert by_year[2022] == by_year[2023]


def evaluate():
    def index(year):
        return {f["id"]: f["properties"] for f in load(f"data/{year}.geojson")["features"]}

    old, new = index(2022), index(2023)
    expected = {}
    for code, row in new.items():
        assert row["canopy_pct"] == old[code]["canopy_pct"]
        for suffix, field in [("temperature", "temperature_c"), ("admissions", "admissions_per_10k")]:
            expected[f"{code}-{suffix}"] = row[field] - old[code][field]
    return expected, mutation["after"] - old[mutation["featureId"]][mutation["attribute"]]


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
