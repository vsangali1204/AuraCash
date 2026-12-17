# Prepara o ambiente local do Cash e da empresa de agentes no Windows.
# Uso (PowerShell, na raiz do repositório):
#   powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Tem($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Instalar($cmd, $wingetId) {
  if (Tem $cmd) { Write-Host "ok  $cmd" -ForegroundColor Green; return }
  if (-not (Tem winget)) { Write-Host "FALTA $cmd (instale manualmente: $wingetId)" -ForegroundColor Red; return }
  Write-Host "instalando $cmd ($wingetId)..." -ForegroundColor Yellow
  winget install --id $wingetId -e --accept-source-agreements --accept-package-agreements | Out-Null
}

Write-Host "`n== Pré-requisitos ==" -ForegroundColor Cyan
Instalar git      "Git.Git"
Instalar py       "Python.Python.3.12"
Instalar node     "OpenJS.NodeJS.LTS"
Instalar gh       "GitHub.cli"
Instalar k6       "GrafanaLabs.k6"
Instalar docker   "Docker.DockerDesktop"
if (-not (Tem claude)) {
  Write-Host "instalando Claude Code (npm i -g @anthropic-ai/claude-code)..." -ForegroundColor Yellow
  npm install -g @anthropic-ai/claude-code
}
# PATH atualizado na sessão atual depois de instalações via winget
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")

Write-Host "`n== Dependências do projeto ==" -ForegroundColor Cyan
node scripts/tarefas.mjs setup

Write-Host "`n== Verificação ==" -ForegroundColor Cyan
node scripts/tarefas.mjs check

Write-Host "`n== GitHub ==" -ForegroundColor Cyan
gh auth status 2>$null
if ($LASTEXITCODE -ne 0) { Write-Host "Rode: gh auth login   (os agentes usam o gh para issues e PRs)" -ForegroundColor Yellow }

Write-Host "`n✔ Pronto. Próximos passos:" -ForegroundColor Green
Write-Host "  claude              (faça login uma vez)"
Write-Host "  npm run staging:up  (Docker Desktop aberto; staging local em http://localhost:8100)"
Write-Host "  .\scripts\empresa.ps1 ajuda"
