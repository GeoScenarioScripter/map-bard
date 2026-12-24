"""CC0-1.0. Original diagram of the chamber and nominal lift in metres."""
import json
import struct


def chunk(payload, kind):
    return struct.pack("<I4s", len(payload), kind) + payload


def chamber(length_m, width_m, lift_m):
    # Non-indexed unit cube, counterclockwise faces. Local Y points up.
    corners = [(x, y, z) for z in (-0.5, 0.5) for y in (-0.5, 0.5) for x in (-0.5, 0.5)]
    vertices = bytearray()
    for a, b, c, d in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 4, 6, 2),
                       (1, 3, 7, 5), (0, 1, 5, 4), (2, 6, 7, 3)):
        for i in (a, b, c, c, d, a):
            vertices.extend(struct.pack("<fff", *corners[i]))

    nodes = []

    def box(name, mesh, size, center):
        nodes.append(dict(name=name, mesh=mesh, scale=size, translation=center))

    # Interior faces preserve the published clear rectangle. Line weights are symbolic.
    for sign, side in ((-1, "a"), (1, "b")):
        box("side-" + side, 0, [length_m + 2, lift_m, 1],
            [0, lift_m / 2, sign * (width_m + 1) / 2])
        box("end-" + side, 1, [1, lift_m, width_m],
            [sign * (length_m + 1) / 2, lift_m / 2, 0])
    box("datum", 2, [length_m, 0.1, width_m], [0, 0.05, 0])

    colors = [[0.63, 0.64, 0.59, 1], [0.93, 0.29, 0.08, 1], [0.03, 0.28, 0.43, 1]]
    doc = {
        "asset": {"version": "2.0", "copyright": "CC0-1.0"},
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
        "materials": [{"pbrMetallicRoughness": {"baseColorFactor": color,
                       "metallicFactor": 0, "roughnessFactor": 0.9}} for color in colors],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "material": i}]}
                   for i in range(len(colors))],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 36,
                       "type": "VEC3", "min": [-0.5]*3, "max": [0.5]*3}],
        "bufferViews": [{"buffer": 0, "byteLength": len(vertices), "target": 34962}],
        "buffers": [{"byteLength": len(vertices)}]
    }
    raw = json.dumps(doc, separators=(",", ":")).encode()
    body = chunk(raw + b" " * (-len(raw) % 4), b"JSON") + chunk(vertices, b"BIN\x00")
    return struct.pack("<4sII", b"glTF", 2, len(body) + 12) + body
