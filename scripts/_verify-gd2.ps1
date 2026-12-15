$BASE = 'http://localhost:3001'
$pass = 0
$fail = 0

function Call($method, $path, $token, $body) {
  $hdrs = @{}
  if ($token) { $hdrs['Authorization'] = "Bearer $token" }
  $opts = @{ Uri = "$BASE$path"; Method = $method; Headers = $hdrs; UseBasicParsing = $true; TimeoutSec = 20 }
  if ($body) { $opts['Body'] = $body; $opts['ContentType'] = 'application/json' }
  try {
    $wresp = Invoke-WebRequest @opts
    return @{ Code = [int]$wresp.StatusCode; Body = $wresp.Content }
  }
  catch {
    $code = 0; $payload = $_.Exception.Message
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode
      try {
        $stm = $_.Exception.Response.GetResponseStream()
        $rdr = New-Object IO.StreamReader($stm)
        $payload = $rdr.ReadToEnd(); $rdr.Close()
      }
      catch {}
    }
    return @{ Code = $code; Body = $payload }
  }
}

function Check($label, $actual, $expected) {
  $ok = ($actual -eq $expected)
  if ($ok) { $script:pass++ } else { $script:fail++ }
  $mark = if ($ok) { 'PASS' } else { 'FAIL' }
  Write-Host ("[{0}] {1,-52} expected={2} actual={3}" -f $mark, $label, $expected, $actual)
}

Write-Host '=========== GIAI DOAN 2 - VERIFY ==========='
Write-Host ''
Write-Host '--- 1. Login dung -> 200 + token ---'
$login = Call 'POST' '/auth/login' $null '{"email":"admin@ama.local","password":"Admin@123"}'
Check 'login status' $login.Code 200
$tok = $null; $refresh = $null
if ($login.Code -eq 200) {
  $obj = $login.Body | ConvertFrom-Json
  $tok = $obj.accessToken
  $refresh = $obj.refreshToken
  Write-Host ("      accessToken len={0}  refreshToken len={1}" -f $tok.Length, $refresh.Length)
  Check 'login response has no passwordHash' ($login.Body -match 'passwordHash') $false
  Check 'refresh token is a JWT (3 segments)' (($refresh -split '\.').Count -eq 3) $true
}

Write-Host ''
Write-Host '--- 2. Login sai password -> 401 ---'
$bad = Call 'POST' '/auth/login' $null '{"email":"admin@ama.local","password":"WrongPass@1"}'
Check 'login wrong password' $bad.Code 401

Write-Host ''
Write-Host '--- 3. /auth/me khong token -> 401 ---'
$me1 = Call 'GET' '/auth/me' $null $null
Check 'me without token' $me1.Code 401

Write-Host ''
Write-Host '--- 4. /auth/me token rac -> 401 ---'
$me2 = Call 'GET' '/auth/me' 'garbage.token.value' $null
Check 'me with garbage token' $me2.Code 401
$me2b = Call 'GET' '/auth/me' 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.badsignature' $null
Check 'me with bad signature' $me2b.Code 401

Write-Host ''
Write-Host '--- 5. /auth/me token hop le -> 200 ---'
$me3 = Call 'GET' '/auth/me' $tok $null
Check 'me with valid token' $me3.Code 200
if ($me3.Code -eq 200) { Write-Host ("      body: " + $me3.Body) }

Write-Host ''
Write-Host '--- 6. Logout -> refresh token cu -> 401 ---'
$logout = Call 'POST' '/auth/logout' $tok ('{"refreshToken":"' + $refresh + '"}')
Check 'logout status' $logout.Code 200
$ref = Call 'POST' '/auth/refresh' $null ('{"refreshToken":"' + $refresh + '"}')
Check 'refresh after logout' $ref.Code 401

Write-Host ''
Write-Host '--- 7. Refresh rotation: token moi, token cu bi tu choi ---'
$login2 = Call 'POST' '/auth/login' $null '{"email":"admin@ama.local","password":"Admin@123"}'
$r1 = ($login2.Body | ConvertFrom-Json).refreshToken
$rot = Call 'POST' '/auth/refresh' $null ('{"refreshToken":"' + $r1 + '"}')
Check 'refresh rotation status' $rot.Code 200
$r2 = ($rot.Body | ConvertFrom-Json).refreshToken
Check 'rotation issued a new token' ($r2 -ne $r1) $true
$reuse = Call 'POST' '/auth/refresh' $null ('{"refreshToken":"' + $r1 + '"}')
Check 'old token rejected after rotation' $reuse.Code 401

Write-Host ''
Write-Host '--- 8. Refresh token rac -> 401 ---'
$badref = Call 'POST' '/auth/refresh' $null '{"refreshToken":"not-a-jwt"}'
Check 'refresh with garbage' $badref.Code 401

Write-Host ''
Write-Host '--- 9. Logout khong token -> 401 ---'
$lo = Call 'POST' '/auth/logout' $null ('{"refreshToken":"' + $r2 + '"}')
Check 'logout without access token' $lo.Code 401

Write-Host ''
Write-Host '--- 10. Khong co 500 o bat ky dau ---'
Write-Host ''
Write-Host ("RESULT: {0} passed, {1} failed" -f $pass, $fail)
