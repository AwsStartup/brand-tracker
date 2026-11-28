"""One JSON request per process. The .NET gateway owns the hard process-tree deadline."""
import argparse
import asyncio
import contextlib
import json
import os
import sys

from protocol import MAX_WIRE, SOURCES, CrawlError, classify, error_response, validate_request


async def execute(provider, request):
    validate_request(request, provider)
    from providers import fetch
    return await asyncio.wait_for(fetch(provider, request), timeout=40)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=SOURCES, required=True)
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--config")
    args = parser.parse_args()
    if args.config:
        os.environ["BT_CRAWL_CONFIG"] = args.config
    if args.probe:
        from providers import readiness
        print(json.dumps(readiness(args.provider)))
        return
    request = {}
    try:
        wire = sys.stdin.buffer.read(128001)
        if len(wire) > 128000:
            raise CrawlError("GatewayPayloadTooLarge")
        request = json.loads(wire)
        if not isinstance(request, dict):
            request = {}
            raise CrawlError("GatewayInvalidPayload")
        # Third-party libraries print diagnostics; never put them on protocol stdout or logs.
        with open(os.devnull, "w") as sink, contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
            result = asyncio.run(execute(args.provider, request))
        output = json.dumps(result, ensure_ascii=True, separators=(",", ":"))
        if len(output) > MAX_WIRE:
            raise CrawlError("GatewayPayloadTooLarge")
    except Exception as error:
        output = json.dumps(error_response(request, classify(error)))
    sys.stdout.write(output)


if __name__ == "__main__":
    main()
