param(
  [string]$Root = "c:\Users\gauta\Desktop\Google AI Projects",
  [string]$Dist = "c:\Users\gauta\Desktop\Google AI Projects\dist"
)

if (Test-Path $Dist) { Remove-Item -Recurse -Force $Dist }
New-Item -ItemType Directory -Force -Path $Dist | Out-Null

$files = @(
  "index.html",
  "styles.css",
  "data.js",
  "charts.js",
  "app.js",
  "manifest.json",
  "sw.js"
)
foreach ($f in $files) {
  $src = Join-Path $Root $f
  if (Test-Path $src) {
    Copy-Item -Force $src (Join-Path $Dist $f)
  }
}

$iconsSrc = Join-Path $Root "icons"
if (Test-Path $iconsSrc) {
  Copy-Item -Recurse -Force $iconsSrc (Join-Path $Dist "icons")
}

$intSrc = Join-Path $Root "integrations"
if (Test-Path $intSrc) {
  Copy-Item -Recurse -Force $intSrc (Join-Path $Dist "integrations")
}

Write-Output "Synced TrackCash web assets into $Dist"
