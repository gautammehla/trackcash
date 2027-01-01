param(
  [string]$OutDir = "c:\Users\gauta\Desktop\Google AI Projects\icons",
  [string]$TauriIconsDir = "c:\Users\gauta\Desktop\Google AI Projects\src-tauri\icons"
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Item -ItemType Directory -Force -Path $TauriIconsDir | Out-Null

function Draw-TrackCashIcon([int]$Size, [bool]$OpaqueBackground = $true) {
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $g.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 15, 79, 60),
    [System.Drawing.Color]::FromArgb(255, 7, 42, 31),
    [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
  )

  if ($OpaqueBackground) {
    $g.FillRectangle($bgBrush, $rect)
  } else {
    $r = [int]($Size * 0.22)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc(0, 0, $d, $d, 180, 90)
    $path.AddArc($Size - $d, 0, $d, $d, 270, 90)
    $path.AddArc($Size - $d, $Size - $d, $d, $d, 0, 90)
    $path.AddArc(0, $Size - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $g.FillPath($bgBrush, $path)
    $path.Dispose()
  }

  # Outer bank-note frame
  $bx = [float]($Size * 0.17)
  $by = [float]($Size * 0.29)
  $bw = [float]($Size * 0.66)
  $bh = [float]($Size * 0.42)
  $br = [float]($Size * 0.08)
  $bd = $br * 2
  $billPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $billPath.AddArc($bx, $by, $bd, $bd, 180, 90)
  $billPath.AddArc($bx + $bw - $bd, $by, $bd, $bd, 270, 90)
  $billPath.AddArc($bx + $bw - $bd, $by + $bh - $bd, $bd, $bd, 0, 90)
  $billPath.AddArc($bx, $by + $bh - $bd, $bd, $bd, 90, 90)
  $billPath.CloseFigure()

  $accent = [System.Drawing.Color]::FromArgb(255, 134, 224, 174)
  $framePen = New-Object System.Drawing.Pen($accent, [Math]::Max(2.0, [float]($Size * 0.05)))
  $framePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPath($framePen, $billPath)

  # Center coin ring
  $cr = [float]($Size * 0.105)
  $cx = [float]($Size * 0.5)
  $cy = [float]($Size * 0.5)
  $ringPen = New-Object System.Drawing.Pen($accent, [Math]::Max(2.0, [float]($Size * 0.044)))
  $g.DrawEllipse($ringPen, $cx - $cr, $cy - $cr, $cr * 2, $cr * 2)

  # Corner pips
  $dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 176, 238, 203))
  $pr = [float]($Size * 0.025)
  $g.FillEllipse($dotBrush, [float]($Size * 0.285 - $pr), [float]($Size * 0.395 - $pr), $pr * 2, $pr * 2)
  $g.FillEllipse($dotBrush, [float]($Size * 0.715 - $pr), [float]($Size * 0.605 - $pr), $pr * 2, $pr * 2)

  # Center dollar glyph
  if ($Size -ge 48) {
    $fontSize = [float]($Size * 0.13)
    $font = New-Object System.Drawing.Font("Segoe UI", $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $rectF = New-Object System.Drawing.RectangleF(0, [float]($Size * 0.008), $Size, $Size)
    $g.DrawString("$", $font, $dotBrush, $rectF, $sf)
    $font.Dispose()
    $sf.Dispose()
  }

  $dotBrush.Dispose()
  $ringPen.Dispose()
  $framePen.Dispose()
  $billPath.Dispose()
  $bgBrush.Dispose()
  $g.Dispose()
  return $bmp
}

function Save-Png([System.Drawing.Bitmap]$bmp, [string]$path) {
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Save-Ico([string]$outPath, [int[]]$sizes) {
  $pngBytesList = New-Object System.Collections.Generic.List[byte[]]
  foreach ($s in $sizes) {
    $bmp = Draw-TrackCashIcon $s $false
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngBytesList.Add($ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
  }

  $fs = [System.IO.File]::Open($outPath, [System.IO.FileMode]::Create)
  $bw = New-Object System.IO.BinaryWriter($fs)
  $bw.Write([uint16]0)                   # reserved
  $bw.Write([uint16]1)                   # type = ICO
  $bw.Write([uint16]$sizes.Length)       # image count

  $offset = 6 + (16 * $sizes.Length)
  for ($i = 0; $i -lt $sizes.Length; $i++) {
    $s = $sizes[$i]
    $bytes = $pngBytesList[$i]
    $w = if ($s -ge 256) { [byte]0 } else { [byte]$s }
    $bw.Write($w)
    $bw.Write($w)
    $bw.Write([byte]0)                   # palette
    $bw.Write([byte]0)                   # reserved
    $bw.Write([uint16]1)                 # color planes
    $bw.Write([uint16]32)                # bpp
    $bw.Write([uint32]$bytes.Length)     # size
    $bw.Write([uint32]$offset)           # offset
    $offset += $bytes.Length
  }
  foreach ($bytes in $pngBytesList) {
    $bw.Write($bytes)
  }
  $bw.Close()
  $fs.Close()
}

# PWA & App Store icons
$p1024 = Draw-TrackCashIcon 1024 $true; Save-Png $p1024 (Join-Path $OutDir "icon-1024.png"); $p1024.Dispose()
$p512  = Draw-TrackCashIcon 512  $true; Save-Png $p512  (Join-Path $OutDir "icon-512.png");  $p512.Dispose()
$p192  = Draw-TrackCashIcon 192  $true; Save-Png $p192  (Join-Path $OutDir "icon-192.png");  $p192.Dispose()
$p180  = Draw-TrackCashIcon 180  $true; Save-Png $p180  (Join-Path $OutDir "apple-touch-icon.png"); $p180.Dispose()
Save-Ico (Join-Path $OutDir "icon.ico") @(16, 32, 48, 64, 128, 256)

# Tauri icon bundle
$t32   = Draw-TrackCashIcon 32  $false; Save-Png $t32  (Join-Path $TauriIconsDir "32x32.png"); $t32.Dispose()
$t128  = Draw-TrackCashIcon 128 $false; Save-Png $t128 (Join-Path $TauriIconsDir "128x128.png"); $t128.Dispose()
$t256  = Draw-TrackCashIcon 256 $false; Save-Png $t256 (Join-Path $TauriIconsDir "128x128@2x.png"); $t256.Dispose()
$t512  = Draw-TrackCashIcon 512 $false; Save-Png $t512 (Join-Path $TauriIconsDir "icon.png"); $t512.Dispose()
Copy-Item -Force (Join-Path $OutDir "icon.ico") (Join-Path $TauriIconsDir "icon.ico")

Write-Output "Generated all TrackCash icons in $OutDir and $TauriIconsDir"
