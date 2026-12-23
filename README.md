# The work files of the country pages

The branch of the folder `web/briefings-work/` of [histmap](https://github.com/JeremieSD/histmap). The site does not use it. It is for the
person or the AI agent that brings the country pages up to date by
[scripts/briefings/UPDATING.md](https://github.com/JeremieSD/histmap/blob/master/web/scripts/briefings/UPDATING.md): with these files one can
see what is new in a source since a page was written, and check each statement again.

| Folder | What it has |
|---|---|
| `written/dossiers/`, `written/dossiers-long/` | the source texts of each page as they were when the page was written, and their list (`*.sources.json`: title, address, date) |
| `written/verify/`, `verify/` | for each statement about an armed group: the words of the source that prove it |
| `groups/dossiers/`, `groups/drafts/` | the same for the pages of the armed groups |
| `history/drafts/`, `states/drafts/` | the texts of the histories and of the old states, with the quotes that prove them |

## Whose texts these are

- Texts of the **English Wikipedia**: by its editors, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), shortened. The
  address in `*.sources.json` is the exact version (`oldid`), and its history names the authors.
- Figures of [Our World in Data](https://ourworldindata.org), the World Bank ([data.worldbank.org](https://data.worldbank.org)), the ILO
  ([ILOSTAT](https://ilostat.ilo.org)) and the OECD ([Data Explorer](https://data-explorer.oecd.org)): CC BY 4.0.
- Texts of other sites are not here: `written/` has only a short hash of each sentence, and the proofs have only short quotes.
- The rest is written by an AI model (Claude) and is available under CC BY-SA 4.0.
