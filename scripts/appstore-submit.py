#!/usr/bin/env python3
"""Attach this version's build to its App Store version and submit it for review.

    ./scripts/appstore-submit.py 2.42.0 --dry-run   # say what it would do
    ./scripts/appstore-submit.py 2.42.0             # do it

Uses the repo's App Store Connect key and helpers (scripts/xcode-cloud.py).
Stops, changing nothing, unless the version is editable, a VALID build of
the same marketing version exists, and What's New is set in every locale.
"""
import importlib.util
import json
import pathlib
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("xc", ROOT / "scripts" / "xcode-cloud.py")
xc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(xc)

version = sys.argv[1]
dry = "--dry-run" in sys.argv


def send(method, path, body):
    req = urllib.request.Request(
        xc.BASE + path,
        data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + xc.token(), "Content-Type": "application/json"},
        method=method,
    )
    try:
        with urllib.request.urlopen(req, context=xc.CTX) as r:
            t = r.read()
            return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path} -> HTTP {e.code}: {e.read().decode()[:1500]}")


app = next(a for a in xc.call("/v1/apps?limit=10")["data"]
           if a["attributes"]["bundleId"] == "com.hassan.prayerapp")
app_id = app["id"]

vers = xc.call(f"/v1/apps/{app_id}/appStoreVersions?filter[platform]=IOS"
               f"&filter[versionString]={version}&include=build")["data"]
if not vers:
    sys.exit(f"no App Store version {version} — run appstore-metadata --create {version} first")
v = vers[0]
state = v["attributes"].get("appStoreState") or v["attributes"].get("appVersionState")
print(f"version {version}: {v['id']} state={state} releaseType={v['attributes'].get('releaseType')}")
if state not in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "READY_FOR_REVIEW"):
    sys.exit(f"not editable/submittable in state {state}")

# The build: newest upload whose preReleaseVersion is this marketing version.
res = xc.call(f"/v1/builds?filter[app]={app_id}&limit=30&sort=-uploadedDate&include=preReleaseVersion"
              "&fields[builds]=version,processingState,uploadedDate,preReleaseVersion,usesNonExemptEncryption"
              "&fields[preReleaseVersions]=version")
pre = {i["id"]: i["attributes"]["version"] for i in res.get("included", [])}
build = None
for b in res["data"]:
    rel = (b.get("relationships", {}).get("preReleaseVersion") or {}).get("data")
    if rel and pre.get(rel["id"]) == version:
        build = b
        break
if not build:
    sys.exit(f"no build of {version} in App Store Connect yet")
ba = build["attributes"]
print(f"build {ba['version']} ({build['id']}): {ba['processingState']}, uploaded {ba['uploadedDate']}, "
      f"usesNonExemptEncryption={ba.get('usesNonExemptEncryption')}")
if ba["processingState"] != "VALID":
    sys.exit("build not VALID yet — ask again when processing finishes")

# What's New in every locale of the version.
locs = xc.call(f"/v1/appStoreVersions/{v['id']}/appStoreVersionLocalizations?limit=50")["data"]
missing = [l["attributes"]["locale"] for l in locs if not (l["attributes"].get("whatsNew") or "").strip()]
for l in locs:
    if l["attributes"]["locale"] in ("en-US", "sv", "ar-SA"):
        print(f"--- What's New ({l['attributes']['locale']}):\n{l['attributes'].get('whatsNew')}")
if missing:
    sys.exit(f"What's New is empty in: {', '.join(missing)} — run appstore-metadata first")
words = " ".join((l["attributes"].get("whatsNew") or "") for l in locs).lower()
for w in ("android", "google play", "play store", "f-droid"):
    if w in words:
        sys.exit(f"What's New names '{w}' — refusing")

attached = ((v.get("relationships", {}).get("build") or {}).get("data") or {}).get("id")
print(f"attached build now: {attached}")
if dry:
    print("dry run: would attach the build (if needed), create a review submission, add the version, and submit")
    sys.exit(0)

if attached != build["id"]:
    send("PATCH", f"/v1/appStoreVersions/{v['id']}/relationships/build",
         {"data": {"type": "builds", "id": build["id"]}})
    print(f"attached build {ba['version']}")

# One open (unsubmitted) review submission for iOS, or a new one.
open_subs = xc.call(f"/v1/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS"
                    "&filter[state]=READY_FOR_REVIEW&limit=5")["data"]
if open_subs:
    sub_id = open_subs[0]["id"]
    print(f"using open review submission {sub_id}")
else:
    sub = send("POST", "/v1/reviewSubmissions", {"data": {
        "type": "reviewSubmissions", "attributes": {"platform": "IOS"},
        "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})
    sub_id = sub["data"]["id"]
    print(f"created review submission {sub_id}")

items = xc.call(f"/v1/reviewSubmissions/{sub_id}/items?limit=10")["data"]
has_version = any(((i.get("relationships", {}).get("appStoreVersion") or {}).get("data") or {}).get("id") == v["id"]
                  for i in items)
if not has_version:
    send("POST", "/v1/reviewSubmissionItems", {"data": {
        "type": "reviewSubmissionItems",
        "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": v["id"]}}}}})
    print("added the version to the submission")

done = send("PATCH", f"/v1/reviewSubmissions/{sub_id}", {"data": {
    "type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
print(f"submitted: state={done['data']['attributes'].get('state')}")
