# Run the backend test suite against a real PostgreSQL 16 (Windows PowerShell version of
# scripts/test_postgres.sh). Run it from backend\ :
#
#   .\scripts\test_postgres.ps1                  whole suite
#   .\scripts\test_postgres.ps1 -m postgres      only the PostgreSQL-specific tests
#
# Needs Docker Desktop. It starts a throwaway postgres:16 container on a free local port,
# applies the Alembic migrations, runs pytest against it, and removes the container.
#
# To use a database you already have instead (it must be EMPTY and disposable), set
# $env:TEST_DATABASE_URL first; Docker is then not needed.

$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if ($env:PYTHON) { $py = $env:PYTHON }
elseif (Test-Path ".venv\Scripts\python.exe") { $py = ".venv\Scripts\python.exe" }
else { $py = "python" }

$container = $null
try {
    if ($env:TEST_DATABASE_URL) {
        $env:DATABASE_URL = $env:TEST_DATABASE_URL
        Write-Host "Using the database in TEST_DATABASE_URL."
    }
    else {
        if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
            Write-Error "Docker is not installed. Install Docker Desktop, or set TEST_DATABASE_URL to an empty PostgreSQL database."
            exit 2
        }
        $container = "skilldna-pgtest-$PID"
        Write-Host "Starting postgres:16 ($container)..."
        docker run -d --name $container `
            -e POSTGRES_USER=skilldna -e POSTGRES_PASSWORD=skilldna -e POSTGRES_DB=skilldna_test `
            -p "127.0.0.1::5432" postgres:16 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "docker run failed" }

        $ready = $false
        foreach ($i in 1..60) {
            docker exec $container pg_isready -U skilldna -d skilldna_test *> $null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
            Start-Sleep -Seconds 1
        }
        if (-not $ready) { throw "PostgreSQL did not become ready within 60 seconds" }

        $mapping = (docker port $container 5432/tcp | Select-Object -First 1)
        $port = $mapping.Split(":")[-1]
        $env:DATABASE_URL = "postgresql://skilldna:skilldna@127.0.0.1:$port/skilldna_test"
    }

    # Build the schema with the real migrations, not create_all, so they are what gets tested.
    $env:DB_BOOTSTRAP = "migrate"
    $env:RATE_LIMIT_ENABLED = "0"

    Write-Host "Applying migrations..."
    & $py -m app.db_bootstrap
    if ($LASTEXITCODE -ne 0) { throw "migrations failed" }

    Write-Host "Running pytest against PostgreSQL..."
    & $py -m pytest -q @args
    $code = $LASTEXITCODE
}
finally {
    if ($container) { docker rm -f $container *> $null }
}
exit $code
