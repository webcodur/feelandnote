// 천도 — 지도에 먹선으로 새기는 산줄기·모래벌·숲. 실제 산맥을 따라 봉우리를 세운다.
// 도시와 이름표를 가리지 않게 도시 가까운 자리는 비운다.

import { geoContains, geoDistance, type GeoPermissibleObjects } from 'd3'
import { hashUnit } from '@/lib/game/suikoden/rng'
import { TERRITORIES } from '@/lib/game/suikoden/map'

type LngLat = [number, number]

/** 산줄기 — 경도·위도를 이은 선과 봉우리 크기 */
const RANGES: { size: number; line: LngLat[] }[] = [
  { size: 1.35, line: [[74, 35], [78, 32], [82, 29.6], [86, 28.2], [90, 28], [95, 29]] }, // 히말라야
  { size: 1, line: [[77, 36.8], [82, 35.8], [88, 36.2], [94, 36], [99, 37.5]] }, // 쿤룬·치롄
  { size: 1.05, line: [[71, 41], [75, 41.3], [80, 42.4], [86, 43.4], [91, 43.4]] }, // 톈산
  { size: 0.95, line: [[86, 49.5], [90, 47.8], [95, 46.3], [100, 45.5]] }, // 알타이
  { size: 0.95, line: [[98, 32], [99.5, 28.5], [101, 25]] }, // 헝돤
  { size: 0.7, line: [[112.8, 38.5], [113.2, 35.8]] }, // 타이항
  { size: 0.7, line: [[120, 50], [121.5, 47]] }, // 다싱안링
  { size: 0.9, line: [[45, 36.5], [49, 33], [53, 30], [57, 28]] }, // 자그로스
  { size: 1, line: [[41, 43.3], [45, 42.6], [48, 41.4]] }, // 캅카스
  { size: 1, line: [[66, 34.8], [71, 36.2]] }, // 힌두쿠시
  { size: 0.75, line: [[31, 37.2], [35, 37.6], [39, 38.2], [43, 38.8]] }, // 타우루스
  { size: 0.75, line: [[59, 52], [59, 56], [59.3, 60], [61, 64], [65, 67]] }, // 우랄
  { size: 0.95, line: [[6.8, 45], [9.5, 46.6], [13.5, 47.2]] }, // 알프스
  { size: 0.7, line: [[20, 49.2], [24, 48], [25.3, 45.6]] }, // 카르파티아
  { size: 0.7, line: [[-1, 42.9], [2, 42.5]] }, // 피레네
  { size: 0.8, line: [[-7, 31.3], [-2, 33], [4, 35], [8, 35.2]] }, // 아틀라스
  { size: 0.85, line: [[38, 13.5], [39, 9.5], [37, 6], [36, 1], [35.5, -4]] }, // 에티오피아·대지구대
  { size: 0.65, line: [[74.2, 17], [75.3, 14], [77, 10.3]] }, // 서고츠
  { size: 0.65, line: [[104, 19.4], [106.8, 16], [108.2, 13.8]] }, // 안남
  { size: 0.75, line: [[9, 61], [13, 64.4], [17, 67.6]] }, // 스칸디나비아
  { size: 0.8, line: [[127, 67], [133, 63]] }, { size: 0.8, line: [[118, 56], [126, 56], [133, 55.5]] }, // 시베리아
  { size: 1.05, line: [[-127, 56], [-120, 50], [-114, 45], [-109, 40], [-106, 35], [-105, 27], [-101, 21]] }, // 로키
  { size: 0.65, line: [[-83, 35.5], [-78, 39.5], [-73, 43.6]] }, // 애팔래치아
  { size: 1.1, line: [[-75.5, 5], [-78, -2], [-76, -10], [-69.5, -16], [-67.5, -23], [-70, -31], [-71.5, -40]] }, // 안데스
  { size: 0.7, line: [[29, -28.5], [26.5, -31.5]] }, { size: 0.65, line: [[147.5, -36.5], [150.5, -31], [148, -23]] },
]

/** 모래벌·숲 — 가운데와 반지름(도), 심을 수 */
const PATCHES: { kind: 'dune' | 'pine' | 'leaf'; at: LngLat; r: LngLat; n: number }[] = [
  { kind: 'dune', at: [10, 23.5], r: [23, 6], n: 34 }, { kind: 'dune', at: [48, 21], r: [6, 5], n: 11 },
  { kind: 'dune', at: [82, 39], r: [6, 1.4], n: 7 }, { kind: 'dune', at: [105, 42.6], r: [7, 2], n: 9 },
  { kind: 'dune', at: [59, 40], r: [4, 2], n: 5 }, { kind: 'dune', at: [71, 27], r: [2, 2], n: 3 },
  { kind: 'dune', at: [21, -23], r: [4, 3], n: 5 }, { kind: 'dune', at: [130, -25], r: [10, 5], n: 13 },
  { kind: 'pine', at: [95, 60], r: [32, 5], n: 42 }, { kind: 'pine', at: [44, 59], r: [12, 4], n: 14 },
  { kind: 'pine', at: [-100, 56], r: [22, 4], n: 26 }, { kind: 'pine', at: [11, 50.5], r: [4, 1.6], n: 5 }, { kind: 'pine', at: [27, 63], r: [4, 3], n: 6 },
  { kind: 'leaf', at: [-62, -5], r: [9, 6], n: 22 }, { kind: 'leaf', at: [21, 0], r: [7, 4], n: 13 },
  { kind: 'leaf', at: [111, 27], r: [5, 2], n: 7 }, { kind: 'leaf', at: [81.5, 20.5], r: [3, 2], n: 6 },
  { kind: 'leaf', at: [114, 1], r: [3, 2.5], n: 6 }, { kind: 'leaf', at: [100, 18], r: [2, 3], n: 4 },
]

const RAD = Math.PI / 180
/** 같은 자리는 늘 같은 값 — 0~1 */
const unit01 = (key: string) => (hashUnit(key) + 1) / 2
/** 도시 둘레로 비워 두는 넓이(도) */
const CLEAR = 2.6
const farFromTowns = (p: LngLat, clear: number) => TERRITORIES.every((t) => geoDistance(p, [t.lng, t.lat]) > clear * RAD)
const n1 = (v: number) => v.toFixed(2)

export interface TerrainPaths { peaks: string; shade: string; dunes: string; trees: string }

/** 봉우리·모래 물결·나무를 저마다 한 줄 경로로 엮는다. unit은 봉우리 높이의 기준(판 좌표) */
export function drawTerrain(project: (p: LngLat) => LngLat | null, land: GeoPermissibleObjects, unit: number): TerrainPaths {
  const out: TerrainPaths = { peaks: '', shade: '', dunes: '', trees: '' }
  const peaks: { x: number; y: number; h: number; w: number }[] = []
  for (const [ri, range] of RANGES.entries()) {
    for (let s = 1; s < range.line.length; s++) {
      const [a, b] = [range.line[s - 1], range.line[s]]
      const steps = Math.max(1, Math.round(Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / (1.9 * range.size)))
      for (let i = 0; i < steps; i++) {
        const key = `peak-${ri}-${s}-${i}`
        const f = (i + 0.5) / steps
        const p: LngLat = [a[0] + (b[0] - a[0]) * f + (unit01(`${key}x`) - 0.5) * 0.9, a[1] + (b[1] - a[1]) * f + (unit01(`${key}y`) - 0.5) * 1.1]
        const at = farFromTowns(p, CLEAR) ? project(p) : null
        if (!at) continue
        const h = unit * range.size * (0.8 + unit01(`${key}h`) * 0.5)
        peaks.push({ x: at[0], y: at[1], h, w: h * 0.78 })
      }
    }
  }
  // 앞산이 뒷산을 가리게 북쪽부터 그린다
  peaks.sort((a, b) => a.y - b.y)
  for (const { x, y, h, w } of peaks) {
    out.peaks += `M${n1(x - w)} ${n1(y)}L${n1(x - w * 0.42)} ${n1(y - h * 0.62)}L${n1(x - w * 0.24)} ${n1(y - h * 0.54)}L${n1(x)} ${n1(y - h)}L${n1(x + w * 0.4)} ${n1(y - h * 0.5)}L${n1(x + w)} ${n1(y)}`
    out.shade += `M${n1(x)} ${n1(y - h)}L${n1(x + w * 0.4)} ${n1(y - h * 0.5)}L${n1(x + w)} ${n1(y)}L${n1(x + w * 0.16)} ${n1(y)}L${n1(x - w * 0.06)} ${n1(y - h * 0.45)}Z`
  }
  for (const [pi, patch] of PATCHES.entries()) {
    for (let i = 0; i < patch.n; i++) {
      const angle = unit01(`patch-${pi}-${i}a`) * Math.PI * 2
      const reach = Math.sqrt(unit01(`patch-${pi}-${i}r`))
      const p: LngLat = [patch.at[0] + Math.cos(angle) * reach * patch.r[0], patch.at[1] + Math.sin(angle) * reach * patch.r[1]]
      const at = farFromTowns(p, CLEAR * 0.8) && geoContains(land as Parameters<typeof geoContains>[0], p) ? project(p) : null
      if (!at) continue
      const [x, y] = at
      const u = unit * (0.42 + unit01(`patch-${pi}-${i}s`) * 0.16)
      if (patch.kind === 'dune') out.dunes += `M${n1(x - u * 1.5)} ${n1(y)}q${n1(u * 0.8)} ${n1(-u * 0.9)} ${n1(u * 1.5)} 0q${n1(u * 0.6)} ${n1(-u * 0.6)} ${n1(u * 1.3)} 0`
      else if (patch.kind === 'pine') out.trees += `M${n1(x)} ${n1(y - u * 1.5)}l${n1(u * 0.55)} ${n1(u * 1.2)}h${n1(-u * 1.1)}ZM${n1(x)} ${n1(y - u * 0.3)}v${n1(u * 0.35)}`
      else out.trees += `M${n1(x - u * 0.6)} ${n1(y - u * 0.5)}a${n1(u * 0.6)} ${n1(u * 0.6)} 0 1 1 ${n1(u * 1.2)} 0ZM${n1(x)} ${n1(y - u * 0.5)}v${n1(u * 0.5)}`
    }
  }
  return out
}
