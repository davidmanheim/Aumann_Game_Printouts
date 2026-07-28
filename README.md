# Aumann_Game_Printouts

Tools to generate printable, cut-out cards and a quizmaster answer sheet for
playing the Aumann Agreement Game, described here:
https://www.lesswrong.com/posts/nmwog5hGidZniDDpR/aumann-agreement-game
(The rules and scoring PDF is from the google doc linked there.) Questions come
from the [Open Trivia Database](https://opentdb.com/).

## Web app (recommended)

`index.html` is a self-contained browser app — no install, no server, no LaTeX.
Open it (locally or via GitHub Pages), choose your settings, click **Generate
cards**, then print to paper or "Save as PDF". Cut out the cards and hand one to
each player; the quizmaster keeps the answer sheet.

- **Run locally:** `python3 -m http.server` in this folder, then open
  http://localhost:8000
- **Host it:** enable GitHub Pages (Settings → Pages → deploy from branch, root).
  Because it's plain HTML/CSS/JS with no build step, the repo root serves as-is.

The web app fetches trivia directly from OpenTDB in your browser and lays the
cards out with CSS, so it addresses every improvement the original script wanted:

- Pick question **category** and **difficulty** (loaded from the OpenTDB API).
- **More than 4 players:** set the player count and the extra cards are made by
  duplicating incorrect answers (the game master removes/ignores spare duplicates).
- **Better card formatting:** cards are a CSS print grid (16/9/4 per page) with
  dashed cut lines; long answers wrap and shrink instead of being dropped (an
  optional "skip long answers" toggle restores the old drop-it behavior).
- **No LaTeX needed:** printing (or "Save as PDF") replaces the pdflatex step.

## Legacy script (Python + LaTeX)

`Retreive.py` is the original pipeline: it pulls questions from OpenTDB and writes
LaTeX (using the `Header.tex.part` template) that is compiled to PDF with
`pdflatex`. It requires Python plus `requests`, `pylatexenc`, and `w3lib`, and a
working LaTeX install. Kept as an offline alternative; the web app above is the
easier path.
