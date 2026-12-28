import json, time, urllib.request, urllib.parse

baths = [["tamina-therme","Tamina Therme, Bad Ragaz, Switzerland"],["therme-vals","7132 Therme, Vals, Switzerland"],["huerlimannbad-zurich","Thermalbad & Spa Zürich, Brandschenkestrasse 150, Zürich, Switzerland"],["fortyseven-baden","Fortyseven, Kurplatz 3, Baden, Switzerland"],["rigi-kaltbad","Mineralbad & Spa Rigi Kaltbad, Weggis, Switzerland"],["bogn-engiadina-scuol","Bogn Engiadina, Scuol, Switzerland"],["leukerbad-therme","Leukerbad Therme, Leukerbad, Switzerland"],["walliser-alpentherme","Walliser Alpentherme, Leukerbad, Switzerland"],["brigerbad","Thermalbad Brigerbad, Brig-Glis, Switzerland"],["bains-de-saillon","Les Bains de Saillon, Saillon, Switzerland"],["bains-de-lavey","Les Bains de Lavey, Lavey-les-Bains, Switzerland"],["bains-dovronnaz","Les Bains d'Ovronnaz, Leytron, Switzerland"],["grands-bains-heremence","Les Grands Bains d'Hérémence, Hérémence, Switzerland"],["anzere-spa","Anzère Spa & Wellness, Ayent, Switzerland"],["salina-maris","Salina Maris, Breiten, Mörel-Filet, Switzerland"],["bains-de-la-gruyere","Les Bains de la Gruyère, Charmey, Switzerland"],["yverdon-les-bains","Centre Thermal, Yverdon-les-Bains, Switzerland"],["bains-de-cressy","Bains de Cressy, Confignon, Switzerland"],["bains-de-villars","Bains de Villars, Villars-sur-Ollon, Switzerland"],["sole-uno-rheinfelden","Sole Uno, Rheinfelden, Switzerland"],["solebad-eden-rheinfelden","Hotel Eden im Park, Rheinfelden, Switzerland"],["aquabasilea","Aquabasilea, Pratteln, Switzerland"],["bad-schinznach","Bad Schinznach, Schinznach-Bad, Switzerland"],["therme-zurzach","Therme Zurzach, Bad Zurzach, Switzerland"],["solbad-schoenbuehl","Solbad & Spa Schönbühl, Urtenen-Schönbühl, Switzerland"],["bernaqua","Bernaqua, Bern, Switzerland"],["solbad-beatus-merligen","Hotel Beatus, Merligen, Switzerland"],["mineralbad-samedan","Mineralbad & Spa Samedan, Samedan, Switzerland"],["ovaverva-st-moritz","Ovaverva, St. Moritz, Switzerland"],["mineralbad-andeer","Mineralbad Andeer, Andeer, Switzerland"],["bogn-sedrun","Bogn Sedrun, Tujetsch, Switzerland"],["alpenquell-samnaun","Erlebnisbad Alpenquell, Samnaun, Switzerland"],["h2lai-lenzerheide","H2Lai, Lenzerheide, Switzerland"],["bellavita-pontresina","Bellavita Erlebnisbad und Spa, Pontresina, Switzerland"],["termali-salini-locarno","Termali Salini & Spa, Locarno, Switzerland"],["splash-spa-tamaro","Splash e Spa Tamaro, Rivera, Switzerland"],["saentispark","Säntispark, Abtwil, Switzerland"],["mineralheilbad-st-margrethen","Mineralheilbad St. Margrethen, St. Margrethen, Switzerland"],["thermalbad-valens","Kliniken Valens, Valens, Switzerland"],["heilbad-unterrechstein","Appenzeller Heilbad Unterrechstein, Grub, Switzerland"],["alpamare","Alpamare, Pfäffikon, Switzerland"],["swiss-holiday-park","Swiss Holiday Park, Morschach, Switzerland"],["bad-ramsach","Bad Ramsach, Läufelfingen, Switzerland"],["sihlpark-wellness","Sihlpark, Schindellegi, Switzerland"],["badeparadies-schwarzwald","Badeparadies Schwarzwald, Titisee-Neustadt, Germany"],["vita-classica","Vita Classica, Bad Krozingen, Germany"],["cassiopeia-therme","Cassiopeia Therme, Badenweiler, Germany"],["balinea-thermen","Balinea Thermen, Bad Bellingen, Germany"],["aqualon-therme","Aqualon Therme, Bad Säckingen, Germany"],["bodensee-therme-konstanz","Bodensee-Therme Konstanz, Konstanz, Germany"],["bodensee-therme-ueberlingen","Bodensee-Therme Überlingen, Überlingen, Germany"],["meersburg-therme","Meersburg Therme, Meersburg, Germany"],["therme-lindau","Therme Lindau, Lindau, Germany"],["solemar-bad-duerrheim","Solemar, Bad Dürrheim, Germany"],["caracalla-therme","Caracalla Therme, Baden-Baden, Germany"],["aqua-dome-laengenfeld","Aqua Dome, Längenfeld, Austria"],["alpentherme-ehrenberg","Alpentherme Ehrenberg, Reutte, Austria"],["qc-terme-bagni-vecchi","QC Terme Bagni Vecchi, Valdidentro, Italy"],["qc-terme-bagni-nuovi","QC Terme Bagni Nuovi, Valdidentro, Italy"],["qc-terme-pre-saint-didier","QC Terme Pré Saint Didier, Pré-Saint-Didier, Italy"],["qc-terme-san-pellegrino","QC Terme San Pellegrino, San Pellegrino Terme, Italy"],["terme-merano","Therme Meran, Meran, Italy"]]
out = {}
for bid, query in baths:
    url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + urllib.parse.quote(query)
    req = urllib.request.Request(url, headers={"User-Agent": "ThermeMap-Builder/1.0 (https://coolsolutions.ch)"})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data:
            out[bid] = {"lat": round(float(data[0]["lat"]), 5), "lng": round(float(data[0]["lon"]), 5), "display": data[0].get("display_name", "")[:80]}
        else:
            # fallback: try town only
            parts = query.split(", ")
            q2 = ", ".join(parts[1:]) if len(parts) > 1 else query
            url2 = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + urllib.parse.quote(q2)
            req2 = urllib.request.Request(url2, headers={"User-Agent": "ThermeMap-Builder/1.0 (https://coolsolutions.ch)"})
            time.sleep(1.05)
            with urllib.request.urlopen(req2, timeout=10) as resp2:
                data2 = json.loads(resp2.read().decode("utf-8"))
            if data2:
                out[bid] = {"lat": round(float(data2[0]["lat"]), 5), "lng": round(float(data2[0]["lon"]), 5), "display": "FALLBACK:" + data2[0].get("display_name", "")[:70]}
            else:
                out[bid] = None
    except Exception as e:
        out[bid] = {"error": str(e)}
    time.sleep(1.05)

with open("/workspace/thermemap/data/coords.json", "w") as f:
    json.dump(out, f, indent=2)

found = sum(1 for v in out.values() if v and "lat" in v and not v["display"].startswith("FALLBACK:"))
fallback = sum(1 for v in out.values() if v and "lat" in v and v["display"].startswith("FALLBACK:"))
missing = [k for k, v in out.items() if not v or "lat" not in v]
print(f"Geocoded: {found} exact, {fallback} fallback, {len(missing)} missing: {missing}")
for k, v in out.items():
    if v and v.get("display", "").startswith("FALLBACK:"):
        print("  FALLBACK:", k, v)
