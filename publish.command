#!/bin/bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

finish() {
  result=$?
  if [ "$result" -ne 0 ]; then
    echo "작업이 중단되었습니다. 위 오류를 확인하세요."
  fi
  if [ -t 0 ]; then
    read -r -p "Enter를 누르면 창을 닫습니다. " _
  fi
}
trap finish EXIT
set -e

cd "$(dirname "$0")"
git rev-parse --is-inside-work-tree >/dev/null
branch="$(git symbolic-ref --quiet --short HEAD)"
echo "GStudy 변경 사항을 커밋하고 origin/$branch 에 푸시합니다."
git status --short
git add -A

if git diff --cached --quiet; then
  echo "새로 커밋할 변경 사항이 없습니다."
else
  git commit -m "Update GStudy $(date '+%Y-%m-%d %H:%M')"
fi

git push origin "$branch"
echo "GitHub 푸시가 완료되었습니다."
