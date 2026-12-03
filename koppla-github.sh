#!/bin/bash
# Kopplar dashboarden till GitHub Pages. Körs en gång i Terminal (första pushen frågar efter
# GitHub-användarnamn och en token, som sparas i nyckelringen):  bash koppla-github.sh https://github.com/<namn>/<repo>.git
# Därefter publicerar kor.sh dashboard/index.html till grenen gh-pages efter varje körning.
# gh-pages hålls till en enda commit (skrivs över varje gång) så att repot inte växer.
set -e
URL="${1:?Ange repots adress, t.ex. https://github.com/namn/atp-odds.git}"
PAGES="$HOME/atp-odds/pages"
mkdir -p "$PAGES" && cd "$PAGES"
[ -d .git ] || git init -q -b gh-pages
git config user.name "$(git -C "$(dirname "$0")" config user.name)"
git config user.email "$(git -C "$(dirname "$0")" config user.email)"
git config credential.helper osxkeychain
git remote remove origin 2>/dev/null || true
git remote add origin "$URL"
cp "$HOME/atp-odds/dashboard/index.html" index.html
touch .nojekyll
git add -A
git commit -q -m "Dashboard" 2>/dev/null || git commit -q --amend -m "Dashboard"
git push -f origin gh-pages
echo "Klart. Slå på Pages: repot → Settings → Pages → Branch: gh-pages / (root)."
