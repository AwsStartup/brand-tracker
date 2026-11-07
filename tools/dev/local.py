"""Local Docker/SQL lifecycle. Secrets stay in ignored files and child-process environments."""
from pathlib import Path
import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
ENV = ROOT / '.env'
COMPOSE = ['docker', 'compose', '-p', 'brandtracker', '--env-file', str(ENV),
           '-f', str(ROOT / 'compose.yaml'), '-f', str(ROOT / 'infra/docker/compose.local.yaml')]


def settings():
    return dict(line.split('=', 1) for line in ENV.read_text().splitlines()
                if '=' in line and not line.lstrip().startswith('#'))


def run(args, capture=False, env=None):
    return subprocess.run(args, cwd=ROOT, env=env, check=True,
                          text=True, stdout=subprocess.PIPE if capture else None).stdout


def initialize():
    if not ENV.exists():
        text = (ROOT / '.env.example').read_text()
        values = {'SQL_SA_PASSWORD': 'Bt1!' + secrets.token_hex(20),
                  'BRANDTRACKER_API_KEY': secrets.token_hex(32), 'ACCEPT_SQL_EULA': 'Y'}
        for key, value in values.items():
            text = text.replace(key + '=\n', key + '=' + value + '\n')
        ENV.write_text(text)
        ENV.chmod(0o600)
        print('Created private .env for SQL Server Developer local development.')
    values = settings()
    if not all(values.get(key) for key in ['SQL_SA_PASSWORD', 'BRANDTRACKER_API_KEY', 'ACCEPT_SQL_EULA']):
        raise SystemExit('Complete SQL_SA_PASSWORD, BRANDTRACKER_API_KEY and ACCEPT_SQL_EULA in .env.')
    return values


def sql(query):
    # The password is expanded only inside the container; it never enters the host command line.
    return run(COMPOSE + ['exec', '-T', 'sql', '/bin/bash', '-c',
        'export SQLCMDPASSWORD="$MSSQL_SA_PASSWORD"; exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -h -1 -W -Q "$1"',
        'brandtracker-sql', query], capture=True).strip()


def wait_ready():
    for _ in range(90):
        try:
            with urllib.request.urlopen('http://127.0.0.1:5188/health/ready', timeout=3) as response:
                if response.status == 200:
                    return
        except Exception:
            time.sleep(2)
    raise SystemExit('API did not become ready. Inspect: ./scripts/dev.sh logs')


def bootstrap(values):
    database = values.get('BRANDTRACKER_DATABASE', 'BrandTracker')
    if not database.replace('_', '').isalnum():
        raise SystemExit('Use an alphanumeric local database name, optionally containing underscores.')
    count = sql(f'SET NOCOUNT ON; SELECT COUNT(*) FROM [{database}].dbo.BusinessUsers WHERE Role=\'Admin\';')
    if count == '0':
        run(COMPOSE + ['run', '--rm', '--no-deps', 'api', '--bootstrap-admin'])
    container = run(COMPOSE + ['ps', '-q', 'api'], capture=True).strip()
    destination = ROOT / '.secrets/local-admin.txt'
    destination.parent.mkdir(mode=0o700, exist_ok=True)
    try:
        run(['docker', 'cp', container + ':/app/state/admin-bootstrap.txt', str(destination)], capture=True)
        destination.chmod(0o600)
        print('Administrator credentials: .secrets/local-admin.txt')
    except subprocess.CalledProcessError:
        print('Existing administrator preserved; no bootstrap credential file was available.')


def dotnet():
    candidates = [Path.home() / '.local/share/brandtracker/dotnet/dotnet', Path('/tmp/brandtracker-dotnet/dotnet')]
    if shutil.which('dotnet'):
        candidates.append(Path(shutil.which('dotnet')))
    for candidate in candidates:
        if candidate.exists():
            sdks = subprocess.run([str(candidate), '--list-sdks'], capture_output=True, text=True).stdout
            if any(line.startswith('10.') for line in sdks.splitlines()):
                return str(candidate)
    raise SystemExit('Install .NET SDK 10 to run host tests. Docker startup does not need the host SDK.')


def sync_sessions():
    directory = ROOT / '.secrets/native-search'
    files = [directory / (source + '.json') for source in ['facebook', 'threads', 'tiktok', 'youtube', 'reddit']]
    files = [file for file in files if file.exists()]
    if not files:
        print('No saved sessions. First run: node tools/native-search/session.cjs <platform>')
        return
    for file in files:
        if file.is_symlink() or file.stat().st_size > 1_000_000:
            raise SystemExit('Refusing an unsafe native session file.')
        state = json.loads(file.read_text())
        if not isinstance(state, dict) or not isinstance(state.get('cookies'), list) or not isinstance(state.get('origins'), list):
            raise SystemExit('Invalid native session; create it again using session.cjs.')
    container = run(COMPOSE + ['ps', '-q', 'api'], capture=True).strip()
    if not container:
        raise SystemExit('Start BrandTracker with ./scripts/dev.sh up before syncing sessions.')
    uid = run(COMPOSE + ['exec', '-T', 'api', 'id', '-u'], capture=True).strip()
    if not uid.isdigit():
        raise SystemExit('Cannot determine the application user.')
    for file in files:
        target = '/app/state/native-search/' + file.name
        temporary = target + '.incoming-' + secrets.token_hex(8)
        try:
            run(['docker', 'cp', str(file), container + ':' + temporary], capture=True)
            run(['docker', 'exec', '--user', '0', container, 'chown', uid + ':' + uid, temporary], capture=True)
            run(['docker', 'exec', '--user', '0', container, 'chmod', '600', temporary], capture=True)
            run(['docker', 'exec', '--user', '0', container, 'mv', temporary, target], capture=True)
        finally:
            run(['docker', 'exec', '--user', '0', container, 'rm', '-f', temporary], capture=True)
        print(file.stem + ': session copied privately; verify access with doctor.cjs.')


def main():
    parser = argparse.ArgumentParser(description='BrandTracker local development')
    parser.add_argument('command', choices=['setup', 'up', 'down', 'status', 'logs', 'test', 'sql-version', 'host-config', 'sync-sessions'])
    args = parser.parse_args()
    values = initialize()
    if args.command in ['setup', 'up']:
        run(COMPOSE + ['up', '--build', '-d', '--wait', '--wait-timeout', '240'])
        wait_ready()
        bootstrap(values)
        print('BrandTracker: http://127.0.0.1:5188')
        print('SQL Server: 127.0.0.1:' + values.get('BRANDTRACKER_SQL_PORT', '14333'))
    elif args.command == 'down':
        run(COMPOSE + ['down'])  # Named volumes are deliberately preserved.
    elif args.command == 'status':
        run(COMPOSE + ['ps'])
    elif args.command == 'logs':
        run(COMPOSE + ['logs', '--tail', '100', 'api', 'sql'])
    elif args.command == 'sql-version':
        print(sql('SET NOCOUNT ON; SELECT @@VERSION;'))
    elif args.command == 'sync-sessions':
        sync_sessions()
    elif args.command in ['test', 'host-config']:
        port = values.get('BRANDTRACKER_SQL_PORT', '14333')
        base = f'Server=127.0.0.1,{port};User Id=sa;Password={values["SQL_SA_PASSWORD"]};TrustServerCertificate=True'
        if args.command == 'host-config':
            target = ROOT / 'backend/src/TopProblem.Api/appsettings.Local.json'
            data = json.loads(target.read_text()) if target.exists() else {}
            data['ConnectionStrings'] = {'BrandTracker': base + ';Database=' + values.get('BRANDTRACKER_DATABASE', 'BrandTracker')}
            data['Database'] = {'AutoMigrate': True}
            data['Business'] = {**data.get('Business', {}), 'DataProtectionPath': str(ROOT / '.secrets/host-keys')}
            target.write_text(json.dumps(data, indent=2) + '\n')
            target.chmod(0o600)
            print('Wrote ignored host settings. Stop Docker api before starting dotnet on port 5188.')
        else:
            env = {**os.environ, 'TOPPROBLEM_TEST_SQL': base + ';Database=master',
                   'DOTNET_CLI_TELEMETRY_OPTOUT': '1'}
            run([dotnet(), 'test', 'BrandTracker.slnx', '--nologo', '--logger',
                 'trx;LogFileName=brandtracker-sql.trx', '--results-directory', str(ROOT / 'artifacts/test-results')], env=env)
            run(['node', '--test', *[str(p) for p in (ROOT / 'frontend/tests').glob('*.test.cjs')]])
            run(['python3', '-m', 'unittest', 'discover', '-s', 'tools/research-evaluation', '-v'])


if __name__ == '__main__':
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(f'Command failed (exit {error.returncode}). Inspect logs; credentials remain in .env.') from None
