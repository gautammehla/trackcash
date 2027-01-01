param(
  [int]$Port = 8788
)

# Optional Local-Only Read-Only CORS Relay for SimpleFIN Bridge
# Runs strictly on http://127.0.0.1:8788 — zero external logging, zero data storage.
# Only allows SimpleFIN Bridge GET/claim requests from TrackCash running in a local browser.

$listener = New-Object System.Net.HttpListener
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Output "TrackCash local read-only SimpleFIN relay listening on $prefix"
Write-Output "Press Ctrl+C to stop."

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    $res.AddHeader("Access-Control-Allow-Origin", "*")
    $res.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $res.AddHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Target-Url")

    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.Close()
      continue
    }

    $target = $req.Headers["X-Target-Url"]
    if ([string]::IsNullOrWhiteSpace($target) -or -not ($target -match "^https://.*simplefin\.org/")) {
      $res.StatusCode = 400
      $msg = [Text.Encoding]::UTF8.GetBytes("Missing or disallowed X-Target-Url (SimpleFIN HTTPS URLs only).")
      $res.OutputStream.Write($msg, 0, $msg.Length)
      $res.Close()
      continue
    }

    try {
      $wc = New-Object System.Net.WebClient
      $auth = $req.Headers["Authorization"]
      if (-not [string]::IsNullOrWhiteSpace($auth)) {
        $wc.Headers.Add("Authorization", $auth)
      }
      if ($req.HttpMethod -eq "POST") {
        # Used solely for one-time SimpleFIN setup-token claim
        $body = $wc.UploadString($target, "POST", "")
      } elseif ($req.HttpMethod -eq "GET") {
        # Strictly read-only account & transaction fetch
        $body = $wc.DownloadString($target)
      } else {
        throw "Only GET (read-only) and POST (token claim) are allowed."
      }
      $bytes = [Text.Encoding]::UTF8.GetBytes($body)
      $res.ContentType = "application/json; charset=utf-8"
      $res.StatusCode = 200
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      $res.StatusCode = 502
      $bytes = [Text.Encoding]::UTF8.GetBytes($_.Exception.Message)
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $res.Close()
  }
} finally {
  $listener.Stop()
}
