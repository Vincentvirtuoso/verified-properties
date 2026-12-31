param(
  [Parameter(Mandatory = $true)][string]$ProjectRef,
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
if ($env:LEXTRACK_DEPLOY_ENV -ne 'staging') {
  throw 'Set LEXTRACK_DEPLOY_ENV=staging before deploying this integration bundle.'
}
if (-not $env:LEXTRACK_STAGING_PROJECT_REF -or $ProjectRef -cne $env:LEXTRACK_STAGING_PROJECT_REF) {
  throw 'ProjectRef must exactly match LEXTRACK_STAGING_PROJECT_REF.'
}
if ($ProjectRef -notmatch '^[a-z0-9]{20}$') {
  throw 'ProjectRef has an invalid format.'
}
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) {
  throw 'Install the Supabase CLI before deploying Edge Functions.'
}

$functions = @('issue-lextrack-session', 'lextrack-case-context', 'lextrack-legal-request-context')
$root = Split-Path -Parent $PSScriptRoot
foreach ($name in $functions) {
  if (-not (Test-Path (Join-Path $root \"supabase/functions/$name/index.ts\"))) {
    throw \"Required Edge Function source is missing: $name\"
  }
}

if ($WhatIf) {
  $functions | ForEach-Object { \"READY $($_)\" }
  exit 0
}

foreach ($name in $functions) {
  & supabase functions deploy $name --project-ref $ProjectRef
  if ($LASTEXITCODE -ne 0) { throw \"Deployment stopped after failure in $name.\" }
}
