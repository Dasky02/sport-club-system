[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9_-]*$')][string]$Project,
    [switch]$Trust
)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..'
$id = docker ps --filter "label=com.docker.compose.project=$Project" --filter "label=com.docker.compose.service=proxy" --format '{{.ID}}'
if ($LASTEXITCODE -ne 0 -or @($id).Count -ne 1) { throw 'Expected one running Caddy proxy.' }
$directory = New-Item -ItemType Directory -Force -Path (Join-Path $root '.verification')
$file = Join-Path $directory.FullName "$Project-root.crt"
docker cp "${id}:/data/caddy/pki/authorities/local/root.crt" $file
if ($LASTEXITCODE -ne 0) { throw 'Unable to export local certificate.' }
$cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new($file)
$cert | Select-Object Subject, Thumbprint, NotAfter
if ($Trust -and $PSCmdlet.ShouldContinue("Trust this CA for ALL sites in the current Windows account? $($cert.Thumbprint)", "Local Caddy CA") -and $PSCmdlet.ShouldProcess($cert.Thumbprint, 'Trust root CA')) {
    Import-Certificate -FilePath $file -CertStoreLocation Cert:\CurrentUser\Root
}
