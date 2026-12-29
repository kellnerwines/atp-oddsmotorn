#!/bin/bash
# Kopplar dashboarden till GitHub Pages. Körs en gång: bash koppla-github.sh git@github.com:<namn>/<repo>.git
# Pushar med deploy-nyckeln ~/.ssh/atp_odds_sida (NYCKEL=… för en annan), som bara har skrivrätt i sidrepot.
# Sidan ligger i ett eget publikt repo (kellnerwines/atp-oddsmotorn-sida) så att koden kan vara privat.
# Därefter publicerar kor.sh dashboard/index.html till grenen gh-pages efter varje körning.
# gh-pages hålls till en enda commit (skrivs över varje gång) så att repot inte växer.
set -e
URL="${1:?Ange repots adress, t.ex. git@github.com:namn/repo.git}"
PAGES="$HOME/atp-odds/pages"
mkdir -p "$PAGES" && cd "$PAGES"
[ -d .git ] || git init -q -b gh-pages
git config user.name "${GIT_NAMN:-Simon Kellner}"
git config user.email "${GIT_EPOST:-kellnerwines@users.noreply.github.com}"
git config core.sshCommand "ssh -i ${NYCKEL:-$HOME/.ssh/atp_odds_sida} -o IdentitiesOnly=yes"
git remote remove origin 2>/dev/null || true
git remote add origin "$URL"
cp "$HOME/atp-odds/dashboard/index.html" index.html
touch .nojekyll
git add -A
git commit -q -m "Dashboard" 2>/dev/null || git commit -q --amend -m "Dashboard"
git push -f origin gh-pages
echo "Klart. Slå på Pages: repot → Settings → Pages → Branch: gh-pages / (root)."
