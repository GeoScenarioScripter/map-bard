import type { ParticleOptions } from '@mapbard/schema';
import { chainPath, type Position } from './geometry.js';

type Interval = { fromMeters: number; toMeters: number };
type Gauge = { observationId: string; along: number; offsetMeters: number };
type Reach = Interval & { observationId: string };

/** Local planar metres, as for fly-along. Keep the exact regional route, including
 * its straight connections, even though the camera may simplify it for motion. */
export function particleRoute(lines: Position[][][], reverse: boolean) {
  // A single part needs no junction matching. Even a line shorter than
  // chainPath's 25 m multipart tolerance has an unambiguous travel order.
  const single = lines.length === 1 && lines[0]!.length === 1 ? lines[0]![0] : undefined;
  const path = single
    ? single.filter((p, i) => !i || p[0] !== single[i - 1]![0] || p[1] !== single[i - 1]![1])
    : chainPath(lines);
  if (path.length < 2) return;
  if (reverse) path.reverse();
  if (
    path.some(
      ([lng, lat], i) =>
        Math.abs(lng) > 180 ||
        Math.abs(lat) > 85.051129 ||
        (i > 0 && Math.abs(lng - path[i - 1]![0]) > 180),
    )
  )
    return;
  const x = 111320 * Math.cos((path[0]![1] * Math.PI) / 180);
  const y = 110540;
  const deltas = (a: Position, b: Position) => [(b[0] - a[0]) * x, (b[1] - a[1]) * y] as const;

  // A pair of adjacent route vertices that never shared a source edge is a bridge.
  const edges = new Set<string>();
  for (const line of lines.flat())
    for (let i = 1; i < line.length; i++) {
      edges.add(line[i - 1] + ':' + line[i]);
      edges.add(line[i] + ':' + line[i - 1]);
    }
  const bridges: Interval[] = [];
  let totalMeters = 0;
  const segments = path.slice(1).map((b, i) => {
    const a = path[i]!;
    const [dx, dy] = deltas(a, b);
    const fromMeters = totalMeters;
    totalMeters += Math.hypot(dx, dy);
    const interval = { fromMeters, toMeters: totalMeters };
    if (!edges.has(a + ':' + b)) bridges.push(interval);
    return { a, b, dx, dy, ...interval };
  });
  if (!(totalMeters > 0)) return;

  function project(observationId: string, point: Position): Gauge {
    let along = 0,
      offsetMeters = Infinity;
    for (const { a, dx, dy, fromMeters, toMeters } of segments) {
      const [px, py] = deltas(a, point);
      const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy)));
      const offset = Math.hypot(px - t * dx, py - t * dy);
      if (offset < offsetMeters) {
        offsetMeters = offset;
        along = fromMeters + t * (toMeters - fromMeters);
      }
    }
    return { observationId, along, offsetMeters };
  }
  function clip({ fromMeters: start, toMeters: end }: Interval): Position[] {
    const points: Position[] = [];
    for (const { a, b, fromMeters, toMeters } of segments) {
      if (toMeters <= start) continue;
      if (fromMeters >= end) break;
      function at(s: number): Position {
        if (s <= fromMeters) return a;
        if (s >= toMeters) return b;
        const t = (s - fromMeters) / (toMeters - fromMeters);
        return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      }
      if (!points.length) points.push(at(start));
      points.push(at(end));
    }
    return points;
  }
  return { totalMeters, bridges, project, clip };
}

/** Gauges are ordered by distance along the travel path. End stretches with
 * no preceding (or following) observation are left uncovered. */
export function assignReaches(
  rule: ParticleOptions['density']['reaches'],
  gauges: Gauge[],
  total: number,
): Reach[] | undefined {
  if (Array.isArray(rule))
    return rule.map(({ from, to, observation }) => ({
      observationId: observation,
      fromMeters: from * total,
      toMeters: to * total,
    }));
  const ordered = [...gauges].sort((a, b) => a.along - b.along);
  if (ordered.some((g, i) => i > 0 && g.along - ordered[i - 1]!.along < 1e-6)) return;
  return ordered
    .map(({ observationId, along }, i) => {
      const previous = ordered[i - 1]?.along;
      const next = ordered[i + 1]?.along;
      if (rule === 'upstream-gauge')
        return { observationId, fromMeters: along, toMeters: next ?? total };
      if (rule === 'downstream-gauge')
        return { observationId, fromMeters: previous ?? 0, toMeters: along };
      return {
        observationId,
        fromMeters: previous === undefined ? 0 : (previous + along) / 2,
        toMeters: next === undefined ? total : (next + along) / 2,
      };
    })
    .filter(({ fromMeters, toMeters }) => toMeters > fromMeters);
}
