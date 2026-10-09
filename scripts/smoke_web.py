"""Starts the built web host, checks honest foundation health and terminates it."""
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

root=Path(__file__).resolve().parents[1]
dotnet=os.environ.get('DOTNET_EXE','dotnet')
process=subprocess.Popen([dotnet,str(root/'src/BrandTracker.Web/bin/Release/net10.0/BrandTracker.Web.dll'),
    '--urls','http://127.0.0.1:5088'],cwd=root/'src/BrandTracker.Web')
try:
    for attempt in range(60):
        try:
            with urllib.request.urlopen('http://127.0.0.1:5088/health/live',timeout=1) as response:
                assert response.status==200
                assert json.load(response)['status']=='alive'
            break
        except (urllib.error.URLError, TimeoutError):
            if process.poll() is not None:
                raise RuntimeError('Web host exited before liveness')
            time.sleep(.5)
    else:
        raise RuntimeError('Web liveness timeout')
    try:
        urllib.request.urlopen('http://127.0.0.1:5088/health/ready',timeout=5)
        raise AssertionError('Foundation must not claim ready for a nonexistent MVP')
    except urllib.error.HTTPError as error:
        assert error.code==503
        assert json.load(error)['status']=='not_ready'
    with urllib.request.urlopen('http://127.0.0.1:5088/api/v1/status',timeout=5) as response:
        assert json.load(response)['stage']=='foundation'
    with urllib.request.urlopen('http://127.0.0.1:5088/',timeout=5) as response:
        html=response.read().decode('utf-8')
        assert 'Brand Tracker' in html and 'Acme Demo' in html and '<form' in html
    print('Host smoke PASS: live=200, readiness=503, Blazor website renders synthetic metrics and form')
finally:
    process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)
