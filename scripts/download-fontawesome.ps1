# Create necessary directories
$fontAwesomeDir = "src/assets/fontawesome"
$cssDir = "$fontAwesomeDir/css"
$webfontsDir = "$fontAwesomeDir/webfonts"

# Create directories if they don't exist
New-Item -ItemType Directory -Force -Path $cssDir | Out-Null
New-Item -ItemType Directory -Force -Path $webfontsDir | Out-Null

# Download Font Awesome CSS
$fontAwesomeVersion = "6.5.1"
$cssUrl = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/$fontAwesomeVersion/css/all.min.css"
$cssPath = "$cssDir/font-awesome.min.css"

Write-Host "Downloading Font Awesome CSS..."
Invoke-WebRequest -Uri $cssUrl -OutFile $cssPath

# Extract font URLs from CSS
$cssContent = Get-Content $cssPath -Raw
$fontUrls = [regex]::Matches($cssContent, 'url\([^)]+webfonts/[^)]+\.(woff2?|eot|ttf|svg)[^)]*\)')

# Download each font file
foreach ($match in $fontUrls) {
    $fontUrl = $match.Value -replace '^url\(["\'']?([^"\'')]+)["\'']?\)$', '$1'
    $fontUrl = $fontUrl -replace '\?[^/]+$', ''  # Remove query parameters
    $fontUrl = $fontUrl -replace '^//', 'https://'  # Ensure protocol is included
    
    # Handle relative URLs
    if ($fontUrl -notlike 'http*') {
        $fontUrl = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/$fontAwesomeVersion/$fontUrl"
    }
    
    $fontFileName = [System.IO.Path]::GetFileName($fontUrl)
    $fontPath = "$webfontsDir/$fontFileName"
    
    Write-Host "Downloading font: $fontFileName"
    try {
        Invoke-WebRequest -Uri $fontUrl -OutFile $fontPath
    }
    catch {
        Write-Warning "Failed to download $fontUrl"
    }
    
    # Update CSS to use local paths
    $relativePath = "../webfonts/$fontFileName"
    $cssContent = $cssContent -replace [regex]::Escape($match.Value), "url('$relativePath')"
}

# Save the updated CSS
Set-Content -Path $cssPath -Value $cssContent

Write-Host "Font Awesome has been downloaded and configured for offline use!"
