import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { activeProvinces, validateTable } from '../../scripts/historical-provinces/table.mjs'

// The Rome table (plan J, tasks 5 and 6). These tests read the table only: a name that is active in a year can still
// have no cell in a snapshot where the border data does not give its land to Rome (the build report shows that).
const table = JSON.parse(readFileSync(new URL('../../scripts/historical-provinces/states/rome.json', import.meta.url), 'utf8'))

const namesIn = (year) => activeProvinces(table, year).map((p) => p.name)

describe('the Rome table', () => {
  it('the Rome table is valid', () => {
    expect(validateTable(table)).toEqual([])
  })

  it("117 has the provinces of Trajan's empire", () => {
    const names = namesIn(117)
    for (const name of [
      'Aegyptus', 'Africa', 'Asia', 'Achaia', 'Macedonia', 'Thracia', 'Moesia Inferior', 'Moesia Superior', 'Dacia',
      'Pannonia Superior', 'Pannonia Inferior', 'Dalmatia', 'Noricum', 'Raetia', 'Germania Superior', 'Germania Inferior',
      'Belgica', 'Lugdunensis', 'Aquitania', 'Narbonensis', 'Britannia', 'Tarraconensis', 'Lusitania', 'Baetica',
      'Mauretania Tingitana', 'Mauretania Caesariensis', 'Sicilia', 'Sardinia', 'Corsica', 'Creta et Cyrenaica', 'Cyprus',
      'Cilicia', 'Lycia et Pamphylia', 'Galatia', 'Cappadocia', 'Bithynia et Pontus', 'Syria', 'Iudaea', 'Arabia',
      'Armenia', 'Assyria', 'Epirus', 'Latium et Campania',
    ]) {
      expect(names, name).toContain(name)
    }
    // Dacia is one province from 106 to 118; Hadrian split it
    expect(names.filter((n) => n.startsWith('Dacia'))).toEqual(['Dacia'])
    // Augustus divided Sardinia et Corsica in AD 6 (ruling of task 5)
    expect(names).not.toContain('Sardinia et Corsica')
  })

  it("-62 has the republic's provinces", () => {
    const names = namesIn(-62)
    for (const name of [
      'Sicilia', 'Sardinia et Corsica', 'Hispania Citerior', 'Hispania Ulterior', 'Macedonia', 'Africa', 'Asia', 'Cilicia',
      'Syria', 'Gallia Cisalpina', 'Italia',
    ]) {
      expect(names, name).toContain(name)
    }
  })

  it('200 has the Severan east', () => {
    const names = namesIn(200)
    for (const name of ['Syria Coele', 'Syria Phoenice', 'Mesopotamia']) expect(names, name).toContain(name)
    for (const name of ['Osrhoene', 'Armenia', 'Assyria']) expect(names, name).not.toContain(name)
  })

  it('224 has the later Severan splits', () => {
    const names = namesIn(224)
    for (const name of ['Britannia Superior', 'Britannia Inferior', 'Numidia', 'Osrhoene']) expect(names, name).toContain(name)
    expect(names).not.toContain('Britannia')
  })

  it('Italy is Italia before 7 BCE and the eleven regiones after it', () => {
    const regiones = [
      'Latium et Campania', 'Apulia et Calabria', 'Lucania et Bruttii', 'Samnium', 'Picenum', 'Umbria', 'Etruria', 'Aemilia',
      'Liguria', 'Venetia et Histria', 'Transpadana',
    ]
    expect(namesIn(-7)).toContain('Italia')
    for (const name of regiones) expect(namesIn(-7), name).not.toContain(name)
    expect(namesIn(-6)).not.toContain('Italia')
    for (const year of [-6, 117, 291]) for (const name of regiones) expect(namesIn(year), `${name} ${year}`).toContain(name)
  })

  it('no two active provinces share a name in a year', () => {
    const repeats = []
    for (let year = -240; year <= 700; year++) {
      const names = namesIn(year)
      const twice = names.filter((name, i) => names.indexOf(name) !== i)
      if (twice.length > 0) repeats.push(`${year}: ${[...new Set(twice)].join(', ')}`)
    }
    expect(repeats).toEqual([])
  })
})
