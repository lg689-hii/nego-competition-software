"""Access D1 and R2 only via the Cloudflare Container outbound handler."""

import httpx


def fetch(path, method="GET", body=None):
    response = httpx.request(
        method,
        "http://storage.accord.internal" + path,
        content=body,
        timeout=30,
        trust_env=False,
    )
    return response.raise_for_status()
