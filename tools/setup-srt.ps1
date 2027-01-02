# Install once. Generation uses local files only.
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path 'private/srt-env/Scripts/python.exe')) {
    if (Test-Path '.venv/Scripts/python.exe') {
        & '.\.venv\Scripts\python.exe' -m venv private/srt-env
    } else {
        py -3.10 -m venv private/srt-env
    }
    if ($LASTEXITCODE) { throw 'Python 3.10 x64 is required' }
}
& '.\private\srt-env\Scripts\python.exe' -m pip install --disable-pip-version-check --only-binary=:all: sherpa-onnx==2.0.4 numpy==2.2.6 sudachipy==0.7.0 sudachidict-core==20261015
if ($LASTEXITCODE) { throw 'Offline engine setup failed' }
$directory=New-Item -ItemType Directory -Force private/srt-model
function Install-SubtitleModel($Name,$Hash,$Source) {
    $file=Join-Path $directory $Name
    if ((Test-Path -LiteralPath $file) -and (Get-FileHash -LiteralPath $file).Hash -eq $Hash) {return}
    $temp="$file.part"
    Invoke-WebRequest -Uri $Source -OutFile $temp
    if ((Get-FileHash -LiteralPath $temp).Hash -ne $Hash) {throw "SHA-256 mismatch for $Name"}
    Move-Item -LiteralPath $temp -Destination $file -Force
}
$base='https://huggingface.co/reazon-research/reazonspeech-k2-v2/resolve/291488c8151be24d7da4bf7af26e533fad96e407'
$models=@{
    'tokens.txt'='2C3AC659818A48A0C04010E0593BBC4D7C8A24A054340B01131499C05FD52DEF'
    'decoder-epoch-99-avg-1.int8.onnx'='8F0BFF94D38797B03B762634ED03211A8E303D06CC4603CDD0CF4199D6EB1485'
    'encoder-epoch-99-avg-1.int8.onnx'='2C7BD08A8A99F9DDD0D9E458456577B1F6279214E51426F114F9ECED44C54E1D'
    'joiner-epoch-99-avg-1.int8.onnx'='49CC7EA1D3D35A40A27442DB5E89996DA64BF0E683A903DCE76E99E57A12E4DE'
}
foreach ($name in $models.Keys) {Install-SubtitleModel $name $models[$name] "$base/$name"}
Install-SubtitleModel 'silero.onnx' 'F6F4407B41E05E277E7F5CFD9B9AE957B1DFE763C6076A934734C0B448E09B31' 'https://raw.githubusercontent.com/snakers4/silero-vad/446da2ad95fc90d67a3b12e12ea3f5410b9b3ec4/src/silero_vad/data/silero_vad.onnx'
Write-Output 'SRT setup complete.'
