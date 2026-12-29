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
    # Memories were taken off the site. Any that are already stored stay stored, and out of sight
    g.evaluate("""()=>{const a=JSON.parse(sessionStorage.db),by=Object.keys(a.accounts)[0],o={type:'memory',city:'vancouver',year:2004,text:'An old story',human:true,at:1,by};
        a.posts.c1={...o,about:'band',name:'The Doers'};a.posts.c2={...o,about:'room',name:'Sugar Refinery'};a.flags={...a.flags,f1:{target:'post-c1',by:'x',reason:'wrong',note:'',at:1}};sessionStorage.db=JSON.stringify(a)}""")
    waiting = g.inner_text("#queue"); g.reload(); w(2500)
    check(g.inner_text("#queue") == waiting, "a stored memory asks nobody for a vouch or a review")
    for q in ("the doers", "sugar refinery"):
        find(q); check("An old story" not in text() and "Add a memory" not in text(), "no memories on the page of " + q)
        if g.locator("[data-hist]").count(): g.locator("[data-hist]").first.click(); w(); check("memory" not in text().lower().replace("from memory", ""), "or in its history")
    close(); g.click("#addb"); w(); check("A room" in text() and "memory" not in text().lower(), "and no way to add one")
    check(g.evaluate("!!JSON.parse(sessionStorage.db).posts.c1"), "but it is not deleted")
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
    # Cities: a registered account adds one, and it is listed once it has a band
    cities = lambda: g.eval_on_selector_all("#cities > *", "l => l.map(e => e.innerText)")
    def openadd(): close(); g.click("#addb"); w(); g.click("[data-k=cities]"); w()
    def addcity(name):
        openadd(); g.click("#sheet [data-k=city]"); w(); sign(); g.fill("#f-city", name); g.click("[data-act=savecity]"); w(500)
    def goto(name): close(); g.locator("#cities a", has_text=name).click(); w(500)
    check(cities() == ["Vancouver", "Montreal"], "two cities ship with the site")
    newguest(); openadd()
    check("Only registered accounts" in text(), "an account that has not signed the code cannot add a city")
    addcity("Québec")
    check(cities() == ["Québec", "Montreal", "Vancouver"] and "joins the list" in text(), "a registered account adds a city and is asked for its first band")
    close(); check("No bands in Québec yet" in g.inner_text("#msg"), "an empty city says so")
    goto("Vancouver"); check(cities() == ["Vancouver", "Montreal"], "a city with no bands is not listed")
    addcity("Montréal"); check("already here" in g.inner_text("#err"), "a city that ships with the site is not added twice")
    addcity("quebec"); check("already here" in g.inner_text("#err"), "the same city is not added twice")
    addcity("Constructor"); check(cities()[0] == "Constructor", "an odd city name is fine")
    openadd(); g.locator("[data-dropcity=constructor]").click(); w(); g.locator("[data-dropcity=constructor]").click(); w(500)
    check(cities() == ["Vancouver", "Montreal"], "removing an empty city leads back to Vancouver")
    openadd(); g.locator("#sheet a", has_text="Québec").click(); w(500)
    close(); g.click("#addb"); w(); g.click("[data-k=band]"); w(); g.type("#f-name", "black rice"); w()
    check("Known from Vancouver" in text(), "a band from another city is recognised")
    g.fill("#f-from", "2004"); g.fill("#f-to", "2007"); g.type("#q-with", "the doers"); g.keyboard.press("Enter"); w(); g.click("[data-act=saveband]"); w(600)
    check("Also in" in text() and "2000 to 2005" in text(), "a band can be in two cities, with years that overlap")
    check(g.inner_text("#count").startswith("1 band"), "a band it shared members with stays in its own city")
    addband("Late Arrivals", "2019"); g.wait_for_timeout(300)
    check(g.inner_text("#year") == "2019", "the years stretch to fit an added city's bands")
    addcity("Calgary"); addband("Test Prairie Band")
    check(cities() == ["Calgary", "Montreal", "Québec", "Vancouver"], "the current city comes first, the rest from A to Z")
    goto("Vancouver"); check(cities() == ["Vancouver", "Calgary", "Montreal", "Québec"] and not find("late arrivals"), "each city has its own map")
    find("black rice"); check("2004 to 2007" in text() and "2000 to 2005" in text(), "years in one city leave the other alone")
    g.locator("#sheet [data-city=quebec]").first.click(); w(500)
    check(title() == "black rice" and cities()[0] == "Québec", "its page leads to the other city")
    g.reload(); g.wait_for_timeout(2500); check(cities()[0] == "Québec", "a city has its own address")
    if os.environ.get("SHOT"): close(); g.screenshot(path=os.environ["SHOT"] + ".city.png")
    g.go_back(); w(500); check(cities()[0] == "Vancouver", "the back button works")
    g.evaluate("location.hash='atlantis'"); w(500); check(cities()[0] == "Vancouver" and "not on the map" in g.inner_text("#msg"), "an unknown city leads to Vancouver")
    # Rooms: anyone can add one, in any city
    def openroom(): close(); g.click("#addb"); w(); g.click("[data-k=room]"); w(); sign()
    def addroom(name, frm="2003", to="2006", **more):
        openroom(); g.fill("#f-name", name); g.fill("#f-from", frm); g.fill("#f-to", to)
        for k, v in more.items(): g.fill("#f-" + k, v)
        g.click("[data-act=saveroom]"); w(600)
    strip = lambda: g.inner_text("#strip")
    goto("Québec"); openroom()
    g.type("#f-name", "Test Loft"); g.fill("#f-kind", "Loft"); g.fill("#f-hood", "Mile End"); g.fill("#f-from", "1988"); g.check("#f-open")
    g.type("#q-played", "black rice"); g.keyboard.press("Enter"); g.type("#q-played", "Not Yet Added"); g.keyboard.press("Enter"); w()
    g.click("[data-act=saveroom]"); w(600)
    check(title() == "test loft" and "Loft, Mile End" in text() and "1988 to now" in text() and "Needs a vouch" in text(), "a guest adds a room in an added city")
    check("Test Loft ?" in strip() and "1988" in g.inner_text("#axis"), "it joins the strip with a ?, and the years stretch to fit")
    check(g.locator("#sheet h3:has-text('Bands linked') ~ [data-b]", has_text="Black Rice").count() == 1, "a band that played there is linked")
    addband("Not Yet Added", "2004"); check("Test Loft" in text(), "a band added later is linked too")
    addroom("Test Lofts"); check("Did you mean Test Loft?" in g.inner_text("#err"), "a near miss room is caught before saving")
    addroom("Test Loft", note="The stairs were steep."); check("1988 to now" in text() and "stairs were steep" in text(), "adding to a known room goes on its page and keeps its years")
    addroom("Backwards", "2006", "2003"); check("before the first one" in g.inner_text("#err"), "years the wrong way round are refused")
    addroom("Sugar Refinery"); find("sugar refinery"); g.click("[data-vouch^=room]"); w()
    check("1 person was there" in text(), "somebody can say they were there")
    goto("Vancouver"); check("Test Loft" not in strip(), "a room stays in its own city")
    find("sugar refinery"); check("1996" in text() and "person was there" not in text(), "the same room name in two cities is two rooms")
    for i in range(9): addroom(f"Test Hall {'ABCDEFGHI'[i] * 4}", "2003", "2005")
    check(g.locator("#strip .v").count() == 6 and "All 13 rooms" in g.inner_text("#foot"), "a crowded strip stays six rows high and links to the full list")
    g.click("#rooms-all"); w(); check(g.locator("#sheet li").count() == 13, "every room is on the list")
    find("test hall aaaa"); g.locator("[data-drop]").first.click(); w(); g.locator("[data-drop]").first.click(); w(500)
    check(not g.is_visible("#sheet") and not find("test hall aaaa"), "whoever added a room can remove it")
    who = g.inner_text("#mine"); newguest(); find("test hall bbbb"); g.locator("#sheet [data-flag^=post]").first.click(); w(); sign(); g.click("[data-reason=private]"); w(500)
    g.click("[data-act=heardback]"); w(); check(title() != "test hall cccc" and not find("test hall bbbb"), "a privacy flag covers a room at once")
    g.reload(); g.wait_for_timeout(2500); check(find("test hall dddd"), "rooms are there after a reload")
    if os.environ.get("SHOT"): close(); g.screenshot(path=os.environ["SHOT"])
    check(g.evaluate("document.documentElement.scrollWidth") == 390, "with no sideways scroll")

    # Montreal ships with the site
    goto("Montreal"); check(cities()[0] == "Montreal" and find("unicorns") and "2000 to 2004" in text() and "Islands" in text(), "Montreal has its own bands and links")
    check(find("archipelago") and "2007 to 2008" in text() and "CTZNSHP" in text() and "Valleys" in text(), "a band that changed its name leads to the later ones")
    find("mixylodian"); check("Dorian Hatchet" in text() and "Parlovr" in text() and "Needs a vouch" in text(), "a link from memory asks for a vouch")
    find("wolf parade"); g.locator("#sheet [data-band='Frog Eyes']").first.click(); w(500)
    check(title() == "frog eyes" and cities()[0] == "Vancouver" and "Wolf Parade" in text(), "a shared member is shown across two cities, both ways")
    goto("Montreal"); addband("Test Mile Enders", "2006", shared="think about")
    check(title() == "test mile enders" and "Think About Life" in text(), "a guest adds a band to Montreal")
    close()
    if os.environ.get("SHOT"): g.screenshot(path=os.environ["SHOT"] + ".montreal.png")
    check(g.evaluate("document.documentElement.scrollWidth") == 390, "and Montreal does not scroll sideways")

    check(not errors, "no script errors " + " ".join(errors[:2]))
    b.close()
