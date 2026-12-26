# Runs each test page in headless Chrome on fresh sample data and prints the results (failures in full).
# Needs the test server running (tests\serve.ps1) and Google Chrome.
# Usage:  powershell -ExecutionPolicy Bypass -File tests\runall.ps1                 (all tests)
#         powershell -ExecutionPolicy Bypass -File tests\runall.ps1 -Tests "test3,test19"
param([string[]]$Tests = @(), [int]$Port = 8080)
$work = Join-Path $env:TEMP 'bim-tests'          # Chrome profiles and outputs, outside the repository
New-Item -ItemType Directory -Force $work | Out-Null
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if (-not $Tests) { $Tests = Get-ChildItem $PSScriptRoot -Filter 'test*.html' | Sort-Object { [int]($_.BaseName -replace '\D', '') } | ForEach-Object BaseName }
function Invoke-Chrome($prof, $extra) {
  $a = @('--headless=new','--disable-gpu',"--user-data-dir=$work\$prof",'"--host-resolver-rules=MAP *.dropboxapi.com 0.0.0.0, MAP *.dropbox.com 0.0.0.0"') + $extra
  Start-Process -FilePath $chrome -ArgumentList $a -RedirectStandardOutput "$work\o-$prof.txt" -RedirectStandardError "$work\e-$prof.txt" -Wait | Out-Null
  [IO.File]::ReadAllText("$work\o-$prof.txt", [Text.Encoding]::UTF8)
}
$Tests = $Tests | ForEach-Object { $_ -split "," }
foreach ($t in $Tests) {
  $prof = "run-$t"
  Remove-Item -Recurse -Force "$work\$prof" -ErrorAction SilentlyContinue
  $setup = if ($t -eq 'test2b') { 'setup.html' } else { 'setup3.html' }
  Invoke-Chrome $prof @('--dump-dom','--virtual-time-budget=6000',"http://localhost:$Port/__test/$setup") | Out-Null
  $d = Invoke-Chrome $prof @('--dump-dom','--virtual-time-budget=90000',"http://localhost:$Port/__test/$t.html")
  $out = ([regex]::Match($d, '(?s)<pre id="out"[^>]*>(.*?)</pre>')).Groups[1].Value
  $lines = $out -split "`n"
  $pass = ($lines | Where-Object { $_ -match '^PASS' }).Count
  $bad = $lines | Where-Object { $_ -and $_ -notmatch '^PASS' -and $_ -ne 'DONE' }
  $done = $out -match 'DONE'
  "{0}: {1} pass{2}{3}" -f $t, $pass, $(if (-not $done) { ' (NOT FINISHED)' } else { '' }), $(if ($bad) { "`n    " + ($bad -join "`n    ") } else { '' })
}
