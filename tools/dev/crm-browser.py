"""Run CRM browser QA against a disposable SQL database, never the local product DB."""
from pathlib import Path
import os
import re
import socket
import subprocess
import time
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'artifacts/ui-check/crm-workspace'


def main():
    values = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines()
                  if '=' in line and not line.lstrip().startswith('#'))
    database = 'BrandTrackerUiTest_' + uuid.uuid4().hex
    if not re.fullmatch(r'BrandTrackerUiTest_[a-f0-9]{32}', database):
        raise RuntimeError('Invalid disposable database name')
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 5189))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    subprocess.run([str(ROOT / 'scripts/dotnet.sh'), 'build', 'backend/src/TopProblem.Api', '-c', 'Release',
                    '-p:UseAppHost=false', '--nologo'], cwd=ROOT, check=True)
    env = {**os.environ, 'ASPNETCORE_ENVIRONMENT': 'Development',
           'ConnectionStrings__BrandTracker': 'Server=127.0.0.1,' + values.get('BRANDTRACKER_SQL_PORT', '14333') +
           ';Database=' + database + ';User Id=sa;Password=' + values['SQL_SA_PASSWORD'] + ';TrustServerCertificate=True',
           'LocalSettings__Enabled': 'false', 'Database__AutoMigrate': 'true', 'Jobs__Enabled': 'false',
           'Business__Enabled': 'true', 'Business__CheckoutEnabled': 'false', 'Intelligence__Enabled': 'false',
           'LiveResearch__Enabled': 'false', 'Logging__LogLevel__Default': 'Warning',
           'Business__DataProtectionPath': '/tmp/brandtracker-crm-ui-keys-' + uuid.uuid4().hex,
           'BRANDTRACKER_CRM_TEST_URL': 'http://127.0.0.1:5189', 'BRANDTRACKER_CRM_TEST_DISPOSABLE': '1'}
    process = None
    try:
        with (OUTPUT / 'server.log').open('w') as log:
            process = subprocess.Popen([str(ROOT / 'scripts/dotnet.sh'),
                                        str(ROOT / 'backend/src/TopProblem.Api/bin/Release/net10.0/TopProblem.Api.dll'),
                                        '--urls', 'http://127.0.0.1:5189'], cwd=ROOT / 'backend/src/TopProblem.Api',
                                       env=env, stdout=log, stderr=subprocess.STDOUT)
            for attempt in range(120):
                if process.poll() is not None:
                    raise RuntimeError('Disposable CRM server did not boot; inspect artifacts/ui-check/crm-workspace/server.log')
                try:
                    with urllib.request.urlopen('http://127.0.0.1:5189/health/ready', timeout=2) as response:
                        if response.status == 200:
                            break
                except (OSError, TimeoutError):
                    time.sleep(.5)
            else:
                raise RuntimeError('Disposable CRM readiness timeout')
            result = subprocess.run(['node', 'frontend/tests/crm-workspace-ui.cjs'], cwd=ROOT, env=env)
            if result.returncode:
                raise RuntimeError('CRM browser QA failed; inspect artifacts/ui-check/crm-workspace')
            # Attest the effects independently of DOM/API rendering.
            query = ('SET NOCOUNT ON; USE [' + database + ']; SELECT '
                     '(SELECT COUNT(*) FROM CrmBrands) Brands, (SELECT COUNT(*) FROM CrmCases) Cases, '
                     '(SELECT COUNT(*) FROM CrmActions) Actions, (SELECT COUNT(*) FROM CrmEvidence) Evidence, '
                     '(SELECT COUNT(*) FROM CrmActivities) Activities;')
            print(sql(query), flush=True)
    finally:
        if process is not None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        # Only this generated database is disposable; named product volumes are untouched.
        sql("IF DB_ID(N'" + database + "') IS NOT NULL BEGIN ALTER DATABASE [" + database +
            "] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [" + database + "]; END;")


def sql(query):
    container = subprocess.run(['docker', 'compose', '-p', 'brandtracker', '--env-file', str(ROOT / '.env'),
                                '-f', str(ROOT / 'compose.yaml'), '-f', str(ROOT / 'infra/docker/compose.local.yaml'),
                                'ps', '-q', 'sql'], cwd=ROOT, text=True, capture_output=True, check=True).stdout.strip()
    if not container:
        raise RuntimeError('Local SQL container not running')
    command = 'SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b'
    return subprocess.run(['docker', 'exec', '-i', container, 'bash', '-c', command], input=query,
                          text=True, capture_output=True, check=True).stdout.strip()


if __name__ == '__main__':
    main()
