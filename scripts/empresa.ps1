# Lança agentes da empresa do Cash manualmente.
#   .\scripts\empresa.ps1 <comando> [argumento] [-Sozinho]
# Sem -Sozinho abre uma sessão interativa (você acompanha e responde).
# Com -Sozinho roda sem interação (aceita edições; comandos fora da allowlist são negados).
param(
  [Parameter(Position=0)][string]$Comando = "ajuda",
  [Parameter(Position=1)][string]$Arg = "",
  [switch]$Sozinho
)
Set-Location (Split-Path $PSScriptRoot -Parent)

$presets = @{
  "propor"    = @("produto", "Proponha até $(if($Arg){$Arg}else{5}) melhorias como issues 'proposta' (P1–P3), sem duplicar issues existentes.")
  "planejar"  = @("arquiteto", "Planeje $(if($Arg){"o issue #$Arg"}else{"os issues com rótulo 'aprovado' (até 2)"}) e mude o rótulo para 'pronto'.")
  "trabalhar" = @("gerente", "Implemente até $(if($Arg){$Arg}else{2}) issues com rótulo 'pronto' (P1 > P2 > P3): dev abre PR, qa + revisor + usuario (+ carga se tocar backend) validam, máx. 2 voltas. Termine com o resumo do gerente.")
  "revisar"   = @("gerente", "Revise o PR #$Arg: rode qa, revisor e usuario (e carga se tocar backend e STAGING_URL existir). Devolva ao dev o que for reprovado (máx. 2 voltas) e faça o resumo.")
  "carga"     = @("carga", "Rode o teste de carga contra STAGING_URL, registre em tests/load/historico.md (em branch + PR) e abra issue se houver regressão > 20%.")
  "objetivo"  = @("gerente", $Arg)
}

if ($Comando -eq "ajuda" -or -not $presets.ContainsKey($Comando)) {
@"
Empresa de agentes do Cash — comandos:
  propor [n]        produto propõe até n melhorias (padrão 5)
  planejar [issue]  arquiteto planeja issue(s) 'aprovado'
  trabalhar [n]     gerente implementa até n issues 'pronto' (padrão 2)
  revisar <pr>      gerente roda qa + revisor + usuario no PR
  carga             teste de carga (STAGING_URL; padrão: staging local)
  objetivo "<txt>"  gerente com um objetivo livre
Opção: -Sozinho   roda sem interação (deixe o PC ligado e acompanhe depois no GitHub)
Lembre: 'aprovado' e o merge são sempre seus.
"@ | Write-Host
  exit 0
}

if ($Comando -eq "revisar" -and -not $Arg) { Write-Host "Informe o número do PR." -ForegroundColor Red; exit 1 }
if ($Comando -eq "carga" -and -not $env:STAGING_URL) {
  $env:STAGING_URL = "http://localhost:8100"
  Write-Host "STAGING_URL não definida; usando staging local $env:STAGING_URL (npm run staging:up)" -ForegroundColor Yellow
}

$agente, $prompt = $presets[$Comando]
git fetch origin --quiet
if ($Sozinho) {
  claude --agent $agente --permission-mode acceptEdits -p $prompt
} else {
  claude --agent $agente $prompt
}
