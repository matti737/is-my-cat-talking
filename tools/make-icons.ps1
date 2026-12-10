# Draws the app icon (same design as icons/icon.svg) as PNGs for the web manifest.
# Run from the project root:  powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1
Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $s = $size / 512.0
  $g.ScaleTransform($s, $s)

  $bg    = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#F4A259'))
  $dark  = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#2B2D42'))
  $eye   = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#F7D488'))
  $nose  = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#F28482'))
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)

  function P($x, $y) { New-Object System.Drawing.PointF $x, $y }
  function Ell($brush, $cx, $cy, $rx, $ry) { $g.FillEllipse($brush, [float]($cx - $rx), [float]($cy - $ry), [float](2 * $rx), [float](2 * $ry)) }

  $g.FillRectangle($bg, 0, 0, 512, 512)
  $g.FillPolygon($dark, [System.Drawing.PointF[]]@((P 150 250), (P 166 124), (P 246 206)))
  $g.FillPolygon($dark, [System.Drawing.PointF[]]@((P 362 250), (P 346 124), (P 266 206)))
  Ell $dark 256 292 126 106
  Ell $eye 208 280 16 22
  Ell $eye 304 280 16 22
  Ell $dark 208 282 5 16
  Ell $dark 304 282 5 16
  $g.FillPolygon($nose, [System.Drawing.PointF[]]@((P 246 318), (P 266 318), (P 256 330)))
  Ell $white 366 150 52 52
  $g.FillPolygon($white, [System.Drawing.PointF[]]@((P 330 180), (P 316 214), (P 352 192)))
  Ell $dark 342 150 8 8
  Ell $dark 366 150 8 8
  Ell $dark 390 150 8 8

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$root = Split-Path -Parent $PSScriptRoot
New-Icon 512 (Join-Path $root 'icons\icon-512.png')
New-Icon 192 (Join-Path $root 'icons\icon-192.png')
New-Icon 180 (Join-Path $root 'icons\apple-touch-icon.png')
Write-Output 'Icons written.'
