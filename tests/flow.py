"""Goes through the site as several people, with stand-in storage. Run: python3 tests/flow.py"""
import functools, http.server, os, pathlib, shutil, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
MOCK = """(()=>{const L=()=>JSON.parse(sessionStorage.db||'{}'),W=d=>sessionStorage.db=JSON.stringify(d),cbs={};
const snap=c=>({metadata:{fromCache:false},docs:Object.entries(L()[c]||{}).map(([id,d])=>({id,data:()=>d}))}),fire=c=>(cbs[c]||[]).forEach(f=>f(snap(c)));
const db={doc:p=>{const[c,i]=p.split('/');return{set:async d=>{const a=L();(a[c]||={})[i]=d;W(a);setTimeout(()=>fire(c),5)},delete:async()=>{const a=L();delete a[c][i];W(a);setTimeout(()=>fire(c),5)}}},collection:c=>({onSnapshot:f=>{(cbs[c]||=[]).push(f);setTimeout(()=>f(snap(c)),20)}})};
window.claude={use:async n=>n==='db'?db:{upload:async()=>({id:'t'}),delete:async()=>{}}}})()"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def check(ok, what):
    print("ok  " if ok else "FAIL", what)
    if not ok: raise SystemExit(1)


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "site")))
threading.Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    c = b.new_context(viewport={"width": 390, "height": 780}, has_touch=True)
    c.add_init_script(MOCK)
    lib = ROOT / "node_modules"
    c.route("**/npm/graphology*/**", lambda r: r.fulfill(path=lib / "graphology/dist/graphology.umd.min.js"))
    c.route("**/npm/sigma*/**", lambda r: r.fulfill(path=lib / "sigma/dist/sigma.min.js"))
    g = c.new_page(); errors, asked = [], []
    g.on("pageerror", lambda e: errors.append(str(e))); g.on("request", lambda r: asked.append(r.url))
    g.goto(f"http://127.0.0.1:{server.server_port}/"); g.wait_for_timeout(2500)
    w = lambda ms=350: g.wait_for_timeout(ms)
    text = lambda: g.inner_text("#sheet")
    title = lambda: g.inner_text("#sheet h2").lower()

    def close():
        if g.locator("#x").is_visible(): g.click("#x")
    def newguest():
        close(); g.click("#mine"); w(); g.click("[data-act=newguest]"); w(); return g.inner_text("#mine")
    def be(name):
        close(); g.click("#mine"); w(); g.locator("[data-be]", has_text=name).click(); w()
    def find(q):
        close(); g.fill("#find", ""); g.fill("#find", q); w(150)
        if "Nothing by" in g.inner_text("#hits"): g.fill("#find", ""); return False
        g.locator("#hits button").first.click(); w(); return True
    def sign():
        if g.locator("[data-act=sign]").count(): g.click("[data-act=sign]"); w()
    def addband(name, frm="2003", shared=None):
        close(); g.click("#addb"); w(); g.click("[data-k=band]"); w(); sign()
        g.fill("#f-name", name); g.fill("#f-from", frm)
        if shared: g.type("#q-with", shared); w(); g.locator("[data-pk] .sug button").first.click(); w()
        g.click("[data-act=saveband]"); w(600)
    def flag(reason):
        g.locator("#sheet [data-flag^=post]").first.click(); w(); g.click(f"[data-reason={reason}]"); w()

    g.click("#mine"); w(); curator = g.inner_text("#mine")
    check("trusted curator" in text(), "the first account is a trusted curator")
    ann = newguest()
    addband("Test Raccoons", shared="black ric")
    check(title() == "test raccoons" and "Black Rice" in text(), "a guest adds a band, linked through the lookup")
    check("Shared members with" in text() and "needs a vouch" in text(), "the link is between bands and needs a vouch")
    addband("Test Racoons"); check("Did you mean" in g.inner_text("#err"), "a near miss is caught before saving")
    find("the doers"); g.click("[data-differ]"); w(); g.fill("#f-from", "2001"); g.fill("#f-to", "2006"); g.fill("#f-text", "I was at the first show."); g.click("[data-act=savediffer]"); w()
    check(title() == "we heard you", "someone who remembers it differently gets a receipt")

    be(curator); find("raccoons"); g.locator("[data-vouch^=post]").first.click(); w()
    check("needs a vouch" not in text().lower(), "a curator's vouch settles it")
    close(); g.click("#queue"); w(); g.click("[data-settle]"); w(); sign(); g.fill("#f-why2", "Two people were there."); g.click("[data-rule=changed]"); w(600)
    check("2001 to 2006" in text(), "a settled disagreement changes the years")
    g.click("[data-hist]"); w(); check("2003 to 2007" in text(), "the history keeps what it used to say")

    bob = newguest(); addband("Nasty Name Band"); ann2 = newguest()
    find("nasty name"); flag("cruel"); check(not find("nasty name"), "a cruelty flag covers it at once")
    be(curator); close(); g.click("#queue"); w(); out = g.locator("[data-breach=out]").first; out.click(); w(); out.click(); w()
    be(bob); check("This account is out" in text(), "harassment removes the account the first time")

    be(curator); g.click("[data-k=edit]"); w(); sign(); n = len(asked)
    g.fill("#f-css", "@import 'https://evil.test/a.css';:host{position:fixed!important;inset:0}body{display:none}.profile{position:fixed;inset:0;width:300vw;background:u\\72l(https://evil.test/b.png)}.name{background:ur/**/l(https://evil.test/c.png)}")
    g.click("[data-act=saveme]"); w(600)
    escaped = g.evaluate("""()=>{const B=document.getElementById('box'),r=B.getBoundingClientRect();let n=0;for(let y=5;y<innerHeight;y+=15)for(let x=5;x<innerWidth;x+=15)if(B.contains(document.elementFromPoint(x,y))&&(x<r.left||x>r.right||y<r.top||y>r.bottom))n++;return n}""")
    check(not escaped and not [u for u in asked[n:] if "evil" in u], "profile CSS stays in its box and loads nothing")

    g.reload(); w(2500); check(find("raccoons") and g.evaluate("document.documentElement.scrollWidth") == 390, "everything is there after a reload, with no sideways scroll")
    # A copy with no server, such as the staging site: things are kept in the browser
    c2 = b.new_context(viewport={"width": 390, "height": 780}, has_touch=True)
    c2.route("**/npm/graphology*/**", lambda r: r.fulfill(path=lib / "graphology/dist/graphology.umd.min.js"))
    c2.route("**/npm/sigma*/**", lambda r: r.fulfill(path=lib / "sigma/dist/sigma.min.js"))
    g = c2.new_page(); g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(f"http://127.0.0.1:{server.server_port}/"); g.wait_for_timeout(2500)
    check("stays in this browser" in g.inner_text("#where"), "a copy with no server says things stay in the browser")
    addband("Test Raccoons")
    close(); g.click("#wall"); w(); g.click("[data-act=add]"); w()
    pic = g.screenshot(); g.set_input_files("#f-img", {"name": "poster.png", "mimeType": "image/png", "buffer": pic})
    g.type("#q-bands", "doers"); g.keyboard.press("Enter"); g.click("[data-act=save]"); w(1200)
    g.reload(); g.wait_for_timeout(2500)
    check(find("raccoons"), "and keeps a band after a reload")
    close(); g.click("#wall"); w(800)
    check(g.evaluate("[...document.querySelectorAll('#sheet img')].some(i=>i.naturalWidth>0)"), "and a poster picture")
    if os.environ.get("SHOT"): close(); g.screenshot(path=os.environ["SHOT"])
    check(g.evaluate("document.documentElement.scrollWidth") == 390, "with no sideways scroll")

    check(not errors, "no script errors " + " ".join(errors[:2]))
    b.close()
