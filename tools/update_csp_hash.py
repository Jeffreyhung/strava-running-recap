#!/usr/bin/env python3
"""Refresh the script hash in index.html's Content-Security-Policy.

The CSP allows only the one inline <script> block, by its SHA-256 hash.
Run this from the repo root after every edit to that script:

    python3 tools/update_csp_hash.py

Without it the browser refuses to run the script and the page is dead.
"""
import base64, hashlib, re, sys

PATH = 'index.html'
CSP = ("default-src 'none'; script-src 'sha256-%s'; "
       "style-src 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; img-src 'self' blob: data:; "
       "connect-src 'none'; worker-src 'self'; manifest-src 'self'; "
       "base-uri 'none'; form-action 'none'")
TAG = '<meta http-equiv="Content-Security-Policy" content="%s">\n'
ANCHOR = '<meta charset="utf-8">\n'

s = open(PATH, encoding='utf-8', newline='').read()
scripts = re.findall(r'<script\b[^>]*>(.*?)</script>', s, re.S)
if len(scripts) != 1:
    sys.exit('expected exactly one <script> block, found %d' % len(scripts))
digest = base64.b64encode(hashlib.sha256(scripts[0].encode('utf-8')).digest()).decode()
tag = TAG % (CSP % digest)
old = re.search(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n', s)
if old:
    new = s[:old.start()] + tag + s[old.end():]
elif ANCHOR in s:
    new = s.replace(ANCHOR, ANCHOR + tag, 1)
else:
    sys.exit('no CSP tag and no charset tag to put one after')
if new == s:
    print('hash already current: sha256-' + digest)
else:
    open(PATH, 'w', encoding='utf-8', newline='').write(new)
    print('updated: sha256-' + digest)
