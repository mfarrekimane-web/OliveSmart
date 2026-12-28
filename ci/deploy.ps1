param([Parameter(Mandatory)][ValidateSet('Build','Deploy','Check')][string]$Action)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$dir = Join-Path $env:USERPROFILE 'OliveSmart-fixtures'
$config = Join-Path $dir 'deploy.env'
if (!(Test-Path $config)) { throw "Missing $config" }
$flags = @('--env-file',$config,'-f','compose.yaml','-f','compose.monitoring.yaml','-f','compose.deploy.yaml','--profile','monitoring','--profile','varietes')
$cpu = Join-Path $dir 'deploy.cpu.yaml'
if (Test-Path $cpu) { $flags += @('-f',$cpu) }
function Invoke-Stack {
    docker compose @flags @args
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed: $args" }
}
Invoke-Stack config --quiet
if ($Action -eq 'Build') {
    $env:COMPOSE_PARALLEL_LIMIT = '1'
    Invoke-Stack build frontend api-gateway orchard-inventory-service tree-detection-service
    return
}
if ($Action -eq 'Deploy') {
    Invoke-Stack up -d --no-build --wait --wait-timeout 360
    return
}
function Assert-Deployment {
    $services = @(Invoke-Stack config --services)
    $running = @(Invoke-Stack ps --status running --services)
    foreach ($service in $services) {
        if ($service -notin $running) { throw "$service is not running" }
    }
    foreach ($service in 'api-gateway','tree-detection-service','orchard-inventory-service') {
        $health = Invoke-Stack exec -T prometheus wget -T 5 -t 1 -qO- "http://${service}:9091/actuator/health"
        if (($health | ConvertFrom-Json).status -ne 'UP') { throw "$service is not ready" }
    }
    $site = 'http://127.0.0.1:5173'
    $html = (Invoke-WebRequest -UseBasicParsing $site -TimeoutSec 5).Content
    if ($html -notmatch 'src="(/assets/[^"]+\.js)"') { throw 'Missing React bundle' }
    $bundle = $Matches[1]
    if (!(Get-Content frontend/dist/index.html -Raw).Contains($bundle)) { throw 'Old frontend deployed' }
    $js = Invoke-WebRequest -UseBasicParsing "$site$bundle" -TimeoutSec 5
    if ($js.Headers['Content-Type'] -notmatch 'javascript') { throw 'Invalid React bundle' }
    $oidc = Invoke-RestMethod 'http://localhost:8180/realms/olivesmart/.well-known/openid-configuration' -TimeoutSec 5
    if (!$oidc.authorization_endpoint) { throw 'Keycloak unavailable' }
    foreach ($probe in @{'/api/detections/jobs'=405;'/api/inventory/parcels/test'=405;'/api/varieties/predict'=401}.GetEnumerator()) {
        $code = curl.exe -s -o NUL --max-time 5 -w '%{http_code}' "$site$($probe.Key)"
        if ($code -ne "$($probe.Value)") { throw "Unexpected HTTP $code for $($probe.Key)" }
    }
    $dash = Invoke-RestMethod 'http://localhost:3000/api/dashboards/uid/olivesmart' -TimeoutSec 5
    if (!$dash.dashboard.panels) { throw 'Dashboard unavailable' }
    $query = Invoke-RestMethod 'http://localhost:3000/api/datasources/proxy/uid/olivesmart-prom/api/v1/query?query=up' -TimeoutSec 5
    $up = @($query.data.result | Where-Object { $_.value[1] -eq '1' } | ForEach-Object { $_.metric.job })
    foreach ($job in 'prometheus','gateway','keycloak','inventaire','comptage') {
        if ($job -notin $up) { throw "Waiting for $job metrics" }
    }
    $report = @{checkedAt=(Get-Date).ToString('o');commit=$env:GIT_COMMIT;services=$running;targets=$up;bundle=$bundle;status='OK'}
    $report | ConvertTo-Json | Set-Content deployment-health.json -Encoding UTF8
    Write-Host "Deployment OK: $($running.Count) services, $($up.Count) targets, $bundle"
}
Remove-Item -LiteralPath ./deployment-health.json -ErrorAction SilentlyContinue
$deadline = (Get-Date).AddMinutes(4)
while ($true) {
    try { Assert-Deployment; break }
    catch {
        if ((Get-Date) -ge $deadline) { throw }
        Write-Warning $_.Exception.Message
        Start-Sleep 10
    }
}
