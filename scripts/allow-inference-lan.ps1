# Allow the worker PC to reach this desktop's Ollama on the private LAN.
# Run from an elevated PowerShell. Nothing is opened to the public internet:
# scope RemoteAddress to the worker's fixed address, or a private subnet only.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/allow-inference-lan.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/allow-inference-lan.ps1 -RemoteAddress 192.168.102.148
param(
  [string[]]$RemoteAddress = @('192.168.102.0/24'),
  [int]$Port = 11434,
  [string]$DisplayName = 'EchoLink inference host (private LAN)'
)
$ErrorActionPreference = 'Stop'
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Run this script from an elevated (Administrator) PowerShell window.' }

# Idempotent: replace the previous rule so a changed worker address is applied.
Get-NetFirewallRule -DisplayName $DisplayName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $DisplayName -Direction Inbound -Action Allow -Protocol TCP `
  -LocalPort $Port -RemoteAddress $RemoteAddress -Profile Any | Out-Null
"Created inbound TCP $Port rule for: $($RemoteAddress -join ', ')"
"Verify the listener with: Get-NetTCPConnection -LocalPort $Port -State Listen"
"Narrow the rule to one address (recommended) once the worker PC has a fixed lease:"
"  .\scripts\allow-inference-lan.ps1 -RemoteAddress 192.168.102.148"
