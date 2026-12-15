$BASE = 'http://localhost:3001'
$results = New-Object System.Collections.ArrayList

function Probe($method, $path, $tok, $bodyTxt) {
  $hdrs = @{}
  if ($tok) { $hdrs['Authorization'] = "Bearer $tok" }
  $opts = @{ Uri = "$BASE$path"; Method = $method; Headers = $hdrs; UseBasicParsing = $true; TimeoutSec = 25 }
  if ($bodyTxt) { $opts['Body'] = $bodyTxt; $opts['ContentType'] = 'application/json' }
  $status = 0; $payload = ''
  try {
    $wresp = Invoke-WebRequest @opts
    $status = [int]$wresp.StatusCode
    $payload = $wresp.Content
  } catch {
    if ($_.Exception.Response) {
      $status = [int]$_.Exception.Response.StatusCode
      try {
        $stm = $_.Exception.Response.GetResponseStream()
        $rdr = New-Object IO.StreamReader($stm)
        $payload = $rdr.ReadToEnd(); $rdr.Close()
      } catch { $payload = '' }
    } else {
      $payload = $_.Exception.Message
    }
  }
  $short = ($payload -replace '\s+', ' ')
  if ($short.Length -gt 180) { $short = $short.Substring(0, 180) }
  $tag = if ($status -eq 500) { '   <== 500 BUG' } else { '' }
  $line = "{0,-5} {1,3}  {2,-26} {3}{4}" -f $method, $status, $path, $short, $tag
  Write-Host $line
  [void]$results.Add([pscustomobject]@{ Method = $method; Path = $path; Status = $status })
  return $payload
}

Write-Host '=== unauthenticated: expect 200 / 401, never 500 ==='
Probe 'GET' '/health' $null $null | Out-Null
Probe 'GET' '/health/system' $null $null | Out-Null
Probe 'GET' '/auth/me' $null $null | Out-Null
Probe 'GET' '/brands' $null $null | Out-Null
Probe 'GET' '/settings/general' $null $null | Out-Null
Probe 'GET' '/publishing/channels' $null $null | Out-Null

Write-Host ''
Write-Host '=== login ==='
$rawLogin = Probe 'POST' '/auth/login' $null '{"email":"admin@ama.local","password":"Admin@123"}'
$token = $null
try {
  if ($rawLogin -and $rawLogin.Trim().StartsWith('{')) {
    $parsed = $rawLogin | ConvertFrom-Json
    $token = $parsed.accessToken
    Write-Host ("accessToken len=" + $token.Length + "  refreshToken len=" + $parsed.refreshToken.Length)
  }
} catch { Write-Host ("login parse error: " + $_.Exception.Message) }

if ($token) {
  Write-Host ''
  Write-Host '=== authenticated: expect 200 ==='
  $paths = @('/auth/me', '/brands', '/settings/general', '/settings/ai', '/publishing/channels',
             '/content?page=1&limit=5', '/media?page=1&limit=5', '/analytics/overview',
             '/team', '/campaigns', '/notifications')
  foreach ($one in $paths) { Probe 'GET' $one $token $null | Out-Null }
} else {
  Write-Host 'LOGIN FAILED - cannot test authenticated endpoints'
}

Write-Host ''
$five = @($results | Where-Object { $_.Status -eq 500 })
$errs = @($results | Where-Object { $_.Status -eq 0 })
Write-Host ("SUMMARY: total={0}  http500={1}  transportErrors={2}" -f $results.Count, $five.Count, $errs.Count)


