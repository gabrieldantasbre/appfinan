$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$packageName = 'finan-auth-railway-' + [Guid]::NewGuid().ToString('N')
$deployRoot = Join-Path (Join-Path $projectRoot 'artifacts') $packageName
$serverDir = New-Item -ItemType Directory -Path (Join-Path $deployRoot 'server') -Force
$libDir = New-Item -ItemType Directory -Path (Join-Path $deployRoot 'src/lib') -Force

Copy-Item -LiteralPath (Join-Path $projectRoot 'server/finan-auth.mjs') -Destination $serverDir.FullName
Copy-Item -LiteralPath (Join-Path $projectRoot 'server/finan-auth-server.mjs') -Destination $serverDir.FullName
Copy-Item -LiteralPath (Join-Path $projectRoot 'src/lib/auth-validation.ts') -Destination $libDir.FullName
Copy-Item -LiteralPath (Join-Path $projectRoot 'server/Dockerfile.auth') -Destination (Join-Path $deployRoot 'Dockerfile')

Write-Output $deployRoot
