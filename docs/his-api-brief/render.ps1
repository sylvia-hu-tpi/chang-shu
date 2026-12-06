# Render index.html to docs/<HIS-API-brief>.pdf with headless Edge.
# Usage: powershell -ExecutionPolicy Bypass -File render.ps1
# Output: the brief PDF next to the v2 spec in docs/ (name built from char codes so this script stays ASCII-only for PowerShell 5.1)
$ErrorActionPreference = 'Stop'

$here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$docs    = Split-Path -Parent $here
$html    = Join-Path $here 'index.html'
# "HIS" + zh1 + "API" + zh2 + "_" + zh3 + ".pdf"
$zh1     = -join ([char]0x4ECB, [char]0x63A5)
$zh2     = -join ([char]0x898F, [char]0x683C)
$zh3     = -join ([char]0x7C21, [char]0x660E, [char]0x7248)
$outName = "HIS$($zh1)API$($zh2)_$($zh3).pdf"
$out     = Join-Path $docs $outName

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { throw "Edge not found: $edge" }
if (-not (Test-Path $html)) { throw "index.html not found: $html" }

# Separate profile so headless Edge does not hand off to an already-running Edge and exit early.
$profileDir = Join-Path $env:TEMP ("edge-pdf-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $profileDir | Out-Null

$uri = ([System.Uri]$html).AbsoluteUri
if (Test-Path $out) { Remove-Item $out -Force }

$edgeArgs = @(
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  "--user-data-dir=`"$profileDir`"",
  '--no-pdf-header-footer',
  '--run-all-compositor-stages-before-draw',
  '--virtual-time-budget=10000',
  "--print-to-pdf=`"$out`"",
  "`"$uri`""
)
$p = Start-Process -FilePath $edge -ArgumentList $edgeArgs -Wait -PassThru -WindowStyle Hidden

try { Remove-Item -Recurse -Force $profileDir -ErrorAction Stop } catch {}

if (-not (Test-Path $out)) { throw "PDF was not produced (Edge exit code $($p.ExitCode))." }
$size = (Get-Item $out).Length
Write-Output "PDF written: $out ($size bytes)"
