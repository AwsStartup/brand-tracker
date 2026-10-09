"""Operator auth/CSRF/URL enqueue/read isolation smoke. No Reddit network access or real data."""
import http.cookiejar
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from html.parser import HTMLParser

base = os.environ.get('BRANDTRACKER_WEB_URL', 'http://127.0.0.1:8081')
key = os.environ['BRANDTRACKER_OPERATOR_KEY']
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def request(path, values=None):
    data = urllib.parse.urlencode(values).encode() if values is not None else None
    try:
        with client.open(base + path, data=data, timeout=15) as response:
            return response.status, response.read().decode(), response.geturl(), response.headers
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode(), error.geturl(), error.headers

class Inputs(HTMLParser):
    def __init__(self, html):
        super().__init__(); self.values = {}; self.feed(html)
    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'input' and attrs.get('type') == 'hidden':
            self.values[attrs['name']] = attrs.get('value', '')

status, html, url, _ = request('/reddit')
assert status == 200 and '/operator/login' in url, (status, url)
login = Inputs(html).values
assert request('/operator/login', {'accessKey': key})[0] == 400
assert request('/operator/login', {**login, 'accessKey': 'invalid-key-with-at-least-32-characters'})[0] == 401
status, html, url, _ = request('/operator/login', {**login, 'accessKey': key})
assert status == 200 and url.endswith('/reddit'), (status, url)
fields = Inputs(html).values
fields.pop('accessKey', None)
token = fields['__RequestVerificationToken']
assert request('/api/reddit/runs', {'url': 'https://redd.it/abc123', 'requestId': str(uuid.uuid4())})[0] == 400
form = {'__RequestVerificationToken': token, 'url': 'https://127.0.0.1/comments/abc123', 'requestId': str(uuid.uuid4())}
assert request('/api/reddit/runs', form)[0] == 400
form['url'] = 'https://www.reddit.com/r/synthetic_demo/comments/abc123/contract_test/'
assert request('/api/reddit/runs', {**form, 'tenantId': str(uuid.uuid4())})[0] == 400
status, html, url, headers = request('/api/reddit/runs', form)
assert status == 200 and url.endswith(form['requestId']), (status, url, html[:200])
assert 'no-store' in headers.get('Cache-Control', '')
status, body, _, _ = request('/api/reddit/runs/' + form['requestId'])
run = json.loads(body)['run']
assert status == 200 and run['status'] == 'queued' and run['documents'] == 0
assert run['url'] == 'https://www.reddit.com/comments/abc123/'
assert request('/api/reddit/runs', form)[0] == 200  # browser retry is idempotent
assert request('/api/reddit/runs/' + str(uuid.uuid4()))[0] == 404
assert request('/operator/logout', {'__RequestVerificationToken': token})[0] == 200
assert '/operator/login' in request('/reddit')[2]
status, _, url, _ = request('/api/reddit/runs/' + form['requestId'])
assert status == 401 or '/operator/login' in url
print('Reddit Web PASS: operator cookie, CSRF, URL allowlist, rejected client tenant, atomic enqueue/replay, scoped read, logout; no source requests')
