import type { Design, Model } from './model'

// Pair ownership is independent of which intersecting prism generated a face.
// Resolve colors here so changing a swatch does not require another boolean.
export function paint(m: Model, d: Design) {
  const colors = [...d.colors]
  const names = ['Front', 'Side', 'Base']
  const pairs = m.pairIds.map((id, i) => {
    const edit = d.letters[id]
    return (['front', 'side'] as const).map((field, k) => {
      const color = edit?.[field]
      if (!color || color === d.colors[k]) return k
      names.push(names[k] + '_' + (i + 1))
      return colors.push(color) - 1
    })
  })
  let support = 2
  if (d.supportColor && d.supportColor !== colors[2] && m.facePosts.some(Boolean)) {
    support = colors.push(d.supportColor) - 1
    names.push('Supports')
  }
  const materials =
    colors.length === 3
      ? m.materials
      : m.materials.map((k, i) =>
          m.facePosts[i] ? support : k < 2 && m.facePairs[i] ? pairs[m.facePairs[i] - 1][k] : k,
        )
  if (d.accentColor && m.accents.length) {
    const accented = materials === m.materials ? materials.slice() : materials
    const index = colors.push(d.accentColor) - 1
    names.push('Inlay')
    for (const [a, b] of m.accents) accented.fill(index, a, b)
    return { colors, names, materials: accented }
  }
  return { colors, names, materials }
}
