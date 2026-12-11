# ocr-pagini.ps1 — OCR local (motorul Windows, limba română) pe paginile unui PDF sau pe o imagine.
# Scrie câte un fișier p<N>.txt în -OutDir. Nu trimite nimic în afara calculatorului.
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr-pagini.ps1 -Pdf <cale> -Pages "3,4,7" -OutDir <dir>
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr-pagini.ps1 -Image <cale> -OutDir <dir>
param([string]$Pdf, [string]$Image, [string]$Pages, [string]$OutDir, [int]$Width = 2000)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$ext = [System.WindowsRuntimeSystemExtensions].GetMethods()
$asOp = ($ext | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asAct = ($ext | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Await($op, $type) { $t = $asOp.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
function AwaitAct($a) { $t = $asAct.Invoke($null, @($a)); $t.Wait(-1) | Out-Null }
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
[void][Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language 'ro-RO'))
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) { Write-Output 'OCR-INDISPONIBIL'; exit 3 }
function Ocr-Stream($stream) {
  $best = ''
  foreach ($rot in 0, 1, 3) {   # 0 = dreaptă, 1 = 90°, 3 = 270° (pagini scanate culcat)
    $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $tr = New-Object Windows.Graphics.Imaging.BitmapTransform
    $tr.Rotation = [Windows.Graphics.Imaging.BitmapRotation]$rot
    $bmp = Await ($dec.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $tr, [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $res = Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $txt = ($res.Lines | ForEach-Object { $_.Text }) -join "`n"
    $bmp.Dispose()
    if ($txt.Length -gt $best.Length) { $best = $txt }
    if ($best.Length -ge 300) { break }
  }
  $best
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
if ($Image) {
  $f = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Image)) ([Windows.Storage.StorageFile])
  $s = Await ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  [System.IO.File]::WriteAllText((Join-Path $OutDir 'p1.txt'), (Ocr-Stream $s), $utf8); $s.Dispose(); Write-Output 'OK 1'; exit 0
}
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Pdf)) ([Windows.Storage.StorageFile])
$doc = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$n = 0
foreach ($p in $Pages.Split(',')) {
  $i = [int]$p; if ($i -lt 1 -or $i -gt $doc.PageCount) { continue }
  $page = $doc.GetPage([uint32]($i - 1))
  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $opt = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $opt.DestinationWidth = [uint32]$Width
  AwaitAct ($page.RenderToStreamAsync($stream, $opt))
  [System.IO.File]::WriteAllText((Join-Path $OutDir ("p{0}.txt" -f $i)), (Ocr-Stream $stream), $utf8)
  $page.Dispose(); $stream.Dispose(); $n++
}
Write-Output "OK $n"
