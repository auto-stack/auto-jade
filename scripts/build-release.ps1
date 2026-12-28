# AutoPacs Windows release hook. The detached checkout has no sibling SDK.
$ErrorActionPreference = 'Stop'
$index = [Array]::IndexOf($args, '--pacs-root')
if ($index -lt 0) { throw 'Expected --pacs-root' }
$sdk = Split-Path -Parent $args[$index + 1]
& node (Join-Path $PSScriptRoot 'build-portable-inputs.mjs') --autostack-root $sdk
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& node (Join-Path $PSScriptRoot 'package-portable.mjs') @args
exit $LASTEXITCODE
