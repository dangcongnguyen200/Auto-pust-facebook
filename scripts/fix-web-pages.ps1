<#
# ================================================================
#  fix-web-pages.ps1
#  Diagnostic / repair tool cho apps/web (Next.js 14, App Router)
#
#  Va cac nguyen nhan pho bien khien route tra 404:
#   1) File page.tsx / layout.tsx thieu default export
#   2) JSX nam ngoai return (vd: <Dialog>...</Dialog> o cuoi component)
#       hoac nam tren dong "use client" (khong con la directive)
#   3) Import sai alias router (next/router thay vi next/navigation)
#   4) Thu muc route kem note "(dashboard)" trong Link/router.push
#       -> URL khong ton tai (/campaigns/create)
#   5) Kiem tra route manifest cua .next hien tai so voi menu sidebar
#
#  Cach dung (PowerShell, tu root project):
#     powershell -NoProfile -ExecutionPolicy Bypass -File scripts\fix-web-pages.ps1
#     powershell -NoProfile -ExecutionPolicy Bypass -File scripts\fix-web-pages.ps1 -Apply
#     powershell -NoProfile -ExecutionPolicy Bypass -File scripts\fix-web-pages.ps1 -Restart
# ================================================================
#>
[CmdletBinding()]
param(
  [string]$WebRoot = '',
  [switch]$Apply,     # ghi thay doi (mac dinh: chi bao cao)
  [switch]$Restart,   # kill tien trinh giu cong 3000 roi clear .next (dev server tu build lai)
  [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'
# $PSScriptRoot khong co san khi dung lam gia tri mac dinh cua param (PS 5.1)
$scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
if (-not $WebRoot) { $WebRoot = Join-Path $scriptDir '..\apps\web' }
function Write-Ok($m)   { Write-Host "  [OK]   $m" -ForegroundColor Green }
function Write-Fix($m)  { Write-Host "  [FIX]  $m" -ForegroundColor Yellow }
function Write-Warn($m) { Write-Host "  [WARN] $m" -ForegroundColor DarkYellow }
function Write-Err($m)  { Write-Host "  [ERR]  $m" -ForegroundColor Red }

$WebRoot = (Resolve-Path $WebRoot).Path

# ----------------------------------------------------------------
# 0) Restart: giai phong cong + xoa .next cu (nguyen nhan 404 toan bo)
# ----------------------------------------------------------------
if ($Restart) {
  Write-Host "`n== Restart web server on port $Port ==" -ForegroundColor Cyan
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if ($conns) {
    foreach ($c in $conns) {
      try {
        $p = Get-Process -Id $c.OwningProcess -ErrorAction Stop
        Write-Fix "Killing PID $($p.Id) ($($p.ProcessName)) dang giu cong $Port"
        Stop-Process -Id $p.Id -Force
      } catch { Write-Warn "Khong the kill PID $($c.OwningProcess)" }
    }
    Start-Sleep -Seconds 2
  } else {
    Write-Ok "Cong $Port dang trong"
  }
  $nextDir = Join-Path $WebRoot '.next'
  if (Test-Path $nextDir) {
    Write-Fix "Xoa cache build cu: $nextDir"
    Remove-Item -Recurse -Force $nextDir
  }
  $nextCache = Join-Path $WebRoot 'node_modules\.cache'
  if (Test-Path $nextCache) { Remove-Item -Recurse -Force $nextCache }

  # Chay lai dev neu project nay dang dung pnpm dev (concurrently)
  $pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
  if ($pnpm) {
    Write-Host "  Khoi dong lai: pnpm --filter @ama/web dev" -ForegroundColor Cyan
    Start-Process -FilePath $pnpm.Source -ArgumentList '--filter','@ama/web','dev' -WorkingDirectory $WebRoot | Out-Null
    Write-Ok "Da spawn dev server (cho ~10s de Next build xong roi mo http://localhost:$Port)"
  } else {
    Write-Warn "Khong tim thay pnpm trong PATH  hay tu chay: pnpm --filter @ama/web dev"
  }
}

# ----------------------------------------------------------------
# 1) Quet file app
# ----------------------------------------------------------------
Write-Host "`n== Quet $WebRoot\app ==" -ForegroundColor Cyan
$appDir = Join-Path $WebRoot 'app'
if (-not (Test-Path $appDir)) { throw "Khong thay thu muc app: $appDir" }

$files = Get-ChildItem -Path $appDir -Recurse -Include 'page.tsx','layout.tsx','not-found.tsx','error.tsx'
$problems = 0
$applied  = 0

foreach ($f in $files) {
  $raw = [System.IO.File]::ReadAllText($f.FullName)
  $rel = $f.FullName.Substring($WebRoot.Length + 1)

  # a) BOM / dong bat buoc bat dau bang "use client" hoac import
  $trim = $raw.TrimStart([char]0xFEFF, ' ', "`t", "`r", "`n")
  if ($trim.StartsWith(';')) {
    $problems++
    Write-Err "$rel : bat dau bang ';' (co the la statement rong hop le, nhung thuong do merge loi)"
  }
  if ($raw.Length -gt 0 -and [int]$raw[0] -gt 0x7F -and $f.Name -in @('page.tsx','layout.tsx')) {
    Write-Warn "$rel : co the chua BOM o dau file"
  }

  # b) thieu default export
  if ($f.Name -in @('page.tsx','layout.tsx') -and
      -not [regex]::IsMatch($raw, 'export\s+default\b|export\s*\{[^}]*\bdefault\b')) {
    $problems++
    if ($Apply) {
      # doan ten component: const Xxx = | function Xxx(
      $m = [regex]::Match($raw, '(?:const|function)\s+([A-Z][A-Za-z0-9_]*)')
      if ($m.Success) {
        $raw = $raw.TrimEnd() + "`r`n`r`nexport default $($m.Groups[1].Value);`r`n"
        [System.IO.File]::WriteAllText($f.FullName, $raw, (New-Object System.Text.UTF8Encoding($false)))
        $applied++
        Write-Fix "$rel : them 'export default $($m.Groups[1].Value);'"
      } else {
        Write-Err "$rel : thieu default export va khong doan duoc ten component"
      }
    } else {
      Write-Err "$rel : THIEU default export"
    }
  }

  # c) JSX nam ngoai return o cuoi component (sau dau };)  dau hieu bi cat cut
  $tailProbe = [regex]::Match($raw, '\}\s*;\s*\r?\n\r?\n\s*<[A-Z]')
  if ($tailProbe.Success) {
    $problems++
    Write-Err "$rel : co JSX ngay sau '};' o cuoi file (JSX ngoai return)  route se render loi"
  }

  # d) directive "use client" khong dung dau file
  $hasUseClient = $raw -match '[''"]use client[''"]'
  if ($hasUseClient) {
    $first = ($raw -split "`n")[0].Trim()
    if ($first -notmatch '^[''"]use client[''"]') {
      $problems++
      Write-Err "$rel : 'use client' khong phai dong dau tien"
    }
  }

  # e) import router sai package / dung "use server" trong client component
  if ($raw -match 'from\s+[''"]next/router[''"]') {
    $problems++
    if ($Apply) {
      $raw2 = $raw -replace 'from\s+[''"]next/router[''"]', 'from "next/navigation"'
      [System.IO.File]::WriteAllText($f.FullName, $raw2, (New-Object System.Text.UTF8Encoding($false)))
      $raw = $raw2
      $applied++
      Write-Fix "$rel : next/router -> next/navigation"
    } else {
      Write-Err "$rel : dang import 'next/router' (App Router phai dung 'next/navigation')"
    }
  }
}

# ----------------------------------------------------------------
# 2) Quet components + Link / router.push toi URL khong ton tai
# ----------------------------------------------------------------
Write-Host "`n== Kiem tra link/route ==" -ForegroundColor Cyan
$routeDirs = Get-ChildItem -Path $appDir -Recurse -Directory |
  Where-Object { Test-Path (Join-Path $_.FullName 'page.tsx') } |
  ForEach-Object {
    $p = $_.FullName.Substring($appDir.Length).Replace('\','/')
    # Route group '(dashboard)' / '(auth)' KHONG co trong URL
    $p = ($p -replace '/\([^)]+\)', '') -replace '^\([^)]+\)/', ''
    if ($p -eq '') { $p = '/' }
    $p
  }

$srcFiles = Get-ChildItem -Path $WebRoot -Recurse -Include '*.tsx','*.ts' |
  Where-Object { $_.FullName -notmatch '\\node_modules\\|\\\.next\\|\\e2e\\' }

foreach ($s in $srcFiles) {
  $txt = [System.IO.File]::ReadAllText($s.FullName)
  $rel = $s.FullName.Substring($WebRoot.Length + 1)

  # (dashboard) / (auth) xuat hien trong href/push -> URL that khong co nhom route
  if ($txt -match '[\("`'']\/\((?:dashboard|auth)\)') {
    $problems++
    if ($Apply) {
      $txt2 = $txt -replace '\/\((?:dashboard|auth)\)', ''
      [System.IO.File]::WriteAllText($s.FullName, $txt2, (New-Object System.Text.UTF8Encoding($false)))
      $applied++
      Write-Fix "$rel : bo tien to route-group khoi URL ('/(dashboard)/x' -> '/x')"
    } else {
      Write-Err "$rel : href/push chua '/(dashboard)/...' (route group khong co trong URL)"
    }
  }
}

# So khop link noi bo voi route that
$missing = @{}
foreach ($s in $srcFiles) {
  $txt = [System.IO.File]::ReadAllText($s.FullName)
  foreach ($m in [regex]::Matches($txt, '(?:href=|push\(|replace\()\s*["`''](\/[A-Za-z0-9\-_\/\[\]]*)["`'']')) {
    $u = $m.Groups[1].Value.TrimEnd('/')
    if ($u -eq '') { continue }
    if ($u -match '^/(api|_next)') { continue }
    if ($routeDirs -contains $u) { continue }
    # dynamic segment: so khop phan tinh truoc
    $segments = ($u -split '/')
    if ($segments.Count -gt 2) {
      $parent = ($segments[0..($segments.Count - 2)] -join '/')
      $hasDynamic = $routeDirs | Where-Object { $_ -like "$parent/[*]*" }
      if ($hasDynamic) { continue }
    }
    $missing[$u] = $true
  }
}
if ($missing.Count -gt 0) {
  foreach ($u in ($missing.Keys | Sort-Object)) {
    Write-Err "Link toi route KHONG ton tai: $u"
    $problems++
  }
} else {
  Write-Ok "Tat ca link noi bo deu co page.tsx tuong ung"
}

# ----------------------------------------------------------------
# 3) So sanh menu sidebar voi route manifest
# ----------------------------------------------------------------
Write-Host "`n== Sidebar vs route ==" -ForegroundColor Cyan
$sidebar = Join-Path $WebRoot 'components\Sidebar.tsx'
if (Test-Path $sidebar) {
  $sb = [System.IO.File]::ReadAllText($sidebar)
  $hrefs = [regex]::Matches($sb, 'href:\s*"(\/[^"]*)"') | ForEach-Object { $_.Groups[1].Value }
  if ($hrefs.Count -eq 0) { Write-Warn "Khong trich duoc href tu Sidebar.tsx" }
  foreach ($h in $hrefs) {
    # So khop voi URL da bo route group
    $cleanHref = ($h -replace '/\([^)]+\)', '') -replace '^\([^)]+\)', ''
    if ($cleanHref -eq '') { $cleanHref = '/' }
    if ($routeDirs -contains $cleanHref) { Write-Ok "menu $h" }
    else { Write-Err "menu $h KHONG co page.tsx"; $problems++ }
  }
  if ($sb -match '(?m)^\s*;') { Write-Warn "Sidebar.tsx co dong ';' dau file (nen xoa)" }
}

# ----------------------------------------------------------------
# 4) Route manifest cua build hien tai (neu co)
# ----------------------------------------------------------------
$manifest = Join-Path $WebRoot '.next\routes-manifest.json'
if (Test-Path $manifest) {
  Write-Host "`n== .next\routes-manifest.json ==" -ForegroundColor Cyan
  $j = Get-Content $manifest -Raw | ConvertFrom-Json
  $routes = @($j.staticRoutes | ForEach-Object { $_.page }) + @($j.dynamicRoutes | ForEach-Object { $_.page })
  $manifestTime = (Get-Item $manifest).LastWriteTime
  Write-Host ("  Build luc: " + $manifestTime)
  $newest = Get-ChildItem -Path $appDir -Recurse -Include '*.tsx' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($newest -and $newest.LastWriteTime -gt $manifestTime) {
    Write-Warn ("  Moi hon build: " + $newest.FullName.Substring($WebRoot.Length+1) + "  dev server dang chay phai restart (dung -Restart)")
  }
  foreach ($d in $routeDirs) {
    if ($d -eq '') { continue }
    if ($routes -contains $d) { continue }
    Write-Err "  Route co page.tsx nhung KHONG co trong build: $d  (=> 404 khi dang chay next start)"
  }
}

# ----------------------------------------------------------------
# 5) Kiem tra HTTP thuc te
# ----------------------------------------------------------------
Write-Host "`n== HTTP check ==" -ForegroundColor Cyan
$urls = @('/campaigns','/automation','/brands','/team','/notifications','/api-management','/monitoring')
foreach ($u in $urls) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:$Port$u" -MaximumRedirection 0 -UseBasicParsing -ErrorAction Stop
    if ($r.StatusCode -eq 200) { Write-Ok "$u -> 200" }
    else { Write-Warn "$u -> $($r.StatusCode) (307/302 = chua login, redirect /login)" }
  } catch {
    $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    if ($code -eq 307 -or $code -eq 302) { Write-Ok "$u -> $code redirect (binh thuong khi chua login)" }
    elseif ($code -eq 404) { Write-Err "$u -> 404" ; $problems++ }
    else { Write-Warn "$u -> $code / khong ket noi duoc (dev server chua chay?)" }
  }
}

Write-Host "`n== Tong ket ==" -ForegroundColor Cyan
Write-Host "  Van de phat hien: $problems"
if ($Apply) { Write-Host "  Da sua tu dong: $applied" }
elseif ($problems -gt 0) { Write-Host "  Chay lai voi -Apply de tu sua cac loi an toan." -ForegroundColor Yellow }
