#!/usr/bin/env bash
# Публикация онлайн-демо Toqta в Hugging Face Space (Docker).
#   1. Создайте Space: https://huggingface.co/new-space, SDK: Docker, шаблон: Blank.
#   2. Создайте токен с правом write: https://huggingface.co/settings/tokens
#   3. Запустите из Git Bash: bash scripts/deploy_hf.sh <пользователь>/<имя-space>
#      На запрос логина введите имя пользователя Hugging Face, на запрос пароля токен.
# В Space уходит последний коммит (HEAD): сначала закоммитьте изменения.
# Содержимое Space перезаписывается целиком.
set -euo pipefail
SPACE=${1:?"Укажите Space: bash scripts/deploy_hf.sh <пользователь>/<имя-space>"}
cd "$(dirname "$0")/.."
REPO_URL=$(git remote get-url origin 2>/dev/null | sed 's/\.git$//' || true)

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git archive HEAD | tar -x -C "$TMP"

# Hugging Face не принимает бинарные файлы без LFS, а для работы демо они не нужны.
rm -rf "$TMP/presentation" "$TMP/docs" "$TMP/scripts"

# Настройки Space берутся из шапки README.md.
cat > "$TMP/README.md" <<EOF
---
title: Toqta
sdk: docker
app_port: 7860
pinned: false
---

# Toqta: демо-стенд

Оценка риска перевода: контекст сессии, сеть получателя, личная норма клиента.
Все клиенты, счета и операции синтетические; к банковским системам демо не подключено.

Код и документация: ${REPO_URL:-см. репозиторий проекта}
EOF

cd "$TMP"
git init -q -b main
git add -A
git -c user.name="toqta-deploy" -c user.email="deploy@localhost" commit -q -m "Toqta demo"
if [ "${DRY_RUN:-0}" = "1" ]; then
  echo "DRY_RUN: в Space ушли бы файлы:"; git ls-files | sed 's/^/  /'; head -6 README.md; exit 0
fi
git push --force "https://huggingface.co/spaces/${SPACE}" main
echo "Готово. Сборка займёт несколько минут: https://huggingface.co/spaces/${SPACE}"
