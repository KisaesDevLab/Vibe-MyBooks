# Copyright 2026 Kisaes LLC
# Licensed under the PolyForm Small Business License 1.0.0.
# Free for small businesses; see LICENSE for terms.

# Text-to-speech with the built-in Windows voice (System.Speech).
#   powershell -File tts.ps1 -In lines.json -OutDir audio -Voice "Microsoft Zira Desktop" -Rate 0
# lines.json: [{ "id": "s01", "text": "..." }, ...]  ->  audio\s01.wav for each.
param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [string]$Voice = 'Microsoft Zira Desktop',
  [int]$Rate = 0
)
Add-Type -AssemblyName System.Speech
$items = Get-Content -Raw -Encoding UTF8 $In | ConvertFrom-Json
New-Item -ItemType Directory -Force $OutDir | Out-Null
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
foreach ($item in $items) {
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice($Voice)
  $synth.Rate = $Rate
  $path = Join-Path $OutDir ($item.id + '.wav')
  $synth.SetOutputToWaveFile($path, $fmt)
  $synth.Speak([string]$item.text)
  $synth.Dispose()
}
Write-Output ("wrote " + $items.Count + " clips")
