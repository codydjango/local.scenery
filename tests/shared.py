"""Two people, two browsers, one server. Starts the real server code locally. Run: python3 tests/shared.py"""
import functools, http.server, json, os, pathlib, secrets, shutil, signal, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME") or shutil.which("google-chrome") or shutil.which("chromium")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def check(ok, what):
    print("ok  " if ok else "FAIL", what)
    if not ok: raise SystemExit(1)


def free():
    with socket.socket() as s: s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


port, keep = free(), tempfile.mkdtemp()
API = f"http://127.0.0.1:{port}"


def call(method, path, body=None, who=None, raw=False):
    h = {"authorization": f"Bearer {who[0]}.{who[1]}"} if who else {}
    data = body if raw else json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(urllib.request.Request(API + path, data, h, method=method), timeout=20) as r: b = r.read(); return r.status, b if raw is None else json.loads(b)
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())


def serve():
    log = open(os.path.join(keep, "log"), "a")
    p = subprocess.Popen(["npx", "wrangler", "dev", "-c", str(ROOT / "server/wrangler.jsonc"), "--port", str(port), "--ip", "127.0.0.1", "--inspector-port", str(free()), "--persist-to", keep], cwd=ROOT, stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True, env={**os.environ, "WRANGLER_SEND_METRICS": "false", "CI": "1"})
    for _ in range(120):
        try: call("GET", "/data"); return p
        except OSError: time.sleep(.5)
    stop(p); raise SystemExit("The server did not start:\n" + open(os.path.join(keep, "log")).read()[-3000:])


def stop(p):
    try: os.killpg(p.pid, signal.SIGTERM); p.wait(10)
    except (ProcessLookupError, subprocess.TimeoutExpired): pass
    # The server itself can outlive the command that started it by a moment, and the next one needs its port
    for _ in range(50):
        with socket.socket() as k:
            if k.connect_ex(("127.0.0.1", port)): return
        time.sleep(.2)
    try: os.killpg(p.pid, signal.SIGKILL)
    except ProcessLookupError: pass


def copy():
    """The daily safety copy, made while one band is taken down, another is covered and there is one poster"""
    def run(name, last="", *more):
        r = subprocess.run(["node", str(ROOT / "scripts/save-copy.mjs"), API, os.path.join(keep, name), os.path.join(keep, last or "none"), *more], capture_output=True, text=True)
        return r.returncode, (r.stdout.split() or [""])[-1]
    check(run("copy1") == (0, "new"), "copy: it can be made")
    c = pathlib.Path(keep, "copy1"); words = "".join(f.read_text() for f in c.glob("*.json"))
    check("Test Loft" in words and "Test Boss" in words and len(list(c.glob("pictures/*.jpg"))) == 1, "copy: it has what people added, with pictures")
    check(not any(x in words for x in ("Server Band", "Hidden Band", "my real name", '"seen"')), "copy: nothing covered, taken down or private is in it")
    check(run("copy2", "copy1") == (0, "same"), "copy: nothing new, nothing saved")
    a = json.loads((c / "about.json").read_text()); (c / "about.json").write_text(json.dumps({**a, "rev": a["rev"] + 1}))
    check(run("copy3", "copy1")[0] == 1 and not pathlib.Path(keep, "copy3").exists(), "copy: a server that lost data does not replace a good copy")
    (c / "about.json").write_text(json.dumps({**a, "rev": a["rev"] - 1, "things": a["things"] * 3}))
    check(run("copy4", "copy1")[0] == 1 and run("copy5", "copy1", "--anyway") == (0, "new"), "copy: much less than before needs a person to say so")


def rules():
    """What a browser that ignores the page's own checks can and cannot do"""
    def person(name, **more):
        me = ("a" + secrets.token_hex(8), secrets.token_hex(32))
        s, r = call("PUT", "/docs/accounts/" + me[0], {"name": name, "agreed": 5, **more}, me); assert s == 200, r
        return me
    def band(name, who, **more):
        i = "c" + secrets.token_hex(8)
        return (i, *call("PUT", "/docs/posts/" + i, {"type": "band", "city": "vancouver", "band": name, "from": 2001, "to": 2003, "with": [], "note": "", "by": who[0], **more}, who))
    def docs(who=None): return {c: dict(l) for c, l in call("GET", "/data", who=who)[1]["docs"].items()}
    boss = person("Test Boss"); guest = person("Test Guest", curator=True, css=""); other = person("Test Other")
    a = docs()["accounts"]
    check(a[boss[0]].get("curator") and not a[guest[0]].get("curator"), "server: only the first account starts as a curator, whatever is asked for")
    check(call("PUT", "/docs/accounts/" + boss[0], {"name": "Mine Now"}, (boss[0], guest[1]))[0] == 403, "server: nobody can act as another account without its key")
    check(call("PUT", "/docs/accounts/" + guest[0], {"curator": True}, guest)[0] == 403, "server: a guest cannot make themselves a curator")
    i, s, r = band("Server Band", guest, by=other[0], at=5)
    p = docs()["posts"][i]; check(s == 200 and p["by"] == guest[0] and p["at"] > 1e12, "server: author and time come from the server")
    check(call("DELETE", "/docs/posts/" + i, who=other)[0] == 403 and call("PUT", "/docs/posts/" + i, {"type": "band", "city": "vancouver", "band": "X", "from": 2001}, guest)[0] == 403, "server: nobody can remove or rewrite somebody else's band")
    check(band("Nowhere Band", guest, city="atlantis")[1] == 403 and band("Old Band", guest, **{"from": 1066})[1] == 403, "server: the city and years have to make sense")
    check(band("Montreal Band", boss, city="montreal")[1] == 200 and call("PUT", "/docs/cities/montreal", {"name": "Montréal"}, boss)[0] == 403, "server: Montreal takes bands and cannot be added again")
    check(call("PUT", "/docs/vouches/post-" + i + "__" + guest[0], {"target": "post-" + i}, guest)[0] == 403, "server: nobody vouches for their own")
    check(call("PUT", "/docs/reviews/post-" + i, {"result": "down"}, guest)[0] == 403, "server: a guest cannot take things down")
    check(call("PUT", "/docs/secrets/x", {"a": 1}, guest)[0] == 403, "server: unknown kinds of things are refused")
    s, r = call("PUT", "/docs/flags/post-" + i + "__" + other[0], {"target": "post-" + i, "reason": "private", "note": "my real name"}, other); assert s == 200, r
    seen, mine, bossy = docs(), docs(guest), docs(boss)
    check("Server Band" not in json.dumps(seen) and "Server Band" in json.dumps(mine), "server: a covered band's words are only sent to its author")
    check("my real name" not in json.dumps(seen) + json.dumps(mine) and other[0] not in json.dumps(mine["flags"]) and "my real name" in json.dumps(bossy), "server: only curators see who flagged what")
    s, r = call("PUT", "/docs/reviews/post-" + i, {"result": "down", "breach": "out"}, boss); assert s == 200, r
    check(band("Back Again", guest)[1] == 403, "server: an account that is out stays out")
    ids = [band(f"Band {k}", other)[1] for k in range(21)]
    check(ids[:20] == [200] * 20 and ids[20] == 403, "server: twenty things can wait for a vouch, not more")
    h = band("Hidden Band", boss)[0]; call("PUT", f"/docs/flags/post-{h}__{other[0]}", {"target": "post-" + h, "reason": "cruel", "note": ""}, other)
    r = {"type": "room", "about": "room", "city": "vancouver", "name": "Test Loft", "kind": "Loft", "hood": "", "from": 2001, "to": 2004, "open": True, "bands": ["Test Band"], "note": ""}
    j = "c" + secrets.token_hex(8); s, e = call("PUT", "/docs/posts/" + j, r, boss); d = docs()["posts"].get(j, {})
    check(s == 200 and d["to"] is None and d["name"] == "Test Loft", "server: a room can be added")
    check(call("POST", "/pictures", b"<svg onload=alert(1)>", boss, raw=True)[0] == 400, "server: only photos are taken")
    s, r = call("POST", "/pictures", b"\xff\xd8\xff" + b"0" * 99, boss, raw=True); pic = r["id"]
    poster = {"city": "vancouver", "bands": ["Test Band"], "year": 2001, "img": pic}
    check(call("PUT", "/docs/posters/ptest001", poster, boss)[0] == 200 and call("GET", "/pictures/" + pic, raw=None)[0] == 200, "server: a poster and its picture are kept")
    copy()
    call("DELETE", "/docs/posters/ptest001", who=boss)
    check(call("GET", "/pictures/" + pic)[0] == 404, "server: removing a poster removes the picture")


def people():
    site = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "site")))
    threading.Thread(target=site.serve_forever, daemon=True).start()
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        def browser(to=None):
            c = b.new_context(viewport={"width": 390, "height": 780}, has_touch=True); lib = ROOT / "node_modules"
            c.route("**/npm/graphology*/**", lambda r: r.fulfill(path=lib / "graphology/dist/graphology.umd.min.js"))
            c.route("**/npm/sigma*/**", lambda r: r.fulfill(path=lib / "sigma/dist/sigma.min.js"))
            g = c.new_page(); g.on("pageerror", lambda e: errors.append(str(e)))
            g.goto(to or f"http://127.0.0.1:{site.server_port}/?server={port}"); g.wait_for_timeout(2500); return g
        def close(g):
            if g.locator("#x").is_visible(): g.click("#x")
        def click(g, q): g.locator(q).first.click(); g.wait_for_timeout(500)
        def look(g): g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(900)
        def addband(g, name):
            close(g); click(g, "#addb"); click(g, "[data-k=band]")
            if g.locator("[data-act=sign]").count(): click(g, "[data-act=sign]")
            g.fill("#f-name", name); g.fill("#f-from", "2003"); click(g, "[data-act=saveband]"); g.wait_for_timeout(600)
        def finds(g, q): close(g); g.fill("#find", q); g.wait_for_timeout(150); ok = "Nothing by" not in g.inner_text("#hits"); g.fill("#find", ""); return ok
        cities = lambda g: g.eval_on_selector_all("#cities > *", "l => l.map(e => e.innerText)")

        ann, bob = browser(), browser()
        check("shared with everyone" in ann.inner_text("#where"), "the page says that things are shared")
        click(ann, "#mine"); check("trusted curator" in ann.inner_text("#sheet"), "the first person to arrive is the curator")
        click(ann, "#x"); click(ann, "#addb"); click(ann, "[data-k=cities]"); click(ann, "#sheet [data-k=city]")
        if ann.locator("[data-act=sign]").count(): click(ann, "[data-act=sign]")
        ann.fill("#f-city", "Halifax"); click(ann, "[data-act=savecity]"); addband(ann, "Test Raccoons")
        look(bob); check("Halifax" in cities(bob), "a city added in one browser is listed in another")
        bob.locator("#cities a", has_text="Halifax").click(); bob.wait_for_timeout(500); check(finds(bob, "raccoons"), "and so is its band")
        addband(bob, "Nasty Name Band"); look(ann); check(finds(ann, "nasty"), "and the other way round")
        click(bob, "#mine"); check(bob.locator("[data-be]").count() == 0, "nobody is offered somebody else's account")
        close(ann); click(ann, "#queue"); click(ann, "#sheet [data-vouch^=post]"); look(bob); click(bob, "#x"); click(bob, "#mine")
        check("needs a vouch" not in bob.inner_text("#sheet").lower(), "a vouch in one browser shows in the other")
        close(bob); click(bob, "#wall"); click(bob, "[data-act=add]"); bob.set_input_files("#f-img", {"name": "p.png", "mimeType": "image/png", "buffer": bob.screenshot()})
        bob.type("#q-bands", "test raccoons"); bob.keyboard.press("Enter"); click(bob, "[data-act=save]"); bob.wait_for_timeout(1000)
        look(ann); close(ann); click(ann, "#wall"); ann.wait_for_timeout(800)
        check(ann.evaluate("[...document.querySelectorAll('#sheet img')].some(i=>i.naturalWidth>0)"), "a poster is there for everyone")
        if os.environ.get("SHOT"): ann.screenshot(path=os.environ["SHOT"] + ".png")
        close(bob); click(bob, "#mine"); name = bob.inner_text("#mine"); click(bob, "[data-act=backup]"); link, code = bob.eval_on_selector_all("[data-copy]", "l => l.map(e => e.dataset.copy)")
        check(bob.locator("#qr path").count() == 2 and "Nasty" not in link and len(code) == 84, "an account can be shown as a picture, a link and a code")
        if os.environ.get("SHOT"): bob.locator("#sheet").evaluate("e => e.style.height = '100%'"); bob.screenshot(path=os.environ["SHOT"] + "-backup.png")
        tab = browser(link); check("key=" not in tab.url and tab.inner_text("#mine") == "You" and name in tab.inner_text("#sheet"), "opening the link asks first, and takes the key out of the address")
        if os.environ.get("SHOT"): tab.screenshot(path=os.environ["SHOT"] + "-arrive.png")
        click(tab, "[data-act=adopt]"); tab.wait_for_timeout(700); check(tab.inner_text("#mine") == name, "yes makes it the same account on both")
        addband(tab, "Second Screen"); look(bob); bob.locator("#cities a", has_text="Vancouver").click(); bob.wait_for_timeout(500); check(finds(bob, "second screen"), "and it can add things from there")
        tab.reload(); tab.wait_for_timeout(2500); check(tab.inner_text("#mine") == name, "it is still there after a reload")
        new = browser(); click(new, "#mine"); guest = new.inner_text("#mine"); click(new, "[data-k=have]")
        swap = code[:-1] + ("0" if code[-1] != "0" else "1")
        new.fill("#f-key", swap); click(new, "[data-act=useit]"); check("mistyped" in new.inner_text("#err"), "a mistyped code is caught")
        other = new.evaluate("import('./keys.js').then(k => k.unpack(%s)).then(async x => (await import('./keys.js')).pack(x.id, 'ab'.repeat(32)))" % json.dumps(code))
        new.fill("#f-key", other); click(new, "[data-act=useit]"); new.wait_for_timeout(400); check("No account here matches" in new.inner_text("#err") and new.inner_text("#mine") == guest, "a wrong key gets nobody in")
        new.fill("#f-key", code.lower()); click(new, "[data-act=useit]"); new.wait_for_timeout(700)
        check(new.inner_text("#mine") == name and new.locator("[data-be]", has_text=guest).count() == 1, "a typed code works, and the account that was there is kept")
        for x in (tab, new): x.context.close()
        global server
        stop(server); look(ann); check("cannot be reached" in ann.inner_text("#where"), "the page says when the server is away")
        addband(ann, "Lost Band"); check("could not be reached" in ann.inner_text("#err"), "and does not pretend to save")
        server = serve(); look(ann); check("shared with everyone" in ann.inner_text("#where"), "it picks up again by itself")
        ann.reload(); ann.wait_for_timeout(2500)
        check(finds(ann, "raccoons") and finds(ann, "nasty") and ann.inner_text("#mine") != "You", "everything is still there after the server restarts")
        check(not errors, "no script errors " + " ".join(errors[:2])); b.close()


# The two parts need nothing from each other: run one with "rules" or "people", or both with no argument
part = sys.argv[1] if len(sys.argv) > 1 else ""
if not part:
    runs = [subprocess.Popen([sys.executable, __file__, x]) for x in ("rules", "people")]
    raise SystemExit(max([r.wait() for r in runs]))
server = serve()
try: {"rules": rules, "people": people}[part]()
finally: stop(server); shutil.rmtree(keep, ignore_errors=True)
