# Environment switching script for Windows PowerShell
# Usage: .\switch-env.ps1 [development|production|staging|device]

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("development", "production", "staging", "device")]
    [string]$Environment
)

$ErrorActionPreference = "Stop"

Write-Host "Switching to $Environment environment..." -ForegroundColor Green

switch ($Environment) {
    "development" {
        if (Test-Path ".env.example") {
            Copy-Item ".env.example" ".env" -Force
            Write-Host "✅ Copied .env.example to .env" -ForegroundColor Green
        } else {
            Write-Host "❌ .env.example not found!" -ForegroundColor Red
            exit 1
        }
    }
    "production" {
        if (Test-Path ".env.production") {
            Copy-Item ".env.production" ".env" -Force
            Write-Host "✅ Copied .env.production to .env" -ForegroundColor Green
        } else {
            Write-Host "❌ .env.production not found!" -ForegroundColor Red
            exit 1
        }
    }
    "staging" {
        if (Test-Path ".env.staging") {
            Copy-Item ".env.staging" ".env" -Force
            Write-Host "✅ Copied .env.staging to .env" -ForegroundColor Green
        } else {
            Write-Host "❌ .env.staging not found!" -ForegroundColor Red
            exit 1
        }
    }
    "device" {
        # Get the local IP address
        $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias "Wi-Fi*", "Ethernet*" | 
              Where-Object { $_.IPAddress -notlike "169.254.*" -and $_.IPAddress -ne "127.0.0.1" } | 
              Select-Object -First 1 -ExpandProperty IPAddress
        
        if ($ip) {
            # Create device-specific environment file
            $content = @"
# Frontend Environment Configuration
# Device Testing Environment

# API Configuration
EXPO_PUBLIC_API_BASE_URL=http://${ip}:5000
EXPO_PUBLIC_API_TIMEOUT=10000

# Environment
EXPO_PUBLIC_NODE_ENV=development
"@
            $content | Out-File -FilePath ".env" -Encoding UTF8
            Write-Host "✅ Created .env for device testing with IP: $ip" -ForegroundColor Green
            Write-Host "⚠️  Make sure your backend is running and accessible on: http://${ip}:5000" -ForegroundColor Yellow
        } else {
            Write-Host "❌ Could not detect local IP address!" -ForegroundColor Red
            exit 1
        }
    }
}

Write-Host "🔄 Please restart your Expo development server (npm start)" -ForegroundColor Cyan
Write-Host "Environment switched successfully! ✨" -ForegroundColor Green
