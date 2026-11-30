/**
 * Gera as artes SVG dos NFTs e avatares a partir de uma semente fixa.
 * Saída versionada em public/assets — a execução local não depende de rede.
 * Uso: node scripts/generate-assets.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const NFT_COUNT = 48
const ARTIST_COUNT = 12

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PALETTES = [
  ['#A259FF', '#377DF7', '#2B2B2B'],
  ['#FF6250', '#FFC24B', '#3B3B3B'],
  ['#00AC4F', '#A259FF', '#1E1E2E'],
  ['#FF4FA3', '#6A5BFF', '#202030'],
  ['#2EC5CE', '#F7D046', '#24243A'],
  ['#FF8A3D', '#B04BFF', '#1C1C28'],
]

function art(seed, variant = 0) {
  const r = mulberry32(seed * 97 + variant * 13)
  const [a, b, bg] = PALETTES[Math.floor(r() * PALETTES.length)]
  const shapes = []
  const n = 5 + Math.floor(r() * 6)
  for (let i = 0; i < n; i++) {
    const cx = Math.round(r() * 400), cy = Math.round(r() * 400)
    const s = Math.round(40 + r() * 160)
    const fill = r() > 0.5 ? 'url(#g)' : r() > 0.5 ? a : b
    const op = (0.35 + r() * 0.6).toFixed(2)
    const kind = Math.floor(r() * 3)
    if (kind === 0) shapes.push(`<circle cx="${cx}" cy="${cy}" r="${s / 2}" fill="${fill}" opacity="${op}"/>`)
    else if (kind === 1) shapes.push(`<rect x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}" rx="${Math.round(r() * 30)}" fill="${fill}" opacity="${op}" transform="rotate(${Math.round(r() * 90)} ${cx} ${cy})"/>`)
    else shapes.push(`<polygon points="${cx},${cy - s / 2} ${cx + s / 2},${cy + s / 2} ${cx - s / 2},${cy + s / 2}" fill="${fill}" opacity="${op}"/>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="${bg}"/>${shapes.join('')}</svg>`
}

function avatar(seed) {
  const r = mulberry32(seed * 7919)
  const [a, b] = PALETTES[Math.floor(r() * PALETTES.length)]
  const cells = []
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if (r() > 0.5) {
        cells.push(`<rect x="${x * 16 + 4}" y="${y * 16 + 4}" width="16" height="16" fill="${a}"/>`)
        if (x < 2) cells.push(`<rect x="${(4 - x) * 16 + 4}" y="${y * 16 + 4}" width="16" height="16" fill="${a}"/>`)
      }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" width="88" height="88"><rect width="88" height="88" fill="${b}"/>${cells.join('')}</svg>`
}

mkdirSync('public/assets/nfts', { recursive: true })
mkdirSync('public/assets/artists', { recursive: true })
for (let i = 1; i <= NFT_COUNT; i++) {
  const id = String(i).padStart(3, '0')
  for (let v = 0; v < 3; v++) writeFileSync(`public/assets/nfts/nft-${id}-${v}.svg`, art(i, v))
}
for (let i = 1; i <= ARTIST_COUNT; i++) writeFileSync(`public/assets/artists/artist-${String(i).padStart(2, '0')}.svg`, avatar(i))
// Arte do hero (estática, parte do layout da página inicial).
writeFileSync('public/assets/hero.svg', art(777, 0).replace('viewBox="0 0 400 400" width="400" height="400"', 'viewBox="0 0 400 400" width="600" height="600"'))
console.log(`Gerados ${NFT_COUNT * 3} SVGs de NFT e ${ARTIST_COUNT} avatares.`)
