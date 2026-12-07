# Build index.html from the v2 spec, then render docs/<HIS-API-detail>.pdf with headless Edge (puppeteer-core).
# Usage: powershell -ExecutionPolicy Bypass -File render.ps1
# Steps: (0) npm install if node_modules is missing  (1) node build.js  (2) node render.js --out <pdf>
# The PDF name is built from char codes so this script stays ASCII-only for PowerShell 5.1.
$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$docs = Split-Path -Parent $here

# "HIS" + zh1 + "API" + zh2 + "_" + zh3 + ".pdf"
$zh1     = -join ([char]0x4ECB, [char]0x63A5)
$zh2     = -join ([char]0x898F, [char]0x683C)
$zh3     = -join ([char]0x8A73, [char]0x7D30, [char]0x7248)
$outName = "HIS$($zh1)API$($zh2)_$($zh3).pdf"
$out     = [System.IO.Path]::Combine($docs, $outName)

$nodeDir = 'C:\Program Files\nodejs'
if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
  # Fallback: node on PATH (e.g. nvm4w installs it elsewhere)
  $found = Get-Command node -ErrorAction SilentlyContinue
  if ($found) { $nodeDir = Split-Path -Parent $found.Source }
}
$node    = Join-Path $nodeDir 'node.exe'
$npm     = Join-Path $nodeDir 'npm.cmd'
$edge    = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $node)) { throw "node not found: $node" }
if (-not (Test-Path $edge)) { throw "Edge not found: $edge" }

Push-Location $here
try {
  if (-not (Test-Path (Join-Path $here 'node_modules'))) {
    Write-Output 'node_modules missing; running npm install ...'
    $env:PUPPETEER_SKIP_DOWNLOAD = '1'
    & $npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm install failed ($LASTEXITCODE)" }
  }

  & $node (Join-Path $here 'build.js')
  if ($LASTEXITCODE -ne 0) { throw "build.js failed ($LASTEXITCODE)" }

  if (Test-Path -LiteralPath $out) { Remove-Item -LiteralPath $out -Force }
  & $node (Join-Path $here 'render.js') --out $out --edge $edge
  if ($LASTEXITCODE -ne 0) { throw "render.js failed ($LASTEXITCODE)" }
}
finally {
  Pop-Location
}

if (-not (Test-Path -LiteralPath $out)) { throw "PDF was not produced: $out" }
$size = (Get-Item -LiteralPath $out).Length
Write-Output "PDF written: $out ($size bytes)"
