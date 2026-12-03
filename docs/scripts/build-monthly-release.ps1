<#
.SYNOPSIS
  PosMul 월간 정본 릴리즈(스냅샷 + 1파일 통합 번들) 자동 생성 스크립트
.DESCRIPTION
  docs/current/ 의 정본 8권(00~07)을 docs/releases/<Version>/ 으로 스냅샷 복사하고,
  외부 심사위원·투자자·AI 레드팀에게 1개 파일로 전달할 수 있는
  POSMUL_BUNDLE_<Version>.md 통합 문서를 생성합니다.
.EXAMPLE
  # 매달 1일 정기 이사회 릴리즈 (예: 2027-01)
  pwsh -File c:\G\posmul\docs\scripts\build-monthly-release.ps1 -Version "2027-01"

  # 임시 이사회 긴급 스냅샷
  pwsh -File c:\G\posmul\docs\scripts\build-monthly-release.ps1 -Version "2026-12" -Tag "ad-hoc-1"
#>

param(
  [string]$Version = (Get-Date -Format "yyyy-MM"),
  [string]$Tag = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$docsRoot = Split-Path -Parent $PSScriptRoot
$currentDir = Join-Path $docsRoot "current"
$releaseFolderName = if ([string]::IsNullOrWhiteSpace($Tag)) { $Version } else { "$Version-$Tag" }
$releaseDir = Join-Path (Join-Path $docsRoot "releases") $releaseFolderName
$bundlePath = Join-Path $releaseDir "POSMUL_BUNDLE_$releaseFolderName.md"

if (-not (Test-Path $currentDir)) {
  throw "정본 폴더를 찾을 수 없습니다: $currentDir"
}

$files = Get-ChildItem -Path $currentDir -Filter "*.md" | Sort-Object Name
if ($files.Count -eq 0) {
  throw "docs/current 폴더에 마크다운 문서가 없습니다."
}

New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null

# 1. 개별 스냅샷 복사
foreach ($f in $files) {
  Copy-Item -Path $f.FullName -Destination (Join-Path $releaseDir $f.Name) -Force
}

# 2. 1파일 통합 번들 생성 (UTF-8 No BOM)
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss K"
$meetingType = if ([string]::IsNullOrWhiteSpace($Tag)) { "정기 이사회 확정 스냅샷" } else { "임시 이사회 스냅샷 ($Tag)" }

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("# PosMul 공식 정본 통합 브리핑 (v$releaseFolderName)")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("> **릴리즈 유형**: $meetingType  ")
[void]$sb.AppendLine("> **생성 시각**: $timestamp  ")
[void]$sb.AppendLine("> **원본 경로**: ``docs/current/`` ($($files.Count)권 자동 합본)  ")
[void]$sb.AppendLine("> **안내**: 외부 심사위원 · 투자자 · 파트너 · AI 레드팀은 이 단일 문서만 읽으면 PosMul의 현재 실제 상태(``[LIVE]``), 차기 과제(``[NEXT]``), 장기 비전(``[VISION]``) 및 리스크 장부를 100% 정확히 파악할 수 있습니다.")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("## 포함 문서 목차")
foreach ($f in $files) {
  [void]$sb.AppendLine("- ``$($f.Name)``")
}
[void]$sb.AppendLine("")

foreach ($f in $files) {
  [void]$sb.AppendLine("---")
  [void]$sb.AppendLine("")
  [void]$sb.AppendLine("<!-- SOURCE: docs/current/$($f.Name) -->")
  [void]$sb.AppendLine("")
  $content = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
  [void]$sb.AppendLine($content.TrimEnd())
  [void]$sb.AppendLine("")
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($bundlePath, $sb.ToString(), $utf8NoBom)

$bundleInfo = Get-Item $bundlePath
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host " PosMul 월간 정본 릴리즈 생성 완료!" -ForegroundColor Green
Write-Host " - 버전      : v$releaseFolderName"
Write-Host " - 스냅샷    : $releaseDir ($($files.Count)권)"
Write-Host " - 통합 번들 : $bundlePath ($([Math]::Round($bundleInfo.Length / 1KB, 1)) KB)"
Write-Host "=========================================" -ForegroundColor Cyan
