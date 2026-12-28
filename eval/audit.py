"""Independent, offline corpus audit. Run with Python 3.10+ from any directory."""
import argparse
import csv
import hashlib
import itertools
import json
import math
import re
import sys
from datetime import date
from fractions import Fraction
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent / "benchmarks"
MANIFEST = ROOT / "MANIFEST.sha256"
HINT = re.compile(
    r"(?i:mapbard|geonarrative|{{|}}|(?:story|oracle|mutations|traps|design)\.json|"
    r"sourceId|featureId|layerId|sharedScales|check --|--visual|--offline|"
    r"deck\.gl|maplibre|three\.js|tier-|eval/|held.out|\bC[1-4]\b)"
    r"|\b(?:[A-Z]+_)+[A-Z]+\b"
)


def read(path):
    return path.read_text(encoding="utf-8")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def close(a, b):
    return math.isfinite(a) and math.isfinite(b) and math.isclose(a, b, abs_tol=1e-9, rel_tol=1e-12)


def index(path):
    features = json.loads(read(path))["features"]
    result = {f["id"]: f["properties"] for f in features}
    assert len(result) == len(features) and result, path
    return result


def paired(data, a, b):
    assert data[a].keys() == data[b].keys()
    for key, before in data[a].items():
        yield key, before, data[b][key]


def calculate(task, data):
    """Compute the entire expected key set before opening any stored answers."""
    results = {}

    def put(key, value, unit, op, feature=None, attribute=None):
        assert key not in results
        results[key] = value, unit, op, feature, attribute

    if task == "T1":
        col = "daily_mean_discharge"
        for key, a, b in paired(data, "2024", "2025"):
            put(key + "-change", b[col] - a[col], "ft^3/s", "change", key, col)
            pct = 100 * (Fraction(b[col]) / Fraction(a[col]) - 1)
            put(key + "-percent-change", pct, "%", "percent-change", key, col)
    elif task == "T2":
        for key, row in data["flows"].items():
            estimate, margin = row["movers"], row["movers_moe"]
            rank = 1 + sum(f["movers"] > estimate for f in data["flows"].values())
            put(key + "-rank", rank, "rank", "rank", key)
            put(key + "-lower", estimate - margin, "people", "lower", key)
            put(key + "-upper", estimate + margin, "people", "upper", key)
    elif task == "T3":
        for key, row in data["turbines"].items():
            for col, unit in (("t_hh", "m"), ("t_rd", "m"), ("capacity_mw", "MW")):
                put(key + "-" + col, row[col], unit, "value", key, col)
    elif task == "T4":
        events = data["events"].values()
        depths = [e["depth_km"] for e in events]
        put("sample", len(events), "events", "count")
        put("largest", max(e["magnitude"] for e in events), "Mw", "max", None, "magnitude")
        put("middle", median(depths), "km", "median", None, "depth_km")
        put("deepest", max(depths), "km", "max", None, "depth_km")
    elif task == "T5":
        for key, row in data["regions"].items():
            put(key + "-density", row["population"] / row["land_km2"], "people/km²", "ratio", key)
            put(key + "-age", row["median_age"], "years", "value", key, "median_age")
    elif task == "T6":
        for storm in ("NALGAE", "AMPIL", "SHANSHAN"):
            fixes = [p for p in data["fixes"].values() if p["storm"] == storm]
            put(storm + "-max", max(f["wind_kt"] for f in fixes), "kt", "max", None, "wind_kt")
            put(storm + "-min", min(f["pressure_hpa"] for f in fixes), "hPa", "min", None, "pressure_hpa")
    elif task == "T7":
        col = "balance_mm"
        series = data["series"]
        valid = sorted((date.fromisoformat(p["date"]), p[col]) for p in series.values()
                       if p[col] is not None)
        slopes = [Fraction(y2 - y1, (d2 - d1).days)
                  for (d1, y1), (d2, y2) in itertools.combinations(valid, 2)]
        put("balance-trend", median(slopes), "mm w.e./day", "trend", "timorion", col)
        put("observed", len(valid), "years", "count", "timorion", col)
        put("missing", len(series) - len(valid), "years", "missing", "timorion", col)
        put("endpoint", valid[-1][1] - valid[0][1], "mm w.e.", "change", "timorion", col)
        for year in ("2006", "2010", "2014", "2020"):
            key = "timorion-" + year
            assert series[key][col] < 0
            assert data[year]["timorion"] == {**series[key], "loss_mm": -series[key][col]}
            put("balance-" + year, series[key][col], "mm w.e.", "value", key, col)
    elif task == "T8":
        for key, a, b in paired(data, "2022", "2023"):
            for label, col, unit in (("temperature", "temperature_c", "degC"),
                                     ("admissions", "admissions_per_10k", "per 10k")):
                put(key + "-" + label, b[col] - a[col], unit, "change", key, col)
    elif task == "T9":
        for key, a, b in paired(data, "2017-06", "2017-09"):
            col = "tonnes_per_day"
            put(key + "-change", b[col] - a[col], "t/day", "change", key, col)
        for label in ("width", "length"):
            col = label + "_m"
            put(label, data["lock"]["meiderich"][col], "m", "value", "meiderich", col)
    elif task == "T10":
        heights = []
        for key, peak in data["summits"].items():
            heights.append(peak["elevation_m"])
            put(key + "-height", heights[-1], "m", "value", key, "elevation_m")
        put("middle", median(heights), "m", "median", None, "elevation_m")
    elif task == "T11":
        for airport in ("NZAA", "NZCH", "NZDN", "NZQN", "NZRO", "NZWN"):
            open_lengths = [r["length_ft"] for r in data["runways"].values()
                            if r["airport"] == airport and r["closed"] == 0]
            put(airport + "-count", len(open_lengths), "runways", "count")
            put(airport + "-longest", max(open_lengths), "ft", "max", None, "length_ft")
    elif task == "T12":
        for key, a, b in paired(data, "2023", "2024"):
            pct = 100 * (Fraction(str(b["tonnes"])) / Fraction(str(a["tonnes"])) - 1)
            put(key + "-percent", pct, "%", "percent-change", key, "tonnes")
    elif task == "T13":
        for key, a, b in paired(data, "2022", "2025"):
            high = max(annual[key]["precip_mm"] for annual in data.values())
            put(key + "-peak", high, "mm", "max", None, "precip_mm")
            put(key + "-change", b["precip_mm"] - a["precip_mm"], "mm", "change", key, "precip_mm")
    return results


def check_points(task, raw):
    """Rebuild all selected point records from the source columns, including geometry."""
    expected = {}

    def add(file, key, x, y, **values):
        points = expected.setdefault(file, {})
        assert key not in points
        points[key] = ({"type": "Point", "coordinates": [float(x), float(y)]}, values)

    if task == "T10":
        for r in rows(raw / "mountains.csv"):
            x, y = float(r["longitude"]), float(r["latitude"])
            assert 29 <= x <= 38 and -4 <= y <= 4
            add("summits", "ne-" + r["ne_id"], round(x, 6), round(y, 6),
                name=r["name_en"], elevation_m=int(r["elevation"]))
    elif task == "T11":
        sites = {r["ident"]: r for r in rows(raw / "sites.csv")}
        for r in rows(raw / "surfaces.csv"):
            site = sites[r["airport_ident"]]
            assert r["closed"] in ("0", "1")
            add("runways", "r-" + r["id"], site["longitude_deg"], site["latitude_deg"],
                municipality=site["municipality"], airport=site["ident"],
                closed=int(r["closed"]), length_ft=int(r["length_ft"]))
    elif task == "T12":
        labels = {r["ADM0_A3"]: r for r in rows(raw / "labels.csv")}
        for r in rows(raw / "production.csv"):
            label = labels[r["code"]]
            for year in ("2023", "2024"):
                add(year, r["code"], label["LABEL_X"], label["LABEL_Y"],
                    country=r["country"], year=int(year), tonnes=float(r["t" + year]))
    elif task == "T13":
        for r in rows(raw / "july.csv"):
            year = r["LST_YRMO"][:4]
            assert r["LST_YRMO"] == year + "07" and float(r["P_MONTHLY_CALC"]) >= 0
            add(year, "wban-" + r["WBANNO"], r["LONGITUDE"], r["LATITUDE"],
                station=r["station"], month=year + "-07", precip_mm=float(r["P_MONTHLY_CALC"]))
        assert set(expected) == {"2022", "2023", "2024", "2025"}
        assert all(len(sites) == 3 for sites in expected.values())

    files = {f.stem: f for f in (raw.parent / "data").glob("*.geojson")}
    assert files.keys() == expected.keys()
    for file, path in files.items():
        fc = json.loads(read(path))
        assert fc["type"] == "FeatureCollection"
        assert all(f["type"] == "Feature" for f in fc["features"])
        assert {f["id"]: (f["geometry"], f["properties"]) for f in fc["features"]} == expected[file]


def extracts(task, raw, data):
    if task == "T7":
        balances = {int(r["year"]): Fraction(r["annual_balance"]) * 1000
                    for r in rows(raw / "mass_balance.csv")}
        assert set(range(2006, 2021)) - balances.keys() == {2016, 2017}
        for year in range(2006, 2021):
            record = data["series"][f"timorion-{year}"]
            assert record["date"] == f"{year}-01-01"
            assert record["balance_mm"] == balances.get(year)
    elif task == "T8":
        for r in rows(raw / "admissions.csv"):
            year = r["Time period"][:4]
            entry = data[year][r["Area Code"]]
            name = entry["city"].split()[0]
            weather = json.loads(read(raw / f"{name}-temp.json"))
            canopy = json.loads(read(raw / f"{name}.json"))
            assert entry["temperature_c"] == weather["properties"]["parameter"]["T2M"][year + "07"]
            assert entry["ward_code"] == canopy["wardcode"]
            assert entry["canopy_pct"] == canopy["percancov"]
            for col, field in (("Value", "admissions"), ("Lower CI 95.0 limit", "lower_95"),
                               ("Upper CI 95.0 limit", "upper_95")):
                assert close(entry[field + "_per_10k"], float(r[col]) / 10)
    elif task == "T9":
        for r in rows(raw / "freight.csv"):
            for key, field in (("2017-06", "june_kt"), ("2017-09", "september_kt")):
                daily = data[key]["reach-" + r["code"]]["tonnes_per_day"]
                assert close(daily * 30, float(r[field]) * 1000)
        lock, = rows(raw / "lock.csv")
        for key, value in data["lock"][lock["id"]].items():
            assert float(lock[key]) == value
    elif task in {"T10", "T11", "T12", "T13"}:
        check_points(task, raw)


def audit(folder, count):
    task = folder.name.split("-")[0]
    for filename in ("quality-brief.md", "intent.md"):
        text = read(folder / filename)
        assert not HINT.search(text), filename
    provenance = read(folder / "DATA_PROVENANCE.md")
    for directory in ("data", "raw"):
        for f in (folder / directory).glob("*"):
            assert f"{f.name} {digest(f)}" in provenance, f
            if directory == "data":
                assert f.name == "CREDITS.md" or f.suffix in {".geojson", ".glb"}
                assert not re.search(rb"(?i)oracle\.json|traps\.json|mutations\.json|{{bind:|revisedValue", f.read_bytes())
    data = {f.stem: index(f) for f in (folder / "data").glob("*.geojson")
            if f.stem not in {"countries", "states", "river"}}
    extracts(task, folder / "raw", data)
    expected = calculate(task, data)
    claims = json.loads(read(folder / "oracle.json"))["claims"]
    assert len(claims) == len(expected) == count
    assert {c["id"] for c in claims} == expected.keys()
    for claim in claims:
        key = claim["id"]
        value, *metadata = expected[key]
        assert close(value, claim["value"]), key
        assert metadata == [claim.get(k) for k in ("unit", "op", "featureId", "attribute")], key
        if task == "T6":
            assert claim["storm"] == key.split("-")[0]
        if task == "T11":
            assert claim["airport"] == key.split("-")[0]
        if task == "T13" and claim["op"] == "max":
            assert claim["station"] == key.removesuffix("-peak")
        if claim["op"] == "ratio":
            assert (claim["numerator"], claim["denominator"]) == ("population", "land_km2")

    edit = json.loads(read(folder / "mutations.json"))
    assert re.fullmatch(r"data/[\w.-]+\.geojson", edit["file"])
    row = data[Path(edit["file"]).stem][edit["featureId"]]
    assert row[edit["attribute"]] == edit["before"]
    row[edit["attribute"]] = edit["after"]
    revised = calculate(task, data)
    target = edit["claimId"]
    changed = [k for k in expected if not close(expected[k][0], revised[k][0])]
    assert target in changed and close(revised[target][0], edit["revisedValue"]), target
    print(task, len(expected), "claims verified, revision affects", ", ".join(changed), file=sys.stderr)
    return {key: float(revised[key][0]) for key in sorted(changed)}


def main(argv=None):
    if not __debug__:
        raise SystemExit("Run without -O to enable checks")
    parser = argparse.ArgumentParser()
    parser.add_argument("--write-manifest", action="store_true")
    parser.add_argument("--changes", action="store_true", help="Print evaluator-only revised values as JSON")
    args = parser.parse_args(argv)
    paths = sorted(ROOT.rglob("*"), key=lambda p: p.relative_to(ROOT).as_posix())
    assert not any(p.is_symlink() or getattr(p, "is_junction", lambda: False)() for p in paths)
    tasks = sorted((p for p in ROOT.iterdir() if p.is_dir()),
                   key=lambda p: int(p.name.split("-")[0][1:]))
    assert [p.name.split("-")[0] for p in tasks] == [f"T{i}" for i in range(1, 14)]
    assert json.loads(read(ROOT / "split.json")) == {
        "dev": ["T1", "T2", "T3"],
        "pilotCalibrated": ["T4", "T5", "T7", "T8"],
        "unseen": ["T6", "T9", "T10", "T11", "T12", "T13"],
    }
    assert len({digest(p / "quality-brief.md") for p in tasks}) == 1
    changes = {task.name.split("-")[0]: audit(task, count)
               for task, count in zip(tasks, (6, 90, 9, 4, 36, 6, 8, 12, 6, 10, 12, 6, 6), strict=True)}
    lines = [f"{digest(p)}  {p.relative_to(ROOT).as_posix()}\n"
             for p in paths if p.is_file() and p != MANIFEST]
    manifest = "".join(lines).encode()
    if args.write_manifest:
        MANIFEST.write_bytes(manifest)
    assert MANIFEST.read_bytes() == manifest, "Corpus differs from the frozen manifest"
    print(len(lines), "files verified. Manifest SHA-256", digest(MANIFEST), file=sys.stderr)
    if args.changes:
        print(json.dumps(changes, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
