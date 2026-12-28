$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:JM_AERIAL=(Resolve-Path ../frontend/public/exemple-oliveraie.jpg).Path
foreach ($photo in @($env:JM_ONE,$env:JM_TWO)) { if (!(Test-Path -LiteralPath $photo -PathType Leaf)) {throw 'Photo manquante'} }
$base='http://127.0.0.1:8180'
$api="$base/admin/realms/olivesmart"
function Get-AdminHeader {
    $t=Invoke-RestMethod "$base/realms/master/protocol/openid-connect/token" -Method Post -Body @{client_id='admin-cli';grant_type='password';username=$env:KEYCLOAK_ADMIN;password=$env:KEYCLOAK_ADMIN_PASSWORD}
    @{Authorization="Bearer $($t.access_token)"}
}
$headers=Get-AdminHeader
$role=Invoke-RestMethod "$api/roles/agriculteur" -Headers $headers
$env:JM_USER='jm-'+[guid]::NewGuid().ToString('N')+'-'
$env:JM_PASSWORD=[guid]::NewGuid().ToString('N')+'Ab2!'
$created=@()
try {
    foreach ($i in 0..9) {
        $name=$env:JM_USER+$i
        $body=@{username=$name;enabled=$true;email="$name@example.invalid";emailVerified=$true;firstName='Test';lastName='JMeter';groups=@('/exploitation-a');credentials=@(@{type='password';value=$env:JM_PASSWORD;temporary=$false})} | ConvertTo-Json -Depth 5
        $response=Invoke-WebRequest -UseBasicParsing "$api/users" -Headers $headers -Method Post -ContentType application/json -Body $body
        $id=([string]$response.Headers.Location).Split('/')[-1]
        $created+=[guid]::Parse($id)
        Invoke-RestMethod "$api/users/$id/role-mappings/realm" -Headers $headers -Method Post -ContentType application/json -Body ('[' + (ConvertTo-Json -InputObject @{id=[string]$role.id;name=[string]$role.name} -Compress) + ']')
    }
    $folder="results/"+(Get-Date -Format yyyyMMdd-HHmmss)
    if ($env:BUILD_NUMBER) { $folder="results/build-$env:BUILD_NUMBER" }
    New-Item -ItemType Directory -Path $folder | Out-Null
    Write-Output $folder
    $javaArgs=@('-Xmx384m','-jar',"$env:JMETER_HOME/bin/ApacheJMeter.jar",'-n','-t','olive.jmx','-l',"$folder/data.jtl",'-j',"$folder/run.log",'-e','-o',"$folder/html")
    $adminSecret=$env:KEYCLOAK_ADMIN_PASSWORD
    $env:KEYCLOAK_ADMIN_PASSWORD=$null
    try { & java @javaArgs } finally { $env:KEYCLOAK_ADMIN_PASSWORD=$adminSecret }
    $exitCode=$LASTEXITCODE
    $rows=Import-Csv "$folder/data.jtl"
    if ($exitCode -ne 0 -or $rows.Count -ne 43 -or ($rows | Where-Object success -ne 'true')) {throw 'Performance run incomplete or failed'}
} finally {
    $headers=Get-AdminHeader
    foreach ($id in $created) { Invoke-RestMethod "$api/users/$id" -Headers $headers -Method Delete }
    $env:JM_PASSWORD=$null
}


