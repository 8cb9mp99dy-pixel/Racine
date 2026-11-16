#!/usr/bin/env bash
# Refuses a commit that stages a secret or real contact data: JWT/Supabase
# keys, Anthropic or GitHub tokens, service-role keys, a Supabase URL next
# to a key, or a backup/export file. Run before every commit:
#   bash tools/dev/secret-check.sh && git commit ...
set -euo pipefail
if git diff --cached --name-only | grep -iE 'racine-backup|\.(xlsx|csv|vcf)$|(^|/)Backups'; then
  echo "✗ a backup or export file is staged — real data never goes on GitHub" >&2; exit 1
fi
added=$(git diff --cached -U0 --no-color -- . ':(exclude)tools/dev/secret-check.sh' | grep -E '^\+' | grep -vE '^\+\+\+ ' || true)
if echo "$added" | grep -nE 'eyJ[A-Za-z0-9_-]{10,}|(^|[^A-Za-z])sk_[A-Za-z0-9]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|service_role|supabase\.co[^ ]*(key|apikey|anon)'; then
  echo "✗ secret-like string in the staged changes — commit refused" >&2; exit 1
fi
echo "✓ no secret-like strings or data files in the staged changes"
