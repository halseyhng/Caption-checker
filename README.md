# Caption accuracy checker

A browser-based tool for comparing caption files with a correct transcript.

**Status:** prototype, version 1.12.26. Not an official University service.
**Owner:** Halsey Nguyen, h.nguyen8@lancaster.ac.uk

## What it does

- Finds wrong, missing and extra words in each caption file
- Works out the word error rate (WER), with and without filler words
- Guesses which errors are major, so a person can check them
- Shows where the correct transcript itself may be wrong
- Downloads results for the Excel report template

## How to use it

Open the site and choose **Try it with sample captions**. The sample text is made up.

To run it on your own computer, download this repository, go to its folder and run:

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000 in your browser.

## Privacy

Caption files and recordings are read in your browser. They are not uploaded. The page blocks its own code from connecting to other services. If the site is hosted on GitHub Pages, GitHub may keep visit records, such as IP addresses.

**Do not add real caption files, transcripts or recordings to this repository.**

## Files

| File | Purpose |
|---|---|
| `index.html`, `checker.html`, `guide.html`, `rules.html`, `about.html`, `accessibility.html` | The pages |
| `css/site.css` | Colours and layout |
| `js/engine.js` | Compares captions and counts errors. The scoring rules are in `classify()` |
| `js/app.js` | Controls for the checker page |
| `js/sample.js` | Made-up sample captions |
| `files/` | Excel results template |

## Accessibility

Partially compliant with WCAG 2.2 AA. It has not been tested with a screen reader yet. See `accessibility.html`.

## Use of AI

The tool does not use AI. The code was written with AI support (Claude) and needs a review by a person.

## Licence

No licence yet. Please ask the owner before you reuse the code.
