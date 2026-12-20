# Red Horizon diagnostics: a tiny local web server with built-in Windows tools only (PowerShell + .NET HttpListener).
# Serves the "game" folder next to this "launcher" folder on http://localhost:<free port>/ , reachable from this PC only,
# then opens the default browser there. Close this window (or press Ctrl+C) to stop it.
# Works in Windows PowerShell 5.1 (built into Windows 10/11) and PowerShell 7.
# -Log <file>: one line per request (time, method, path, status, conditional or not), the same format as serve.py --log=<file>,
# used by tools/windows-diag/cache-probe.js to show which requests reach the server on a warm load.
param([int]$Port = 0, [switch]$NoBrowser, [string]$Log = '')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath([IO.Path]::Combine($PSScriptRoot, '..', 'game'))
if (-not [IO.File]::Exists([IO.Path]::Combine($root, 'index.html'))) { Write-Host "Cannot find index.html in $root" -ForegroundColor Red; exit 2 }

# A free port on this PC (the system picks one), unless one was given.
if ($Port -eq 0) {
  $probe = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 0)
  $probe.Start(); $Port = $probe.LocalEndpoint.Port; $probe.Stop()
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")   # localhost only: no other computer can reach it (and no admin rights needed)
try { $listener.Start() } catch { Write-Host "Could not start the web server on port $Port : $($_.Exception.Message)" -ForegroundColor Red; exit 3 }
$url = "http://localhost:$Port/"
Write-Host ''
Write-Host '  Red Horizon diagnostics is running at' -NoNewline; Write-Host " $url" -ForegroundColor Green
Write-Host '  Keep this window open while you test. Close it to stop.'
Write-Host ''

# Each worker takes requests from the listener and answers them (several at once: the browser asks for many files together).
$worker = {
  param($listener, $root, $logPath, $logLock)
  $logIt = { param($rq, $code) if ($logPath) {
    $c = if ($rq.Headers['If-Modified-Since'] -or $rq.Headers['If-None-Match']) { 'cond' } else { 'plain' }
    $line = "$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) $($rq.HttpMethod) $($rq.Url.PathAndQuery) $code $c`n"
    [Threading.Monitor]::Enter($logLock); try { [IO.File]::AppendAllText($logPath, $line) } finally { [Threading.Monitor]::Exit($logLock) } } }
  $mime = @{
    '.html' = 'text/html; charset=utf-8'; '.htm' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'; '.svg' = 'image/svg+xml'
    '.webp' = 'image/webp'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.gif' = 'image/gif'; '.ico' = 'image/x-icon'
    '.wasm' = 'application/wasm'; '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.ttf' = 'font/ttf'; '.mp3' = 'audio/mpeg'; '.ogg' = 'audio/ogg'
    '.wav' = 'audio/wav'; '.mp4' = 'video/mp4'; '.webm' = 'video/webm'; '.bin' = 'application/octet-stream'; '.webmanifest' = 'application/manifest+json'
  }
  $sep = [IO.Path]::DirectorySeparatorChar; $rootSep = $root.TrimEnd($sep) + $sep
  while ($listener.IsListening) {
    try { $ctx = $listener.GetContext() } catch { break }
    $req = $ctx.Request; $res = $ctx.Response
    try {
      $res.Headers['X-Content-Type-Options'] = 'nosniff'
      # Cross-origin isolation (lets Chrome/Edge measure the whole page's memory; 'credentialless' still loads the web fonts)
      $res.Headers['Cross-Origin-Opener-Policy'] = 'same-origin'
      $res.Headers['Cross-Origin-Embedder-Policy'] = 'credentialless'
      if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { $res.StatusCode = 405; & $logIt $req 405; $res.Close(); continue }
      $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
      if ($path -eq '/' -or $path -eq '') { $path = '/index.html' }
      $rel = $path.TrimStart('/')
      # (path traversal: no '..' part, no backslash, no drive letter or stream (':'), no hidden file; then checked again below)
      $bad = $rel.Contains('\') -or $rel.Contains(':') -or $rel.StartsWith('/') -or ($rel.IndexOfAny([IO.Path]::GetInvalidPathChars()) -ge 0) -or (@($rel.Split('/') | Where-Object { $_ -eq '..' -or $_ -eq '.' -or $_.StartsWith('.') }).Count -gt 0)
      $full = $null
      if (-not $bad) { $full = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $rel.Replace('/', [string]$sep))) }
      if ($bad -or -not $full.StartsWith($rootSep, [StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($full)) {
        # (directories are never listed: anything that is not a file is "not found")
        $res.StatusCode = 404; $b = [Text.Encoding]::UTF8.GetBytes('Not found'); $res.ContentType = 'text/plain'; $res.ContentLength64 = $b.Length
        if ($req.HttpMethod -eq 'GET') { $res.OutputStream.Write($b, 0, $b.Length) }; & $logIt $req 404; $res.Close(); continue
      }
      $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
      $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
      $info = New-Object IO.FileInfo($full); $mod = $info.LastWriteTimeUtc
      $mod = New-Object DateTime($mod.Year, $mod.Month, $mod.Day, $mod.Hour, $mod.Minute, $mod.Second, [DateTimeKind]::Utc)
      $res.Headers['Last-Modified'] = $mod.ToString('R')
      if ($ext -eq '.html') { $res.Headers['Cache-Control'] = 'no-cache' } else { $res.Headers['Cache-Control'] = 'max-age=3600' }
      $ims = $req.Headers['If-Modified-Since']; $since = [DateTime]::MinValue
      if ($ims -and [DateTime]::TryParse($ims, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]'AdjustToUniversal,AssumeUniversal', [ref]$since) -and $since -ge $mod) {
        $res.StatusCode = 304; & $logIt $req 304; $res.Close(); continue
      }
      $res.ContentType = $type; $res.ContentLength64 = $info.Length
      if ($req.HttpMethod -eq 'GET') {
        $fs = [IO.File]::Open($full, 'Open', 'Read', 'ReadWrite')
        try { $fs.CopyTo($res.OutputStream, 262144) } finally { $fs.Dispose() }
      }
      & $logIt $req 200; $res.Close()
    } catch {
      try { $res.Abort() } catch {}   # (the browser went away mid-file: nothing to do)
    }
  }
}
if ($Log) { $Log = [IO.Path]::GetFullPath($Log) }
$logLock = New-Object Object
$pool = [RunspaceFactory]::CreateRunspacePool(1, 8); $pool.Open()
$jobs = @()
for ($i = 0; $i -lt 8; $i++) {
  $ps = [PowerShell]::Create(); $ps.RunspacePool = $pool
  [void]$ps.AddScript($worker).AddArgument($listener).AddArgument($root).AddArgument($Log).AddArgument($logLock)
  $jobs += [pscustomobject]@{ ps = $ps; h = $ps.BeginInvoke() }
}
if (-not $NoBrowser) { Start-Process $url }
try {
  while ($listener.IsListening) { Start-Sleep -Milliseconds 500 }
} finally {
  $listener.Stop(); $listener.Close()
  foreach ($j in $jobs) { try { $j.ps.Stop(); $j.ps.Dispose() } catch {} }
  $pool.Close()
}
