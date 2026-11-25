# Экспорт презентации в PDF и PNG через установленный Microsoft PowerPoint.
# Запуск: powershell -ExecutionPolicy Bypass -File presentation\build\export_pdf.ps1 [папка_для_png]
param([string]$PngDir = "")
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$deck = Join-Path $root "ITU_HACKATHON_2026.pptx"
$pdf = Join-Path $root "ITU_HACKATHON_2026.pdf"
$app = New-Object -ComObject PowerPoint.Application
try {
  $p = $app.Presentations.Open($deck, $true, $false, $false)
  $p.SaveAs($pdf, 32)
  if ($PngDir -ne "") {
    New-Item -ItemType Directory -Force $PngDir | Out-Null
    $i = 1
    foreach ($s in $p.Slides) { $s.Export((Join-Path $PngDir ("slide-{0:D2}.png" -f $i)), "PNG", 1600, 900); $i++ }
  }
  $p.Close()
} finally { $app.Quit() }
Write-Output "PDF: $pdf"
