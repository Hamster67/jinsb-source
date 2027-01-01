# Rebuild the hostable repo into docs\ (served by GitHub Pages).
Set-Location $PSScriptRoot
python tools\make_source.py . -o docs
