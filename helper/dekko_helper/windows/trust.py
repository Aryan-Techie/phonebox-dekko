"""Windows keeps only some of the certificates it trusts on the computer, and fetches another one when a program of its own
first meets it. Python only looks at those that are there. So when it does not know who vouches for a site, Windows' own curl
goes there once, and from then on Python knows too."""
import os
import ssl
import subprocess
import urllib.error
import urllib.request
from urllib.parse import urlsplit


def fetch(request, timeout):
    try:
        return urllib.request.urlopen(request, timeout=timeout)
    except urllib.error.URLError as error:
        if not isinstance(error.reason, ssl.SSLCertVerificationError):
            raise
    # only the site's name, nothing of what is asked. If Windows does not trust the site either, the second try fails like the first
    site = urlsplit(getattr(request, "full_url", request)).netloc.rpartition("@")[2]
    curl = os.path.join(os.environ["SystemRoot"], "System32", "curl.exe")
    subprocess.run([curl, "--silent", "--head", "--max-time", "10", "--output", "NUL", f"https://{site}/"], creationflags=0x08000000, check=False)
    urllib.request.install_opener(None)      # the one that was made before still has the old list
    return urllib.request.urlopen(request, timeout=timeout)
