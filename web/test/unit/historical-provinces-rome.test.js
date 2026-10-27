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

  it('the QIDs that the review checked on Wikidata', () => {
    const qid = (id) => table.provinces.find((p) => p.id === id)?.qid
    expect(qid('aemilia')).toBe('Q1237690') // Regio VIII Aemilia; the OHM tag Q123769 is a person
    expect(qid('transpadana')).toBe('Q651732')
    expect(qid('gallia-comata')).toBe('Q1143159')
    expect(qid('dacia-aureliana')).toBe('Q1223485')
    expect(qid('moesia')).toBe('Q199499')
  })

  it('the Vallis Poenina is Raetia\'s until the Alpes Graiae et Poeninae, and Syrmia has a seed of Pannonia Inferior', () => {
    const ALPES = 2849415 // OHM Alpes Graiae et Poeninae
    const named = (year, name) => activeProvinces(table, year).find((p) => p.name === name)
    expect(named(0, 'Raetia').ohm).toContain(ALPES)
    expect(named(117, 'Raetia').ohm).not.toContain(ALPES)
    expect(named(117, 'Alpes Graiae et Poeninae').ohm).toEqual([ALPES])
    expect(named(127, 'Pannonia Inferior').seeds).toContainEqual([19.61, 44.97]) // Sirmium
  })

  it('400 has the late provinces', () => {
    const names = namesIn(400)
    for (const name of [
      'Thebais', 'Augustamnica', 'Arcadia', 'Libya Superior', 'Hellespontus', 'Lydia', 'Caria', 'Pisidia', 'Lycaonia',
      'Isauria', 'Paphlagonia', 'Honorias', 'Armenia Prima', 'Europa', 'Rhodope', 'Haemimontus', 'Scythia', 'Dardania',
      'Praevalitana', 'Thessalia', 'Epirus Vetus', 'Epirus Nova', 'Pannonia Valeria', 'Savia', 'Noricum Ripense',
      'Raetia Prima', 'Maxima Sequanorum', 'Lugdunensis Prima', 'Belgica Prima', 'Germania Prima', 'Viennensis',
      'Narbonensis Prima', 'Novempopulana', 'Carthaginiensis', 'Gallaecia', 'Tuscia et Umbria', 'Byzacena', 'Tripolitania',
      'Numidia', 'Mauretania Sitifensis', 'Maxima Caesariensis',
    ]) {
      expect(names, name).toContain(name)
    }
  })

  it('490 keeps Italy and Dalmatia', () => {
    const names = namesIn(490)
    for (const name of ['Tuscia et Umbria', 'Campania', 'Sicilia', 'Dalmatia']) expect(names, name).toContain(name)
    for (const name of ['Baetica', 'Viennensis', 'Lugdunensis Prima', 'Maxima Caesariensis']) expect(names, name).not.toContain(name)
  })

  it('500 has the East', () => {
    const names = namesIn(500)
    for (const name of ['Thebais', 'Lydia', 'Europa']) expect(names, name).toContain(name)
    expect(names).not.toContain('Viennensis')
  })

  it('600 has the reconquests', () => {
    const names = namesIn(600)
    for (const name of ['Byzacena', 'Tripolitania', 'Spania', 'Sicilia']) expect(names, name).toContain(name)
    expect(names).not.toContain('Viennensis')
  })

  it('a late province runs through the years of foreign rule, and the late set ends with its loss', () => {
    // the example of the design: Byzacena is one entry from 293 to 698, through the Vandal kingdom (439 to 533)
    expect(table.provinces.filter((p) => p.name === 'Byzacena').map((p) => [p.from, p.to])).toEqual([[293, 698]])
    // the provinces of Italy run through the Ostrogoths, those of Africa through the Vandals
    for (const name of ['Campania', 'Tuscia et Umbria', 'Sicilia', 'Africa', 'Numidia']) expect(namesIn(520), name).toContain(name)
    // Roman rule in Britain ended about 410
    expect(namesIn(409)).toContain('Maxima Caesariensis')
    expect(namesIn(410)).not.toContain('Maxima Caesariensis')
    // from the 640s only Africa, its islands and Sicily (to its theme) keep their provinces
    expect(namesIn(647).sort()).toEqual(['Africa', 'Byzacena', 'Corsica', 'Mauretania Prima', 'Mauretania Tingitana', 'Numidia', 'Sardinia', 'Sicilia'])
  })

  it('the first late set has the names of the Verona list, the later sets the names of their sources', () => {
    const verona = ['Pannonia Superior', 'Pannonia Inferior', 'Moesia Superior', 'Moesia Inferior', 'Sequania', 'Dacia']
    const notitia = ['Pannonia Prima', 'Pannonia Secunda', 'Moesia Prima', 'Moesia Secunda', 'Maxima Sequanorum', 'Dacia Mediterranea']
    for (const year of [299, 347, 373]) {
      for (const name of verona) expect(namesIn(year), `${name} ${year}`).toContain(name)
      for (const name of notitia) expect(namesIn(year), `${name} ${year}`).not.toContain(name)
    }
    for (const name of notitia) expect(namesIn(400), name).toContain(name)
    for (const name of verona) expect(namesIn(400), name).not.toContain(name)
    // the Notitia names of about 400, then the names of the 5th and 6th centuries (Hierocles, about 527)
    for (const name of ['Macedonia', 'Macedonia Salutaris', 'Palaestina Salutaris']) expect(namesIn(400), name).toContain(name)
    expect(namesIn(417)).toContain('Palaestina Tertia')
    expect(namesIn(417)).not.toContain('Palaestina Salutaris')
    for (const name of ['Macedonia Prima', 'Macedonia Secunda', 'Palaestina Tertia', 'Syria Prima', 'Syria Secunda']) {
      expect(namesIn(546), name).toContain(name)
    }
    for (const name of ['Macedonia', 'Macedonia Salutaris', 'Syria Salutaris']) expect(namesIn(546), name).not.toContain(name)
    // a rename keeps the QID of the unit
    const qidOf = (name, year) => activeProvinces(table, year).find((p) => p.name === name).qid
    expect(qidOf('Moesia Superior', 373)).toBe(qidOf('Moesia Prima', 400))
    expect(qidOf('Syria Salutaris', 500)).toBe(qidOf('Syria Secunda', 546))
  })

  it('no province from 700', () => {
    for (let year = 700; year <= 1500; year++) expect(namesIn(year), String(year)).toEqual([])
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
