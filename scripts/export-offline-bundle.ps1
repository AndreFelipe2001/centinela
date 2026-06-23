param(
  [string]$OutputDir = "artifacts/docker-bundle",
  [string]$AppImage = "centinela:latest",
  [string]$DbImage = "postgres:17-alpine"
)

$ErrorActionPreference = "Stop"

function Assert-ImageExists {
  param([string]$Image)

  docker image inspect $Image *> $null
  if ($LASTEXITCODE -ne 0) {
    throw "La imagen '$Image' no existe localmente. Construyela antes de exportar."
  }
}

Assert-ImageExists -Image $AppImage
Assert-ImageExists -Image $DbImage

$bundleRoot = Resolve-Path "." | ForEach-Object { Join-Path $_.Path $OutputDir }
$null = New-Item -ItemType Directory -Force -Path $bundleRoot
$artifactsDir = Join-Path $bundleRoot "artifacts"
$null = New-Item -ItemType Directory -Force -Path $artifactsDir

$appTar = Join-Path $bundleRoot "centinela-image.tar"
$dbTar = Join-Path $bundleRoot "postgres-image.tar"
$composeTarget = Join-Path $bundleRoot "docker-compose.offline.yml"
$readmeTarget = Join-Path $bundleRoot "README-OFFLINE.txt"

Write-Host "Exportando $AppImage -> $appTar"
docker save -o $appTar $AppImage
if ($LASTEXITCODE -ne 0) {
  throw "No fue posible exportar la imagen de Centinela."
}

Write-Host "Exportando $DbImage -> $dbTar"
docker save -o $dbTar $DbImage
if ($LASTEXITCODE -ne 0) {
  throw "No fue posible exportar la imagen de Postgres."
}

Copy-Item "docker-compose.offline.yml" $composeTarget -Force

$instructions = @"
Bundle offline de Centinela
===========================

Archivos:
- centinela-image.tar
- postgres-image.tar
- docker-compose.offline.yml
- artifacts/

Pasos en el servidor sin internet:
1. Copia esta carpeta completa al servidor.
2. Entra a la carpeta del bundle.
3. Carga las imagenes:
   docker load -i centinela-image.tar
   docker load -i postgres-image.tar
4. Si necesitas cambiar secretos o credenciales, edita docker-compose.offline.yml antes de levantarlo.
5. Levanta los servicios:
   docker compose -f docker-compose.offline.yml up -d
6. Revisa estado:
   docker compose -f docker-compose.offline.yml ps
   docker compose -f docker-compose.offline.yml logs -f web

Notas:
- La carpeta ./artifacts queda montada como volumen para salidas del sistema.
- La BD usa un volumen Docker llamado postgres_data.
- El servicio migrate aplica las migraciones antes de levantar web/workers.
"@

Set-Content -Path $readmeTarget -Value $instructions -Encoding UTF8

Write-Host ""
Write-Host "Bundle generado en: $bundleRoot"
Write-Host "Incluye imagen de app, imagen de postgres y compose offline autocontenido."
