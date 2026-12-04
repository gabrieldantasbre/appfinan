Add-Type -AssemblyName System.Drawing
$assetDirectory = Join-Path $PSScriptRoot '..\assets'
$mint = '#91E4B4'
$dark = '#101713'

function Save-FinanIcon([string]$filename, [int]$size, [string]$background, [string]$foreground, [switch]$rounded) {
    $bitmap = [System.Drawing.Bitmap]::new($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.ScaleTransform($size / 140.0, $size / 140.0)

    if ($background) {
        $backgroundColor = [System.Drawing.ColorTranslator]::FromHtml($background)
        if ($rounded) {
            $brush = [System.Drawing.SolidBrush]::new($backgroundColor)
            $tile = [System.Drawing.Drawing2D.GraphicsPath]::new()
            $tile.AddArc(0, 0, 64, 64, 180, 90)
            $tile.AddArc(76, 0, 64, 64, 270, 90)
            $tile.AddArc(76, 76, 64, 64, 0, 90)
            $tile.AddArc(0, 76, 64, 64, 90, 90)
            $tile.CloseFigure()
            $graphics.FillPath($brush, $tile)
            $tile.Dispose()
            $brush.Dispose()
        } else {
            $graphics.Clear($backgroundColor)
        }
    }

    $mark = [System.Drawing.Drawing2D.GraphicsPath]::new([System.Drawing.Drawing2D.FillMode]::Alternate)
    $mark.AddBezier(41, 48, 41, 40, 46, 35, 54, 35)
    $mark.AddLines([System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(54, 35),
        [System.Drawing.Point]::new(104, 35),
        [System.Drawing.Point]::new(104, 54),
        [System.Drawing.Point]::new(101, 54),
        [System.Drawing.Point]::new(101, 75),
        [System.Drawing.Point]::new(87, 89),
        [System.Drawing.Point]::new(61, 89),
        [System.Drawing.Point]::new(61, 105),
        [System.Drawing.Point]::new(41, 105)
    ))
    $mark.CloseFigure()
    $mark.AddPolygon([System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(61, 54),
        [System.Drawing.Point]::new(95, 54),
        [System.Drawing.Point]::new(81, 68),
        [System.Drawing.Point]::new(61, 68)
    ))
    $ink = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($foreground))
    $graphics.FillPath($ink, $mark)
    $bitmap.Save((Join-Path $assetDirectory $filename), [System.Drawing.Imaging.ImageFormat]::Png)
    $ink.Dispose()
    $mark.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}

Save-FinanIcon 'icon.png' 1024 $mint $dark
Save-FinanIcon 'icon-dark.png' 1024 $dark $mint
Save-FinanIcon 'android-icon-foreground.png' 1024 '' $dark
Save-FinanIcon 'android-icon-monochrome.png' 1024 '' '#000000'
Save-FinanIcon 'favicon.png' 128 $mint $dark -rounded
Save-FinanIcon 'brand-dark.png' 128 $dark $mint -rounded
