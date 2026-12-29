# Contributing to Vocabulary Matcher

Thank you for helping. You do not need to be a programmer: reports from people who use the page for real work are among the most useful things you can send.

## Ways to Help

| You could | Start here |
|---|---|
| Report a problem | [Report a Problem](#report-a-problem) |
| Suggest an improvement | [Suggest an Improvement](#suggest-an-improvement) |
| Translate the page, or correct a translation | [Translate the Page](README.md#translate-the-page) in the README |
| Try it with your own software | [Things That Need Testing](#things-that-need-testing) |
| Change the code or the README | [Change the Code](#change-the-code) |

Use [issues](https://github.com/HughP/vocabulary-matcher/issues) and [pull requests](https://github.com/HughP/vocabulary-matcher/pulls) on GitHub. The maintainer is Hugh Paterson III.

## Report a Problem

[Open an issue](https://github.com/HughP/vocabulary-matcher/issues/new/choose). The form asks for:

1. what you did, step by step
2. what you expected, and what happened, with the exact words of any message
3. the version, which is at the bottom of the page
4. your browser and computer
5. the format of your files, and the program they came from

**Do not send private data.** Dictionaries, field notes, and library records may belong to a community or hold personal details. If a file is needed to show the problem, make a small one with invented words that does the same thing.

## Suggest an Improvement

Say what you are trying to do, not only the button you would like. An example from your own work helps most. For a large change, ask before you build it.

## Things That Need Testing

- Restoring a new backup in FLEx itself, under another project name.
- Loading the MARC 21 or MADS/RDF files into a library system.
- Using the page with a screen reader such as VoiceOver, NVDA, or JAWS.
- Safari and Firefox.
- The German translation, by a native speaker.

Reports that something works are useful too.

## Change the Code

You need [Node.js](https://nodejs.org) 20 or later. There is nothing else to install.

1. **Run the tests** before you start, so you know they pass:

   ```bash
   npm test
   ```

2. **Make your change,** with a test for it.
3. **If you changed any words on the page,** update the translation files:

   ```bash
   node strings.js
   ```

   A changed text loses its translation in every `.po` file. Fill in the ones you can, and say which ones you could not.

4. **Run the tests again,** then build the page:

   ```bash
   node build.js
   ```

5. **Try it.** Open `dist/vocabulary-matcher.html` in a browser, and use what you changed with the mouse and with the keyboard.
6. **Add a line to `CHANGELOG.md`** that says what is different for the person using the page.

### Where Things Are

| Path | What it is |
|---|---|
| `src/page.html` | The page and its buttons |
| `src/project.js` | Lists, matches, and the rules for answers |
| `src/formats.js` | Reading and writing files |
| `src/rdf.js` | RDF and XML |
| `src/match-core.js` | Order, scrolling, and the score |
| `src/flex.js` | Reading FLEx backups and writing new ones |
| `src/i18n.js` | Reading translations |
| `strings.js`, `locale/` | Collecting the texts to translate, and the translations |
| `fonts/` | Charis, with its own license |
| `test/` | Tests, which need no internet |
| `pictures.js`, `images/` | Making the README's pictures and animation, and the results |
| `examples/` | Three pairs of small lists, each with some matches to start from, and a dictionary of an invented language |

### Rules for Changes

- **Nothing leaves the visitor's computer.** The page makes no connections, and its security policy must keep blocking them.
- **One file, no dependencies.** The built page works by itself, without the internet.
- **People decide.** The program may propose a match, but never confirms one or changes an answer.
- **Opened files are never changed,** and anything a format cannot hold is said before saving.
- **Every fix or new feature has a test.** Tests use invented data, never someone's real dictionary or records.
- **Everyone can use it.** Every control works by keyboard and has a name that a screen reader can say, and colors keep enough contrast. The tests check part of this.
- **Every text on the page can be translated.** Write it as `_("…")`, in plain words.

### Remaking the Pictures

When the look of the page changes, build it, then remake the pictures and the animation in the README:

```bash
node pictures.js
```

This takes Node.js 22 or later, [ImageMagick](https://imagemagick.org), and Chrome, Brave, Edge, or Chromium. It uses a temporary browser, so your own is not touched, and it shows only the built-in animals example and an invented dictionary. The steps are in the lists called `STORY` and `VIEWS`, at the top of the file. Look at the results before you share them, and correct their descriptions in the README if the steps have changed.

It also makes three pictures for a website from the drawings beside them: `images/featured.png`, a square one for a card; `images/project-page.png`, a wide one to put among the text; and `images/banner.png`, for the top of a page. `node pictures.js drawings` makes only these three.

### Making a Release

The version is in `package.json`. Change it there, in the README, and in `CHANGELOG.md`. Then build the page and the download:

```bash
node build.js --zip
```

## Licenses

By sending a contribution you agree that it can be given out under the project's [MIT license](LICENSE), and that you have the right to send it.

Do not add code, fonts, or data under a copyleft license such as the GPL, AGPL, or a ShareAlike license. If something comes from elsewhere under a permissive license, say so and add it to [THIRD-PARTY.md](THIRD-PARTY.md). Charis is an exception: it keeps the SIL Open Font License.
