#!/bin/bash
# Assembles the hackathon folder: bash tools/pack.sh <folder>. Commit first: the source zip holds the last commit.
set -e
cd "$(dirname "$0")/.."
out=$1/CELL-ZERO-HACKATHON-SUBMISSION
mkdir -p "$out"
cp -r submission/. docs "$out/"
cp dist/cell-zero.html "$out/"
git archive --format=zip --prefix=CELL-ZERO/ -o "$out/CELL-ZERO-SOURCE.zip" HEAD
du -sh "$out"/*
