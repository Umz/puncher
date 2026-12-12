# Extract the latest platform-punch-off*.zip from Downloads, then package this
# project into platform-punch-off-dev.zip.

$Downloads = "$env:USERPROFILE\Downloads"
if (-not (Test-Path $Downloads) -and (Test-Path "$env:USERPROFILE\OneDrive\Downloads")) {
    $Downloads = "$env:USERPROFILE\OneDrive\Downloads"
}

$TargetDir = $PSScriptRoot

# Phase 1: Extract any platform-punch-off*.zip from Downloads
$ZipFiles = Get-ChildItem -Path $Downloads -Filter "platform-punch-off*.zip" -File -ErrorAction SilentlyContinue

if ($ZipFiles) {
    # Pick the most recently modified matching zip file
    $ZipSource = $ZipFiles | Sort-Object LastWriteTime -Descending | Select-Object -First 1

    Write-Host "Extracting $($ZipSource.Name) from Downloads..."
    Write-Host ("-" * 50)

    $ExtractionDir = Join-Path $env:TEMP "platform-punch-off_extract"
    if (Test-Path $ExtractionDir) {
        Remove-Item -Path $ExtractionDir -Recurse -Force
    }
    New-Item -ItemType Directory -Path $ExtractionDir -Force | Out-Null

    Expand-Archive -Path $ZipSource.FullName -DestinationPath $ExtractionDir -Force

    $extracted = 0
    foreach ($item in (Get-ChildItem -LiteralPath $ExtractionDir -Recurse)) {
        if ($item.PSIsContainer) { continue }

        $relative = $item.FullName.Substring($ExtractionDir.Length + 1) -replace '\\', '/'
        $relative = [System.IO.Path]::GetFullPath((Join-Path $TargetDir $relative))
        $parent = [System.IO.Path]::GetDirectoryName($relative)

        if (-not (Test-Path $parent)) {
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
        }

        Write-Host "  [EXTRACT] $relative"
        Copy-Item -LiteralPath $item.FullName -Destination $relative -Force
        $extracted++
    }
    Write-Host ("-" * 50)
    Write-Host "Extracted $extracted file(s) from $($ZipSource.Name)."

    Remove-Item -LiteralPath $ZipSource.FullName -Force
    if (Test-Path $ExtractionDir) {
        Remove-Item -Path $ExtractionDir -Recurse -Force
    }
} else {
    Write-Host "No matching platform-punch-off*.zip found in Downloads."
}

# Phase 2: Package the project
$ErrorActionPreference = "Stop"
Write-Host ""
Write-Host "Packaging platform-punch-off-dev.zip..."
Write-Host ("-" * 50)

$ZipPath = Join-Path $TargetDir "platform-punch-off-dev.zip"
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Add-ProjectDirectory {
    param(
        [System.IO.Compression.ZipArchive]$Archive,
        [string]$Directory
    )

    foreach ($item in (Get-ChildItem -LiteralPath $Directory -Force -ErrorAction Stop)) {
        if ($item.PSIsContainer) {
            if ($item.Name -in @(".git", "node_modules", "dist")) { continue }

            $entryName = $item.FullName.Substring($TargetDir.Length + 1).Replace('\', '/') + '/'
            [void]$Archive.CreateEntry($entryName)
            Add-ProjectDirectory -Archive $Archive -Directory $item.FullName
        } else {
            if ($item.FullName -eq $ZipPath) { continue }

            $entryName = $item.FullName.Substring($TargetDir.Length + 1).Replace('\', '/')
            [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $Archive, $item.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Fastest
            )
        }
    }
}

if (Test-Path -LiteralPath $ZipPath) {
    Remove-Item -LiteralPath $ZipPath -Force -ErrorAction Stop
}
$Archive = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Add-ProjectDirectory -Archive $Archive -Directory $TargetDir
} finally {
    $Archive.Dispose()
}

Write-Host ""
Write-Host "Zip created: $ZipPath"
Write-Host ""
Write-Host "Done."
