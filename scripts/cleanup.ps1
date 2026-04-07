param(
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$targets = @(
    "frontend-next/node_modules",
    "frontend-next/.next",
    "backend/.pytest_cache",
    "backend/__pycache__",
    "tests/__pycache__"
)

foreach ($target in $targets) {
    $fullPath = Join-Path $PSScriptRoot "..\$target"
    $resolved = [System.IO.Path]::GetFullPath($fullPath)
    if (Test-Path $resolved) {
        if ($DryRun) {
            Write-Host "[DryRun] Would remove: $resolved"
        } else {
            Remove-Item -Recurse -Force $resolved
            Write-Host "[Removed] $resolved"
        }
    } else {
        Write-Host "[Skip] Not found: $resolved"
    }
}
