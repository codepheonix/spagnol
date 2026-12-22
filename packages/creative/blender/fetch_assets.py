#!/usr/bin/env python3
"""Downloads CC0 assets from Poly Haven through its public API and writes a manifest: every asset with its authors, licence and source."""
import json, os, sys, time, urllib.request
A = os.environ.get("IGERALD_3D_ASSETS", os.path.expanduser("~/.cache/igerald-creative/assets"))
def get(u, raw=False):
    r = urllib.request.Request(u, headers={"User-Agent": "iGerald-research/1.0"}); d = urllib.request.urlopen(r, timeout=120).read(); return d if raw else json.loads(d)
def save(url, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path) or os.path.getsize(path) == 0: open(path, "wb").write(get(url, raw=True))
    return os.path.getsize(path)
TEX = {"wool_boucle": "2k", "rough_linen": "2k", "brown_leather": "2k", "leather_white": "2k", "velour_velvet": "2k", "oak_veneer_01": "2k", "walnut_veneer_02": "2k", "wood_floor": "2k", "laminate_floor_02": "2k", "white_plaster_02": "2k", "painted_plaster_wall": "2k", "marble_01": "2k", "concrete_floor_02": "2k", "poly_wool_herringbone": "2k"}
MOD = {"modern_coffee_table_01": "2k", "modern_coffee_table_02": "2k", "potted_plant_01": "2k", "potted_plant_02": "2k", "potted_plant_04": "2k", "ceramic_vase_01": "1k", "ceramic_vase_03": "1k", "decorative_book_set_01": "1k", "side_table_01": "1k", "throw_pillows_01": "2k", "modern_ceiling_lamp_01": "1k", "Ottoman_01": "2k"}
HDR = {"photo_studio_loft_hall": "2k", "studio_small_08": "2k", "kloofendal_48d_partly_cloudy_puresky": "2k", "belfast_sunset_puresky": "2k", "brown_photostudio_02": "2k"}
man = []
def info(k, kind):
    i = get(f"https://api.polyhaven.com/info/{k}")
    return {"id": k, "kind": kind, "name": i["name"], "authors": list(i.get("authors", {}).keys()), "licence": "CC0 1.0 (public domain dedication; commercial use allowed, no attribution required)", "licence_source": "https://polyhaven.com/license", "page": f"https://polyhaven.com/a/{k}", "published": time.strftime("%Y-%m-%d", time.gmtime(i.get("date_published", 0))), "fetched": time.strftime("%Y-%m-%d")}
for k, res in TEX.items():
    try:
        f = get(f"https://api.polyhaven.com/files/{k}"); m = info(k, "texture"); m["files"] = {}
        for ch in ("Diffuse", "nor_gl", "Rough", "Displacement", "AO"):
            if ch in f and res in f[ch]:
                e = f[ch][res].get("jpg") or f[ch][res].get("png"); ext = e["url"].rsplit(".", 1)[1]; p = f"{A}/tex/{k}/{ch}.{ext}"; save(e["url"], p); m["files"][ch] = p
        m["resolution"] = res; man.append(m); print("tex", k, list(m["files"]))
    except Exception as e: print("FAILED", k, str(e)[:100])
for k, res in MOD.items():
    try:
        f = get(f"https://api.polyhaven.com/files/{k}"); g = f["gltf"][res]["gltf"]; m = info(k, "model"); d = f"{A}/mod/{k}"; size = save(g["url"], f"{d}/{k}.gltf")
        for rel, e in g.get("include", {}).items(): size += save(e["url"], f"{d}/{rel}")
        m["files"] = {"gltf": f"{d}/{k}.gltf"}; m["resolution"] = res; m["bytes"] = size; man.append(m); print("mod", k, size // 1000, "kB")
    except Exception as e: print("FAILED", k, str(e)[:100])
for k, res in HDR.items():
    try:
        f = get(f"https://api.polyhaven.com/files/{k}"); e = f["hdri"][res]["hdr"]; m = info(k, "hdri"); p = f"{A}/hdr/{k}.hdr"; m["bytes"] = save(e["url"], p); m["files"] = {"hdr": p}; m["resolution"] = res; man.append(m); print("hdr", k)
    except Exception as e: print("FAILED", k, str(e)[:100])
json.dump(man, open(f"{A}/manifest.json", "w"), indent=1); print(len(man), "assets in the manifest")
