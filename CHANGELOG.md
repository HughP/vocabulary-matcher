# Changes

## 1.19.0 (2026-12-28)

- A high-contrast setting, in the footer. It comes on by itself if the computer asks for more contrast.

## 1.18.2 (2026-12-28)

- The footer and README link to the project on GitHub, which now has a form for reporting problems.

## 1.18.1 (2026-12-28)

- The start page has one **Open files** button instead of two. The one at the top appears once lists are open.

## 1.18.0 (2026-12-28)

- MARC 21 and MADS/RDF files keep what kind of heading each one is, such as a person, organization, or place. Before, all were saved as topics. MARC headings also keep their subfields.
- The README has a guide for librarians, and `CONTRIBUTING.md` explains how to help.
- Clearer wording about keeping your work safe.
- The README has pictures and an animation, and `pictures.js` remakes them.
- `examples/Examplish.fwdata` is a small dictionary of an invented language, for trying the FLEx features.

## 1.17.2 (2026-12-28)

- Clearer wording about saving, and about what links in a new FLEx backup mean.

## 1.17.1 (2026-12-28)

- The messages at the top and in the footer about where your work is saved say the same thing, and both open an explanation.

## 1.17.0 (2026-12-28)

- FLEx meanings are called glosses, not translations, everywhere on the page.
- The README describes the project and its features, and explains how to translate the page and where your work is kept.

## 1.16.0 (2026-12-28)

- A FLEx project can have several gloss languages. Each has its own view and links.
- **Lists and settings** can change the gloss languages of a project that is open.
- The sentence beside the views is clearer.

## 1.15.1 (2026-12-28)

- The language buttons look like those in the Matches row.

## 1.15.0 (2026-12-28)

- The page works in English and German, and reads its texts from .po files in `locale`. A visitor can open a .po file to add or correct a language.
- The link to another language's answers says what it shows, such as "Show the English links".
- FLEx words are shown in the Charis font, which is inside the page.
- Searching finds accented letters however they are stored. Without accents typed, it finds words with or without them.
- The controls at the top are in named bands, one for each kind.
- "Looked at" is now "reviewed". The panel with the answers is light brown again, and the footer is blue.

## 1.14.0 (2026-12-28)

- Each window has one blue button, the main one.
- Several terms can be chosen with the keyboard, letter keys can be turned off, and the focus is no longer lost after an answer.
- Screen readers hear each term's place, match, and language. Boxes have darker edges.

## 1.13.0 (2026-12-28)

- New colors: a pale blue background with white panels and blue buttons, and a matching dark version.

## 1.12.0 (2026-12-28)

- The FLEx backup you open is kept in the browser with your work, so you can save a new copy after reloading the page without choosing it again.

## 1.11.0 (2026-12-28)

- Matches between a FLEx project and another list are kept separately for each language, as links within a project are. Matches made earlier go to the translation language.
- Saved matches, and the text put into a FLEx backup, say which language each one holds in.
- Fixes a mistake in 1.10.0 and 1.10.1: selecting one term against several showed no buttons.

## 1.10.1 (2026-12-28)

- An Undo button is always beside "Not linked" and "Not the same". After an answer moves you on, it takes back that last answer.

## 1.10.0 (2026-12-28)

- A FLEx project can be on both sides, to link its senses to each other with the project's own lexical relations, or with new ones you define.
- Keeps separate links for the headwords' language and the translation language, because languages group meanings differently. Proposals are made only in the translation language.
- Saves a new copy of a FLEx backup with the links in it. The file you opened is not changed.
- Shows the names of a FLEx project's languages in place of their codes.
- The list of files that can be opened begins with FLEx backups.

## 1.9.0 (2026-12-28)

- Opens FLEx projects: backups (`.fwbackup`) and project files (`.fwdata`). You choose the headword and translation languages, and each sense becomes a term. The translation shows beside the headword.
- Saved lists mark names and definitions with their language, where it is known.

## 1.8.0 (2026-12-28)

- A guide to which files can be opened, by what you have and how the file name ends, with a sample list for making your own in a spreadsheet. It is on the start page and under "Open files".

## 1.7.0 (2026-12-28)

- A footer below the key gives the version, its date, the copyright, and the license.
- On a small screen the page scrolls, so the lists keep their room.

## 1.6.1 (2026-12-28)

- **A to Z** now sorts both lists. The earlier order, where the right list follows the left, is **Matches side by side**.
- On the right, the number of matches comes after the name.
- Scrolling follows the most matches that do not cross, not the first one met.

## 1.6.0 (2026-12-28)

- A score for every pair, from names, definitions, links, and broader terms, with its reasons.
- **Review** can go by score, and **Propose likely matches by score** finds more pairs.
- The key says "Selected" instead of "Chosen".

## 1.5.2 (2026-12-28)

- "Confirmed" and "Matched by hand" are now "User confirmed" and "User matched".

## 1.5.1 (2026-12-28)

- Fixed: **Right broader** on a single pair failed. Where both lists used the same identifiers, it could save the wrong pair.

## 1.5.0 (2026-12-28)

- **Versions**: save a named copy of the matches and go back to it. What was there is saved first.

## 1.4.0 (2026-12-28)

- A disagreement can be marked as looked at. Its flag changes, and it moves to its own filter.
- A key at the bottom of the page says what the lines, dots, and flags mean.

## 1.3.1 (2026-12-28)

- The animals example has a disagreement to look at: ponies are under horses in one list and apart from them in the other.

## 1.3.0 (2026-12-28)

- Implied links: what follows from a "same" match and each list's own broader terms, shown as gray dotted lines for the chosen terms.
- **Hide terms under a match**.
- **Disagreements**: a flag and a diagram where the two lists place matched terms differently.

## 1.2.0 (2026-12-28)

- The breeds and cars in the examples have Wikidata addresses and links to Wikipedia in English, French, German, and Spanish.
- Links to Wikipedia are read from and saved to SKOS, OWL, and CSV lists.
- "Volvo 240" is now "Volvo 200 Series", and "Fiat 500" is the 1957 car, to match Wikidata's items.

## 1.1.0 (2026-12-28)

- Two more examples: animals and breeds, and cars and models. **Lists and settings** can add an example to work already open.

## 1.0.0 (2026-12-28)

First version for other people. It began as a page for matching linguistics vocabularies on one computer.

- One web page with no server, which keeps its work in the browser.
- Opens and saves SKOS, SSSOM, OWL, the Alignment format, MADS/RDF, MARC 21 authorities, ISO 25964, and CSV.
- Close and related matches, besides same, broader, narrower, and groups.
