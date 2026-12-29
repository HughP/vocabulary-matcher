# Vocabulary Matcher

**Version 1.19.0.** MIT license, Copyright 2026 Hugh Paterson III. Source code and downloads: [github.com/HughP/vocabulary-matcher](https://github.com/HughP/vocabulary-matcher).

Vocabulary Matcher is a web page for working out which terms in one vocabulary mean the same as terms in another, and for linking the senses of a dictionary to each other. It shows two lists side by side, draws a line for each match, and lets you say which are right.

![Two lists of animals side by side, joined by colored lines. Dairy cattle, on the left, is selected, with brown lines to the breeds Holstein Friesian and Jersey on the right. A panel below describes the three terms and says that Dairy cattle is broader than each breed.](images/matching.png)

## About the Project

Libraries, archives, and researchers describe the same things with different lists of terms: subject headings, thesauri, glossaries, ontologies. To search across collections, someone has to say how the terms of one list relate to those of another. This work is called **vocabulary alignment**, or mapping. Computers can suggest matches, but a person has to decide, and the decisions need to be saved in a form that other programs can read.

Dictionary makers have a similar task inside one language: saying which senses are synonyms, which are broader, and which are parts of others. They face one more problem. Glosses in English or another language bring that language's way of sorting the world with them, and it may not be how speakers of the language sort it. Vocabulary Matcher keeps the two apart.

**It is for** librarians, terminologists, linguists, and lexicographers, including those who use FieldWorks Language Explorer (FLEx).

**It aims to:**

- **Leave decisions to people.** The page suggests; nothing counts as a match until a person says so.
- **Use standard formats,** so the work is not locked into this program.
- **Keep data private.** Files are read by the page and never sent anywhere. The page's own security policy blocks every connection.
- **Need no installation.** The whole program is one file, `vocabulary-matcher.html`, which also works without the internet.
- **Work in many languages,** both in the lists it opens and in its own buttons and messages.

It does not edit vocabularies, and it uses no AI to suggest matches.

**Start here:** [For Librarians](#for-librarians) | [For linguists and dictionary makers](#flex-projects) | [Everyone](#use-it)

## Features

| Feature | What it does | More |
|---|---|---|
| **Side-by-side matching** | Draws a line for each match, with a color or pattern for each kind | [Use It](#use-it) |
| **Kinds of match** | Same, close, related, broader, narrower, not the same, and one term matched to several | [Use It](#use-it) |
| **Suggestions** | Proposes terms that share a name, or likely matches by a score with its reasons | [The Score](#the-score) |
| **Library authority files** | Opens and saves MARC 21 and MADS/RDF, and keeps what kind of heading each one is | [For Librarians](#for-librarians) |
| **FLEx dictionaries** | Opens a FLEx backup and links its senses with the project's own lexical relations, or new ones you define | [FLEx Projects](#flex-projects) |
| **A view for each language** | Keeps the links that hold in the language itself apart from those that hold for its glosses, in one or more gloss languages | [One Set of Links for Each Language](#one-set-of-links-for-each-language) |
| **New FLEx backups** | Saves your links in a new copy of the backup | [Saving a New Backup for FLEx](#saving-a-new-backup-for-flex) |
| **Implied links** | Works out what follows from your matches, so you need not add it by hand | [Implied Links and Disagreements](#implied-links-and-disagreements) |
| **Disagreements** | Flags matches where the two lists are arranged differently | [Implied Links and Disagreements](#implied-links-and-disagreements) |
| **Arranging and hiding** | Sorts the lists, sets the order of review, and hides finished or covered terms | [Arranging the Lists](#arranging-the-lists) |
| **Undo and versions** | Takes back up to 50 answers, and saves named versions to go back to | [Versions, Undo, and the Back Button](#versions-undo-and-the-back-button) |
| **Automatic saving** | Keeps your work in the browser between visits. Save a file as well, because a browser can erase it | [Where Your Work Is Kept](#where-your-work-is-kept) |
| **File formats** | FLEx backups, SKOS, SSSOM, OWL, MADS/RDF, MARC 21, ISO 25964, the Alignment format, and CSV | [Supported File Formats](#supported-file-formats) |
| **Letters and accents** | Has SIL's Charis font built in, and finds accented words however they are typed | [Letters and Accents](#letters-and-accents) |
| **Accessibility** | Works by keyboard, tells screen readers the state of each term, has light and dark colors that are checked for contrast, and has a high-contrast setting. It has not yet been tested with a screen reader | [Use It](#use-it) |
| **English and German** | Changes language at the top of the page, and anyone can add another | [Translate the Page](#translate-the-page) |

## Use It

1. Open `vocabulary-matcher.html` in a browser.
2. Choose **Open files**, or drop files on the page. Open two lists of terms, and any file of matches you already have, in any order. To practice first, choose one of the examples: animals and breeds, cars and models, or musical instruments. **Lists and settings** can add another later.
3. Choose **Propose terms that share a name** if you have no matches yet, then **Propose likely matches by score** for more.
4. Press `J` to go to each proposal, and answer it.
5. Choose **Save**. Until you do, your work is only in this browser: see [Where Your Work Is Kept](#where-your-work-is-kept).

![Animation of the steps. J selects the suggestion that Cat is the same as Cats. Y confirms it, its line turns green, and Dog and Dogs come up next. Then Dairy cattle is selected on the left, Holstein Friesian and Jersey on the right, and Broader than each joins them with brown lines.](images/matching.gif)

*The animation plays a few times and stops. Reload this page to see it again.*

| Key | Answer |
|---|---|
| `Y` | Same concept |
| `C` / `R` | Close / Related |
| `N` | Not the same |
| `>` / `<` | The left / right term is broader |
| `U` | Undo this answer, or the last one you gave |
| `J` | Next to review |

Shift-click to choose several terms on one side. Then `>` or `<` says the one term is broader or narrower than each of them, `E` says it is exactly these together, and `B` says it is all of them combined.

**With a keyboard,** Tab moves between the lists and buttons. In a list, the arrow keys, Page Up, Page Down, Home, and End select a term. To choose several, hold Shift with those keys to move without selecting, and press Space on each term you want. **Turn off letter keys**, in the footer, stops single letters from answering, for people who use dictation or a screen reader. **Turn on high contrast**, beside it, gives black on white (or white on black in dark mode), with full borders and thicker lines. It comes on by itself if your computer asks for more contrast.

## Where Your Work Is Kept

**Your work is saved only in the browser you are using—on this computer—until you save a file.** The page saves it there by itself and says "Saved only in this browser" at the top. Select those words, or the same message at the bottom, to read this explanation on the page. That covers your lists, matches, answers, versions, and any FLEx backup you opened. You can close the page and carry on later.

This may be the only copy of your work, and a browser is not a permanent place for it:

- **It can be erased.** Clearing the browser's site data deletes it, and Safari may delete it after about a week without a visit. Work done in a private window is lost when you close the window.
- **It doesn't follow you.** Work done in one browser does not appear in another, or on another computer.
- **It belongs to one web address.** Work done on a copy of the page at one address does not appear on a copy at another address, even in the same browser.
- **Your files aren't updated.** Your answers are not in your FLEx project, or in any other file, until you save one.

**To keep your work safe,** choose **Save**, then **Whole project, to open here again**. Do this often. Keep the source file in a secure, backed-up location. Open derivative files here, with **Open files**, to continue your work, or to transfer your work to another browser or computer. Keep the source FLEx backup file as well: work done in the browser is not saved to the original FLEx project, and the whole-project file does not include the backup.

**If the message at the top turns red,** something was not saved, and both messages say what. Save the whole project before you close the page.

## Supported File Formats

The page finds out a file's format from what is in it. A short guide to which files work is on the start page, and under **Open files** once lists are open.

### Files You Can Open and Save

The names link to each format's own page.

| Format | Opens | Saves | What it is for |
|---|---|---|---|
| **[FLEx project](https://software.sil.org/fieldworks/)** | `.fwbackup`, `.fwdata` | `.fwbackup` | A dictionary from FieldWorks Language Explorer |
| **Table** | `.csv`, `.tsv` | `.csv` | A list or matches made in a spreadsheet, as [CSV](https://www.rfc-editor.org/info/rfc4180/) or with tabs |
| **[SKOS](https://www.w3.org/TR/skos-reference/)** | `.ttl`, `.nt`, `.rdf`, `.xml`, `.jsonld` | `.ttl`, `.rdf`, `.jsonld` | Thesauri and other vocabularies, and matches |
| **[OWL](https://www.w3.org/TR/owl2-overview/)** | `.ttl`, `.nt`, `.owl`, `.rdf`, `.jsonld` | `.ttl`, `.owl` | Ontologies, and matches |
| **[MADS/RDF](https://www.loc.gov/standards/mads/rdf/)** | `.ttl`, `.nt`, `.rdf`, `.xml`, `.jsonld` | `.rdf` | Library authority records as linked data |
| **[MARC 21 authorities](https://www.loc.gov/marc/authority/)** | `.mrc`, `.xml` | `.xml` | Library authority records, not records for books |
| **[ISO 25964-1](https://www.niso.org/schemas/iso25964)** | `.xml` | `.xml` | Thesauri |
| **[SSSOM](https://mapping-commons.github.io/sssom/)** | `.sssom.tsv`, `.tsv` | `.sssom.tsv` | Matches |
| **[Alignment format](https://moex.gitlabpages.inria.fr/alignapi/format.html)** | `.rdf`, `.xml` | `.rdf` | Matches |
| **Whole project** | `.json` | `.json` | All your work here, to open again later |

**Not supported:** Excel files (`.xlsx`), which must be saved as CSV first; Word and PDF files; EDOAL expressions; SSSOM's RDF and JSON forms; and saving binary MARC.

Translations of the page itself are `.po` files. See [Translate the Page](#translate-the-page).

### What Each Format Can Hold

| Format | Lists of terms | Matches | What a file of matches cannot hold |
|---|---|---|---|
| **SSSOM** (TSV) | – | Open, save | Nothing is lost, but see below about groups |
| **SKOS** (Turtle, RDF/XML, JSON-LD) | Open, save | Open, save | "Not the same", "both combined", who answered, and when. "Exactly these together" becomes narrower links |
| **OWL** (Turtle, RDF/XML) | Open, save | Open, save | "Not the same", who, and when |
| **Alignment format** (RDF/XML, level 0) | – | Open, save | Groups, "not the same", who, and when |
| **MADS/RDF** | Open, save | In the list's file | Related matches, groups, "not the same", who, and when |
| **MARC 21 authorities** | Open MARCXML or binary; save MARCXML | In the list's file | Groups, "not the same", who, and when |
| **ISO 25964-1** (XML) | Open, save | – | The published schema is for one thesaurus and has no place for matches to another |
| **FLEx project** (`.fwbackup`, `.fwdata`) | Open | Save, in a new copy | See [FLEx Projects](#flex-projects) |
| **CSV** or tab-separated | Open, save | Open, save | Nothing |
| **Project** (JSON) | Everything | Everything | Nothing |

The Save window says what a format will leave out before you save.

- **Groups in SSSOM** are written as a "composed entity expression", which SSSOM 1.1 allows without saying how to read it. Other programs may not understand those rows.
- **Matches from a file** arrive as proposals, unless the file says a person made or reviewed them (SSSOM and this program's CSV can). A file never changes an answer you gave.
- **Kinds of heading** (person, organization, place, topic, and so on) are kept in MARC 21, MADS/RDF, and projects. The other formats have no place for them, so a list that comes from one is saved as topics.
- **Terms without web addresses** get made-up ones that start with `urn:vocabulary-matcher:`. They work here, but are not permanent addresses.
- **Only names, other names, broader terms, definitions, notations, and addresses are kept** from a list. Notes, dates, related terms, and languages are not, so do not use this to convert a vocabulary you care about. When a file has names in several languages, English is shown.
- **Links to Wikipedia articles** are shown on a term's card. They are read from `foaf:page`, `foaf:isPrimaryTopicOf`, or `rdfs:seeAlso` in RDF files and from a `wikipedia` column in CSV, and are saved in SKOS, OWL, CSV, and projects. MADS/RDF, MARC 21, and ISO 25964 files leave them out.
- **CSV lists** need a heading row with `name` (or `label`, `term`). It also knows `id`, `other names`, `broader`, `definition`, `web address`, and `wikipedia`. Separate several values with `|`.
- **JSON-LD** must carry its context in the file, because nothing is fetched.

## For Librarians

Use Vocabulary Matcher when two lists of subjects or names have to work together, such as when you:

- match a local subject list to Library of Congress Subject Headings (LCSH) or another standard list
- join two thesauri after a merger or a move to a new system
- let one search cover collections that were described with different vocabularies
- check matches that another program or person made

### An Example

A library has its own list, with *Cookery*, *Bread*, *Sourdough*, and *Ships and boats*. It wants to match it to LCSH.

1. **Get both lists as files.** Export the local headings from your system as MARC authority records, or put them in a spreadsheet and save it as CSV. For LCSH, open only the part you need: the whole list is very large.
2. **Open both files,** and choose one for each side.
3. **Choose Propose terms that share a name.** It also compares *see* references. *Cookery* is proposed as the same as *Cooking*, because the LCSH record has *Cookery* as an earlier form.
4. **Press `J` to review** each proposal, and match the rest by hand. The next table shows how to choose.
5. **Choose Save.** Save the whole project to carry on later, and the matches in a format from the last table.

### Which Kind of Match?

| Choose | When | Example |
|---|---|---|
| **Same concept** | Either heading would bring together the same works | *Cookery* and *Cooking* |
| **Close** | They overlap enough to swap in some searches, but not all | *Country life* and *Farm life* |
| **Broader** or **narrower** | One covers everything in the other, and more | *Bread* is broader than *Sourdough* |
| **Exactly these together** | One heading is split in two or more in the other list | *Ships and boats* is *Ships* and *Boats* together |
| **Related** | A reader of one may want the other, but neither covers the other | *Bread* and *Bakeries* |
| **Not the same** | The names match, but the meanings do not | *Mercury* the planet and *Mercury* the metal |

If you are unsure between "same" and "close", choose "close". Other programs may treat "same" as permission to replace one heading with the other.

### How MARC Fields Are Used

| Field | On the page | When saved |
|---|---|---|
| **1XX** heading | The term | The same field and subfields it came with |
| **4XX** *see* reference | Another name | The 4XX field for that kind of heading, with all of its text in `$a` |
| **5XX** with `$w` `g` or `h` | Broader or narrower term | 5XX with `$w` `g` in the narrower record |
| **677, 678, 680** note | Definition | 680 |
| **7XX** with a web address in `$0` or `$1` | A match, to be reviewed | 7XX, with the address in `$0` and the kind of match in `$4` |

The page reads headings for people and families (100), organizations (110), meetings (111), titles (130), periods (148), topics (150), places (151), and genres (155), and saves each in the same field.

### Which Format to Save

| You want to | Save |
|---|---|
| Give the matches to a library system | **MARC 21** or **MADS/RDF**, from **One list of terms**, with its confirmed matches |
| Publish linked data | **SKOS** |
| Keep a full record of who decided what, and when | **SSSOM** |
| Look the matches over in a spreadsheet | **CSV** |
| Carry on later | **Whole project** |

### What to Know First

- **Do not load the MARC file over your authority records.** It holds only what the page keeps, so other notes, sources, and *see also* references would be lost. Use it to add the 7XX fields to your own records, and try it on a few first.
- **It is not a cataloging tool.** It does not change bibliographic records, connect to a library system, or look up headings online.
- **It has not been tried with a library system.** If you try one, please say how it went.
- **Large lists:** in a test, two made-up lists of 50,000 terms were read and compared in about a second. Showing lists that long on the page has not been tested.

## FLEx Projects

Open a backup from FieldWorks Language Explorer (`.fwbackup`), or the `.fwdata` file inside one. The page asks for the language of the **headword** and for one or more **gloss languages**, from those the project uses. Each sense then becomes a term, such as *ba₂ 1 ‘milk’*.

- **Headword:** the citation form, or else the lexeme form with its affix marks. A small number tells homographs apart, and a last number tells the senses of one entry apart.
- **Glosses:** each gloss language you tick has its own view and its own links. The list shows the glosses of the view you are in, and a term's card shows the others too. The definition is in the same language as the view.
- **Matching** uses the headword, the whole gloss, and each part of a gloss such as *bee/honey*.
- **Entries with no sense,** which are often variants, are left out, and the page says how many.
- **To add or remove a gloss language,** choose **Lists and settings → Gloss languages…**, or open the file again. Your links stay. If the project has more than one headword language, each one makes a list of its own.

The languages have the names the project gives them. You can change the headword language's name when you open the file. Saved lists mark each name with its language.

### Linking Senses to Each Other

A FLEx project can be on both sides, and opens that way when it is the only list. Select a sense on the left and one on the right, then say how they are related. The left stays selected, so one sense can have several links. The choices are the project's own lexical relations. **Define a new relation** adds another. **Lists and settings** can propose senses that share a gloss.

### One Set of Links for Each Language

Languages sort the world differently. In English a bat is not a bird, but a language that groups things by whether they fly can put the two together. So the page keeps separate links for the headwords' language and for each gloss language, and **Links as seen in** switches between them. The same two senses can have a different answer in each.

These two pictures show the same small dictionary of an invented language, Examplish, with glosses in English and French.

**As seen in Examplish,** *tólu* covers everything that flies: owls, bats, and butterflies.

![A dictionary on both sides, with Examplish selected beside Links as seen in. Brown lines join tólu, glossed bird, to sàpú, owl; vèki, bat; and nàpi, butterfly. The panel below shows the English and French glosses of tólu.](images/flex-own.png)

**As seen in English,** the bat goes with the mammals, and only the owl is under *bird*.

![The same dictionary with English selected. Brown lines join gadù, glossed mammal, to rúno, mouse, and vèki, bat. Others join tólu, bird, to sàpú, owl, and hémi, snake, to kòlu, river snake. A note says that the English concepts may not be related the same way in Examplish.](images/flex-gloss.png)

To try it, open `examples/Examplish.fwdata` from the download. It is only for this page: it is not a complete project, so FLEx itself cannot open it.

This holds for matches with another list too. A match may be right for the English gloss and wrong for the word itself, so **Matches as seen in** keeps the two apart. Only between two different FLEx projects is there just one set.

Proposals come from shared glosses, so they are made only in a gloss language: the one you are viewing. Nothing is proposed for the headwords' language: only someone who knows it can say.

FLEx's relations have no place for a language. So in a saved backup, links in the headwords' language use the project's own relations, such as Specific/Generic, and links in a gloss language get relations that name it, such as "Specific (English)" / "Generic (English)", and a description that says they are based on the glosses. New relations named for a gloss language are intended to indicate only relationships in that language.

For example, to put three kinds of snake under the general word because of their English glosses: choose **English**, type "snake" in both search boxes, select the general word on the left and the first kind on the right, Shift-click the other kinds, and press **Broader than each**.

A relation already in the project counts as the headwords' language unless its name ends with a gloss language in parentheses.

Relations already in the project are shown when it is opened. One between entries is shown at the first sense of each entry.

### Saving a New Backup for FLEx

Choose **Save**, then **A new FLEx backup, with my links in it**. The file you opened is never changed.

The backup is kept in the browser with your work, so you can save after closing or reloading the page. It is made from the backup **as you opened it**: if you have edited the project in FLEx since then, choose a newer backup in the same window, or those edits will be missing from the new copy. The backup is forgotten when you remove its list, clear everything, or open a whole project, and it is not part of a whole-project file.

**Everything in the source backup is in the new copy:** entries, examples, texts, settings, and any pictures or sound files the backup holds, including what this page does not show. The program copies it all and adds these:

- **Links between senses** as FLEx lexical relations. "Synonyms", "Compare", and "broader" become the relations Synonyms, Compare, and Specific/Generic.
- **New relations** that a link uses, in the project's Lexical Relations list.
- **Matches with other lists** as text in a new field of the sense, "Vocabulary Matches". Each says which language it holds in, as in "In English, same as Bird".

Links between entries are only added. One that you undo here stays in FLEx if it was there before. "Not linked" answers are left out, because FLEx has no place for them.

The way FLEx stores these was read from its source code. The new backups have not been tried in FLEx itself, so test your work: in FLEx, restore the new backup under another project name and check for new relationships.

## The Score

Every pair you select has a score from 0 to 100: how strong the evidence is that the two terms are the same concept. The reasons are under the buttons. It is worked out in the page by fixed rules, without AI.

| Evidence | Share | How |
|---|---:|---|
| **Names** | 66 | The same name counts most, then a shared other name, then similar words and spelling |
| **Definitions** | 20 | Words they share; rare words count more |
| **Broader terms** | 14 | Whether they are matched, or have the same name |
| **Links** | removes 70% of what is missing | Both have the same web address or Wikidata item |

Where a list gives no definition or broader term, that part gets 40% of its points.

- **It is not a probability,** and the shares were chosen by judgment, not learned from answers.
- **It cannot tell when one name has two meanings.** Such pairs score high, so read the definitions.
- **A low score is not proof of a wrong match.** Different names for one concept score low.

## Arranging the Lists

- **Matches** shows one kind at a time, such as only the proposals, and counts each kind.
- **Order** sorts the lists: A to Z on both sides, matches side by side (the right list follows the left), or by broader term.
- **Review** sets which proposal comes next when you press `J`: in list order, highest score first, or lowest first.
- **Hide finished pairs** hides the pairs you have confirmed, matched, or grouped.
- **Hide narrower terms** hides terms you have put under a broader term in the other list.
- **Hide terms under a match** hides terms that a match already covers. See [Implied Links and Disagreements](#implied-links-and-disagreements).
- **The search boxes** show only the terms with those letters in a name.

## Translate the Page

The page is in English and German. It starts in the browser's language if it can, and **Language** at the top changes it.

You can add a language, or correct one, without knowing how to program. The German is a first draft made with Claude, so a check by a native speaker would be a real help.

This section is about the words of the page itself: its buttons, labels, and messages. It does not translate your lists.

### What You Need

- A browser with Vocabulary Matcher open.
- A program for `.po` files, the usual format for translating software. [Poedit](https://poedit.net) is a free one. A plain text editor works too.
- Time for about 500 short texts. You need not do them all at once: texts you have not reached stay in English.

### Add a Language

1. **Get the text.** On the page, choose **Lists and settings**, then **Save the text to translate**. This saves `vocabulary-matcher.pot`. In the source code it is in the `locale` folder.
2. **Start your translation.** In Poedit, open that file and choose to create a new translation from it, then choose your language. Poedit fills in the language and its plural rule. In a text editor, copy the file, give it your language's code as its name, and fill in the two lines yourself (see [The Heading](#the-heading)).
3. **Save it with the language's code as its name,** such as `fr.po` for French or `pt-BR.po` for Brazilian Portuguese.
4. **Translate** the texts, following the rules below.
5. **Try it.** Open the `.po` file on the page with **Open files**. The page changes to your language at once and says how many texts are done. Check that buttons are not too long and that messages read well. After more changes, open the file again.
6. **Send it in.** See [Share Your Translation](#share-your-translation).

Your translation stays in that browser until you choose another language or clear the browser's data. Keep the `.po` file: it is your work.

### Correct a Language

1. Change the page to that language.
2. Choose **Lists and settings**, then the button that saves its translation. If you have the source code, use the file in `locale` instead, because it also has the notes for translators.
3. Correct the file, open it on the page to check it, and send it in.

### Rules for the Texts

Each entry has the English text (`msgid`) and a place for yours (`msgstr`). Never change the English: it is how the page finds the translation.

```po
#. {1} = the first term; {2} = the second
msgid "{1} is broader than {2}."
msgstr "{1} ist weiter als {2}."
```

| Rule | Why |
|---|---|
| **Keep `{1}`, `{2}`, and `{n}`** exactly as they are. You may put them in any order | The page puts names and numbers there |
| **Use every one of them,** and add none | A missing one leaves out a name. A test checks this |
| **Keep spaces and punctuation at the start and end** | Some texts are joined to others, such as ", only proposed" |
| **Keep arrows and signs,** such as ⚑, ✓, and … | They match the key on the page |
| **Leave format names in English,** such as SKOS, SSSOM, and FLEx | They are names |
| **Keep buttons short** | Long ones wrap, above all on a phone |
| **Leave no entry marked "fuzzy" or "needs work"** once it is right | The page skips those and shows English |

Lines that start with `#.` are notes taken from the program's code. They say what goes in each place, sometimes in the code's own words. If a text is still unclear, look for it on the page.

**Use the same word for the same thing each time.** These matter most:

| English | Meaning | German |
|---|---|---|
| **term** | One item in a list | Begriff |
| **match** | A link between terms of two lists | Zuordnung |
| **link** | A link between two senses of one dictionary | Verknüpfung |
| **sense** | One meaning of a dictionary word | Bedeutung |
| **headword** | The word as the dictionary lists it | Stichwort |
| **gloss** | A short meaning in another language, such as ‘dog’ | Glosse |
| **broader / narrower** | More general / more specific in meaning, not in size | weiter / enger |
| **proposed** | Suggested by the page and not yet decided | vorgeschlagen |

FLEx may already be translated into your language. If so, use its words for *sense*, *headword*, and *gloss*.

### Plurals

Texts with a count have one form for each plural in your language:

```po
msgid "{n} match"
msgid_plural "{n} matches"
msgstr[0] "{n} Zuordnung"
msgstr[1] "{n} Zuordnungen"
```

A language with three forms also has `msgstr[2]`, and one with no plural has only `msgstr[0]`. Fill in every form, and keep `{n}` in each.

### The Heading

The first entry has an empty `msgid`. Two of its lines must be right, or the page cannot use the file:

```po
"Language: fr\n"
"Plural-Forms: nplurals=2; plural=(n > 1);\n"
```

| Language | Code | Plural-Forms |
|---|---|---|
| German, Spanish, Swahili | `de`, `es`, `sw` | `nplurals=2; plural=(n != 1);` |
| French, Brazilian Portuguese | `fr`, `pt-BR` | `nplurals=2; plural=(n > 1);` |
| Chinese, Indonesian | `zh`, `id` | `nplurals=1; plural=0;` |
| Russian | `ru` | `nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 \|\| n%100>=20) ? 1 : 2);` |

In a text editor, write the last rule's `\|\|` as two plain upright bars. To be named as the translator, add a line above the first entry, such as `# French translation by Your Name, 2027.`

### Share Your Translation

Attach the `.po` file, in a `.zip`, to [a new issue](https://github.com/HughP/vocabulary-matcher/issues), or send it as a pull request, and say:

- which language it is, and which version of the program you used (it is at the bottom of the page)
- whether you are a native speaker, or who checked it
- whether you want to be named

By sending it you agree that it can be given out under the project's MIT license.

### If Something Goes Wrong

| The page says or does | Do this |
|---|---|
| "The translation file is broken in line …" | Look at that line. Often a quotation mark is missing, or one inside the text needs `\"` |
| "The translation file does not say which language it is" | Fill in `Language:` in the heading |
| "The plural rule of the translation cannot be read" | Copy the rule from the table above, or let Poedit fill it in |
| "This is not a .po file: it has no heading" | Start again from `vocabulary-matcher.pot`, and keep its first entry |
| Some texts stay in English | They are empty or marked "fuzzy", or the file is from an older version |

### Add It to the Program

This part is for whoever builds the program. It needs Node.js 20 or later.

1. Put the file in `locale`, named by its code. The name must be the same as `Language` in the heading.
2. Run `node strings.js`. It adds any new texts to the file, keeps what is translated, and says how many are left.
3. Run `npm test`. It checks that every text is translated and has its `{1}` and `{n}`. An unfinished translation works on the page but does not pass.
4. Run `node build.js`. The language is then in the **Language** menu. No code needs to change.

**After changing any English text in the code,** run `node strings.js` again. A changed text counts as a new one, so its old translation is dropped from every `.po` file.

### Limits

- **Languages written from right to left,** such as Arabic and Hebrew, can be translated, but the page's layout does not turn around yet. Words from your lists do show in the right direction.
- **One English text has one translation,** even where your language would use two different words. Report it if this is a problem, so that the English can be split.
- **Saved files keep their English words,** such as column headings, so that other programs can read them.
- **The label "Language" stays in English,** so that anyone can find the menu.

## Letters and Accents

Words from FLEx are shown in SIL's Charis font, which is inside the page. Names are kept as they are in the file. Searching treats an accented letter the same whether it is stored in one piece or in parts, and typing no accents finds words with or without them.

## Versions, Undo, and the Back Button

**Versions** saves a named copy of your matches and answers, but not of the lists of terms. **Go back to this** returns to one. What you have at that moment is saved first, so going back can be undone too. Versions are kept in the browser and in a **whole project** file, not in the other formats.

**What does the Back button do?** It leaves the page; it doesn't undo an answer. Going Back and then Forward keeps all your work, though the selected term is cleared. To undo an answer, select it and press **Undo** or `U`. On terms with no answer the button says **Undo last**: it takes back the last answer you gave and goes back to it. Press it again for the one before, up to 50, until you change lists or reload the page.

## Implied Links and Disagreements

When two terms are the same, each is also broader than everything below the other in its own list. The page works these **implied links** out from your "same" matches. They are never saved, and they go when the match is undone.

- Choose a term to see its implied links as gray dotted lines. Its card gives the reason.
- **Hide terms under a match** hides terms that have no match of their own but are already covered this way.
- A pair, or several terms, already covered says so, because it needs no broader link.

**Disagreements** (⚑) are matches where one list puts a term under another and the other list does not. Choose one to see a diagram of the four terms. It can mean that a match is wrong, or only that the lists are arranged differently. **Mark as reviewed** turns its flag to ⚐ and moves it from **Disagreements** to **Disagreements reviewed**. The mark holds for those four terms only, so a changed match brings the flag back. Marks are kept in the browser and in a **whole project** file, not in the other formats. "Close" and "related" matches, groups, and proposals imply nothing.

The **key** at the bottom of the page says what each line, dot, and flag means.

## Put It on a Website

Copy `vocabulary-matcher.html` to the site. It can be renamed `index.html` in a folder of its own. It needs no other files. Visitors work on their own files, and nothing reaches the site.

## Practice With the Examples

Each example starts with a few matches and leaves the rest to do. Things to try:

- **Broader than each:** *Dairy cattle* covers more than one breed.
- **Narrower than each:** *Tesla Model Y* is both an SUV and an electric car.
- **A disagreement:** choose **Disagreements** in the animals. One list puts *Pony* under *Horse*, and the other keeps *Ponies* apart from *Horses*. Those two matches are already made, so the flag shows at once.
- **More than one right answer:** is a *Border Collie* only a herding dog? Is a *Ford Mustang* a sports car or a muscle car?
- **Same name, different thing:** open the animals and the cars together, choose *Animal breeds* and *Car makes and models*, and propose terms that share a name. *Mustang* is a horse in one and a car in the other.

The breeds, makes, and models have Wikidata addresses and links to Wikipedia. The two lists of types, the seven headings in the breeds list, and the music lists have made-up `example.org` addresses, which lead nowhere.

The lists are for practice, not for reference.

## Contribute

Reports, translations, example files, and code are all welcome. To report a problem or suggest something, [open an issue](https://github.com/HughP/vocabulary-matcher/issues). [CONTRIBUTING.md](CONTRIBUTING.md) explains how, and how to test and build the program.
