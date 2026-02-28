$baseUrl = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts"
$fontFiles = @(
    "fa-solid-900.woff2",
    "fa-solid-900.ttf",
    "fa-regular-400.woff2",
    "fa-regular-400.ttf",
    "fa-brands-400.woff2",
    "fa-brands-400.ttf"
)

$outputDir = "src\assets\fontawesome\webfonts"

# Create directory if it doesn't exist
if (-not (Test-Path -Path $outputDir)) {
    New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
}

foreach ($fontFile in $fontFiles) {
    $url = "$baseUrl/$fontFile"
    $outputPath = Join-Path -Path $outputDir -ChildPath $fontFile
    
    Write-Host "Downloading $fontFile..."
    try {
        Invoke-WebRequest -Uri $url -OutFile $outputPath
        Write-Host "Successfully downloaded $fontFile"
    } catch {
        Write-Host "Failed to download $fontFile : $_" -ForegroundColor Red
    }
}

Write-Host "All font files have been downloaded!" -ForegroundColor Green
