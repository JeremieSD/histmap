import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { activeProvinces, validateTable } from '../../scripts/historical-provinces/table.mjs'

// The tables of all states (Rome has its own test too). These tests read the tables only; the build report shows how the
// provinces lie on the land of a snapshot.
const dir = new URL('../../scripts/historical-provinces/states/', import.meta.url)
const tables = Object.fromEntries(readdirSync(dir).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]))
const namesIn = (table, year) => activeProvinces(tables[table], year).map((p) => p.name)

describe('the tables of the historical provinces', () => {
  it.each(Object.keys(tables))('%s is valid', (id) => {
    expect(validateTable(tables[id])).toEqual([])
  })

  it('no name stands twice in a year for the same kind of place, but for the two Liangzhou of the Jin', () => {
    for (const [id, table] of Object.entries(tables)) {
      const years = [...new Set(table.provinces.flatMap((p) => [p.from, p.to - 1]))]
      for (const year of years) {
        const names = namesIn(id, year)
        const twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))]
        if (id !== 'rome') expect(twice.filter((n) => n !== 'Liangzhou'), `${id} ${year}`).toEqual([])
      }
    }
  })

  it('the Holy Roman Empire has its duchies, and its ten circles from 1512 to 1806', () => {
    expect(namesIn('holy-roman-empire', 1000)).toEqual(expect.arrayContaining(['Saxony', 'Franconia', 'Swabia', 'Bavaria', 'Upper Lotharingia']))
    const circles = namesIn('holy-roman-empire', 1600).filter((n) => n.endsWith('Circle'))
    expect(circles).toHaveLength(10)
    expect(namesIn('holy-roman-empire', 1806)).toEqual([])
  })

  it('the Ottoman Empire has eyalets up to 1864 and then vilayets', () => {
    expect(namesIn('ottoman-empire', 1600)).toEqual(expect.arrayContaining(['Rumelia', 'Anatolia', 'Buda', 'Egypt', 'Damascus', 'Baghdad', 'Tunis']))
    expect(namesIn('ottoman-empire', 1900)).toEqual(expect.arrayContaining(['Aydin', 'Beirut', 'Kosovo', 'Hejaz', 'Tripolitania']))
    expect(namesIn('ottoman-empire', 1900)).not.toContain('Rumelia')
    expect(namesIn('ottoman-empire', 1920)).toEqual([])
  })

  it('China has the provinces of each dynasty', () => {
    expect(namesIn('china', 100)).toHaveLength(14) // 13 provinces and the Western Regions
    expect(namesIn('china', 700)).toHaveLength(10)
    expect(namesIn('china', 750)).toHaveLength(15)
    expect(namesIn('china', 1100)).toEqual(expect.arrayContaining(['Hedong', 'Fujian', 'Chengdu', 'Jiangnan East']))
    expect(namesIn('china', 1330)).toEqual(expect.arrayContaining(['Zhongshu', 'Huguang', 'Lingbei']))
    expect(namesIn('china', 1600)).toHaveLength(16) // 13 provinces, the two capital regions and Liaodong
    expect(namesIn('china', 1850)).toEqual(expect.arrayContaining(['Zhili', 'Hunan', 'Sichuan', 'Xinjiang', 'Tibet', 'Outer Mongolia']))
  })
})
