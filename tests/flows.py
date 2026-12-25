"""Real use: a round with misses, sharing between two devices, offline, microphone, Temario."""
import os, sys, json
from playwright.sync_api import sync_playwright
U=sys.argv[-1]; part=sys.argv[1]; bad=[]
def ck(name, ok, info=""):
    print("PASS" if ok else "FAIL", name, info); ok or bad.append(name)
def watch(c):
    g=c.new_page(); g.on("pageerror",lambda e: ck("page error",False,str(e))); return g
def order(x):
    """The tiles, in order, that make an accepted sentence."""
    def go(left, used):
        if not left: return used
        for i,t in enumerate(x["tiles"]):
            if i not in used and left.startswith(t["h"]):
                r=go(left[len(t["h"]):],used+[i])
                if r: return r
    return next(r for a in x["accept"] if (r:=go(a,[])))
def solve(g, seen):
    """Answers once, one right and one wrong in turns; the repeats always right. Returns what happened."""
    g.locator(".panel h1").wait_for(); g.wait_for_timeout(420)
    x=g.evaluate("()=>window.ex"); kind=x["kind"]; again=g.get_by_text("Otra vez",exact=True).count()>0
    if again:
        c,item=seen.pop(0)
        if x["c"]!=c: ck(f"{tag} the repeat is about the same thing",False,(c,x["c"]))
        if x["type"]=="use" and x["answer"]["id"]==item: ck(f"{tag} the word comes back in another sentence",False,item)
    if kind=="speak": g.get_by_role("button",name="Suena bien, seguir").click(); return kind,again,True
    good=again or solve.n%2==0; solve.n+=not again
    if kind=="build":
        todo=order(x) if good else order(x)[:1]
        for i in todo: g.locator("[aria-label=Fichas] > *").nth(i).click(); g.wait_for_timeout(260)
    elif kind=="words":
        for i,r in enumerate(x["right"]):
            if r==good: g.locator("[aria-label=Palabras] button").nth(i).click()
    else: g.locator(".thing" if kind=="scene" else ".panel .opt").nth(x["right"] if good else (x["right"]+1)%2).click()
    if kind in("build","words"): g.get_by_role("button",name="Comprobar").click()
    st=g.locator("[role=status]"); st.wait_for(); g.wait_for_timeout(450)
    ok=st.inner_text().startswith("Bien")
    if ok!=good: ck(f"{tag} the answer is judged well",False,(x["c"],x["type"],good))
    if not ok and not again: seen.append((x["c"],x.get("answer",{}).get("id")))
    cut=g.evaluate("()=>{const s=document.querySelector('[role=status]').getBoundingClientRect();return Math.round(-Math.min(s.top-60,innerHeight-s.bottom+1))}")
    if cut>1: cuts.append((kind,cut))
    if (x["type"],ok) not in shots: shots.add((x["type"],ok)); g.screenshot(path=f"/tmp/shots/f-sheet-{tag}-{x['type']}-{'ok' if ok else 'no'}.png")
    g.get_by_role("button",name="Seguir").click()
    return kind,again,ok
solve.n=0
with sync_playwright() as p:
    b=p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    ctx=[]
    S={"m":(390,844),"l":(1180,820)}
    for tag,(w,h) in (S if part=='rounds' else {}).items():
        c=b.new_context(viewport={"width":w,"height":h},has_touch=True); g=watch(c); ctx.append((c,g)); shots=set(); cuts=[]
        g.goto(U); seen=[]; n=0; first=0; fails=0; repeats=0; rep_ok=0
        while g.get_by_role("button",name="Otra ronda").count()==0 and n<25:
            k,again,ok=solve(g,seen); n+=1; first+=not again; fails+=(not again and not ok); repeats+=again
            rep_ok+=again and ok
            g.wait_for_timeout(350)
        ck(f"{tag} round: 10 questions, each miss repeated once", first==10 and repeats==fails, (first,fails,repeats))
        ck(f"{tag} repeat accepts the answer shown", rep_ok==repeats, (rep_ok,repeats))
        ck(f"{tag} sheet fits in the panel", not cuts, cuts)
        g.wait_for_timeout(500); g.screenshot(path=f"/tmp/shots/f-end-{tag}.png")
        g.get_by_role("button",name="Abrir el temario").click(); g.wait_for_timeout(2200)
        ck(f"{tag} progress shared", g.get_by_text("Progreso guardado y compartido.").count()==1)
        g.screenshot(path=f"/tmp/shots/f-home-{tag}.png",full_page=True)
    count="""()=>new Promise(r=>{const o=indexedDB.open('hsk');o.onsuccess=()=>{const q=o.result.transaction('answers').objectStore('answers').getAll();q.onsuccess=()=>r(q.result.length)}})"""
    if part=='rounds':
        c,g=ctx[0]; g.reload(); g.locator(".panel h1").wait_for(); g.wait_for_timeout(1500)
        ck("phone has the answers of both devices", g.evaluate(count)==20, g.evaluate(count))
    # Temario
    for tag,(w,h) in (S if part=='book' else {}).items():
        c=b.new_context(viewport={"width":w,"height":h},has_touch=True); g=watch(c); g.goto(U); g.locator(".panel h1").wait_for()
        g.get_by_role("button",name="Temario").count() and g.get_by_role("button",name="Temario").click()
        over=lambda: g.evaluate("()=>document.documentElement.scrollWidth-innerWidth+Math.max(0,...[...document.querySelectorAll('.h-dvh')].map(x=>x.scrollWidth-x.clientWidth))")
        g.locator("main ul button").first.click()
        for t in ["Palabras","Gramática","Textos","Sonidos"]:
            g.get_by_role("tab",name=t).click(); g.wait_for_timeout(200); ck(f"{tag} {t} fits",over()==0,over())
            g.evaluate("()=>{const e=document.querySelector('.h-dvh');e.style.height='auto'}"); g.screenshot(path=f"/tmp/shots/b-{tag}-{t[:3]}.png",full_page=True); g.evaluate("()=>{document.querySelector('.h-dvh').style.height=''}")
        g.get_by_role("tab",name="Textos").click(); g.get_by_role("button",name="entero").first.click(); g.wait_for_timeout(500)
        ck(f"{tag} dialogue plays", g.get_by_role("button",name="Parar").count()>0)
        g.get_by_role("button",name="Volver",exact=True).click(); g.get_by_text("Los tonos").click(); g.wait_for_timeout(300); g.screenshot(path=f"/tmp/shots/b-{tag}-tonos.png")
        g.get_by_role("button",name="Volver",exact=True).click(); g.get_by_text("Solo escuchar").click(); g.get_by_role("button",name="Empezar").click(); g.wait_for_timeout(500); g.screenshot(path=f"/tmp/shots/b-{tag}-radio.png")
        a=g.get_by_text(" de ").last.inner_text(); g.wait_for_timeout(9000); z=g.get_by_text(" de ").last.inner_text(); ck(f"{tag} listening moves on", a!=z,(a,z))
        g.get_by_role("button",name="Volver al repaso").click()
    # Without sound: switched on halfway, whole rounds by reading, nothing ever plays
    for tag,(w,h) in ({"m":(390,844),"s":(320,568),"l":(1180,820)} if part=='mute' else {}).items():
        c=b.new_context(viewport={"width":w,"height":h},has_touch=True); g=watch(c); shots=set(); cuts=[]
        g.add_init_script("window.plays=[];const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.src)plays.push(this.playbackRate);return p.call(this)}")
        g.goto(U+"/#101:kafei/scene,101:nihao/hear,101:nihao/speak"); g.locator(".thing").first.wait_for(); g.wait_for_timeout(700)
        g.get_by_role("button",name="Más lento").click(); g.wait_for_timeout(300)
        ck(f"{tag} slow is the same file stretched", g.evaluate("plays.at(-1)")==.72, g.evaluate("plays"))
        ck(f"{tag} strokes follow the slow voice", g.get_by_role("button",name="Parar").count()==1)
        g.get_by_role("button",name="Escuchar",exact=True).click(); g.wait_for_timeout(200); ck(f"{tag} back to normal speed", g.evaluate("plays.at(-1)")==1)
        g.get_by_role("button",name="Sin sonido").click(); g.wait_for_timeout(700); g.evaluate("()=>{plays.length=0}")
        ck(f"{tag} same picture question, now to read", g.locator(".panel h1").inner_text()=="Toca lo que pide" and g.locator(".thing").count()==4, g.locator(".panel h1").inner_text())
        g.screenshot(path=f"/tmp/shots/q-scene-{tag}.png")
        over=lambda: g.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
        g.goto(U); g.locator(".panel h1").wait_for(); titles=set(); g.evaluate("()=>{plays.length=0}")
        for r in range(2):
            n=0; seen=[]
            while g.get_by_role("button",name="Otra ronda").count()==0 and n<25:
                t=g.locator(".panel h1").inner_text(); ears=g.get_by_role("button",name="Escuchar",exact=True).count()+g.get_by_role("button",name="Más lento").count()
                if t not in titles: titles.add(t); g.wait_for_timeout(350); g.screenshot(path=f"/tmp/shots/q-{tag}-{len(titles)}.png")
                if ears or over()>0 or "scucha" in t or t=="Ahora dilo tú": ck(f"{tag} nothing asks for ears",False,(t,ears,over()))
                solve(g,seen); n+=1; g.wait_for_timeout(300)
            ck(f"{tag} silent round {r+1} finishes",n>=10,n); g.screenshot(path=f"/tmp/shots/q-end-{tag}.png")
            g.get_by_role("button",name="Otra ronda").click(); g.wait_for_timeout(400)
        ck(f"{tag} silent sheets fit", not cuts, cuts)
        ck(f"{tag} nothing played", g.evaluate("plays.length")==0, g.evaluate("plays.length"))
        g.get_by_role("button",name="Temario").click(); ck(f"{tag} listening waits", g.get_by_role("button",name="Solo escuchar").is_disabled())
        g.screenshot(path=f"/tmp/shots/q-book-{tag}.png")
        g.get_by_role("button",name="Sin sonido").click(); g.get_by_role("button",name="Solo escuchar").click(); g.get_by_role("button",name="Empezar").click(); g.wait_for_timeout(500)
        ck(f"{tag} sound is back", g.get_by_role("button",name="Pausa").count()==1); c.close()
    if part!='rest': b.close(); print('FAILED' if bad else 'ALL PASS',bad or ''); sys.exit(bool(bad))
    # Offline after ONE visit
    c=b.new_context(viewport={"width":390,"height":844},has_touch=True); g=watch(c); g.goto(U); g.locator(".panel h1").wait_for()
    g.wait_for_function("()=>navigator.serviceWorker.controller",timeout=15000)
    g.get_by_role("button",name="Temario").click(); g.get_by_text("Todos los audios están en este aparato.").wait_for(timeout=90000)
    c.set_offline(True); g.reload(); g.locator(".panel h1").wait_for(timeout=9000); ck("offline reload after one visit",True)
    tag="o"; shots=set(); cuts=[]; seen=[]
    for _ in range(3): solve(g,seen); g.wait_for_timeout(300)
    g.get_by_role("button",name="Temario").click(); g.get_by_text("Solo escuchar").click(); g.get_by_role("button",name="Empezar").click(); g.wait_for_timeout(700)
    ck("offline audio plays", g.get_by_role("button",name="Pausa").count()==1)
    g.get_by_role("button",name="Volver",exact=True).click(); g.wait_for_timeout(1500); ck("offline says what is pending", g.get_by_text("por enviar").count()==1, g.get_by_text("por enviar").all_inner_texts())
    c.set_offline(False); g.evaluate("()=>dispatchEvent(new Event('online'))"); g.get_by_text("Progreso guardado y compartido.").wait_for(timeout=8000); ck("back online it is sent",True)
    c.close()
    # A new version loads by itself: at once if nobody has touched the page, else with the next round
    if os.environ.get("WEB"):
        sw=os.path.join(os.environ["WEB"],"sw.js"); old=open(sw).read()
        def publish(n): open(sw,"w").write(old.replace("const SHELL = 'shell-",f"const SHELL = 'shell-{n}"))
        def arrive(done):  # the sounds are being saved meanwhile, so it can take a while
            for _ in range(120):
                if done(): return
                g.wait_for_timeout(500)
            ck("the new version arrives",False)
        def look(): g.evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
        c=b.new_context(viewport={"width":390,"height":844},has_touch=True); g=watch(c); loads=[]; g.on("load",lambda _: loads.append(1)); g.goto(U); g.wait_for_function("()=>navigator.serviceWorker.controller",timeout=15000); g.wait_for_timeout(1000)
        ck("first visit does not reload",len(loads)==1,len(loads))
        g.reload(); g.locator(".panel h1").wait_for(); loads.clear(); g.wait_for_timeout(500); publish("b"); look(); arrive(lambda: loads); g.wait_for_timeout(1500); ck("untouched page takes the new version",len(loads)==1,len(loads))
        tag="u"; shots=set(); cuts=[]; seen=[]; solve(g,seen); loads.clear(); publish("c"); look(); arrive(lambda: g.evaluate("async()=>(await caches.keys()).filter(k=>k.startsWith('shell-')).join()").startswith("shell-c")); g.wait_for_timeout(1000); ck("never in the middle of a round",len(loads)==0,len(loads))
        for _ in range(30):
            if g.get_by_role("button",name="Otra ronda").count(): break
            solve(g,seen); g.wait_for_timeout(300)
        ck("the round ends on the old version",len(loads)==0,len(loads)); g.get_by_role("button",name="Otra ronda").click(); g.wait_for_timeout(1500); g.locator(".panel h1").wait_for(); ck("the next round is on the new one",len(loads)==1,len(loads))
        open(sw,"w").write(old); c.close()
    # Microphone
    c=b.new_context(viewport={"width":390,"height":844},permissions=["microphone"]); g=watch(c); g.goto(U+"/#101:x_xiuxi/speak"); g.get_by_role("button",name="Grabar").click(); g.get_by_text("Grabando").wait_for(); g.wait_for_timeout(1500); g.get_by_role("button",name="Terminar").click()
    g.get_by_role("button",name="Oír tu voz").click(); g.wait_for_timeout(250); ck("records and plays back", g.get_by_role("button",name="Parar").count()>0); g.screenshot(path="/tmp/shots/f-mic.png"); c.close()
    c=b.new_context(viewport={"width":390,"height":844}); g=watch(c); g.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('no'))"); g.goto(U+"/#101:x_xiuxi/speak"); g.get_by_role("button",name="Grabar").click(); g.get_by_text("No hay permiso para el micrófono").wait_for(); ck("denied microphone explained",True); c.close()
    # Expired session in front of the app: says so and offers the way back in
    c=b.new_context(viewport={"width":390,"height":844},service_workers="block"); g=watch(c); g.route("**/api/sync",lambda r: r.fulfill(status=302,headers={"location":"https://login.invalid/"})); g.goto(U); g.locator(".panel h1").wait_for()
    g.get_by_role("button",name="Temario").click(); g.get_by_text("Tu sesión ha caducado").wait_for(); g.screenshot(path="/tmp/shots/f-login.png"); g.get_by_role("link",name="Entrar otra vez").click(); g.locator(".panel h1").wait_for(); ck("expired session leads to sign-in and back", g.url.rstrip("/")==U, g.url); c.close()
    # A scene, right and wrong, at three sizes
    for tag,(w,h) in {"m":(390,844),"s":(320,568),"l":(1180,820)}.items():
        c=b.new_context(viewport={"width":w,"height":h}); g=watch(c); g.goto(U+"/#101:huoguo/scene"); g.locator(".thing").first.wait_for(); g.locator(".thing").nth(3).click(); g.locator("[role=status]").wait_for(); g.wait_for_timeout(500); g.screenshot(path=f"/tmp/shots/g-scene-{tag}.png")
        y=g.locator("[role=status]").bounding_box()["y"]; e=g.evaluate("()=>{const s=document.querySelector('[role=status]').getBoundingClientRect();return document.elementFromPoint(s.x+s.width/2,s.y+12)?.closest('[role=status]')!==null}"); ck(f"scene answer visible {tag}",e and y>50,y); c.close()
    # Reduced motion, build solved right
    c=b.new_context(viewport={"width":320,"height":568},reduced_motion="reduce"); g=watch(c); g.goto(U+"/#101:x_feiji/build"); g.locator("[aria-label=Fichas]").wait_for()
    for w in ["看","飞机"]:
        l=g.locator("[aria-label=Fichas] button").filter(has_text=w); 
        if l.count(): l.first.click(); g.wait_for_timeout(100)
    g.screenshot(path="/tmp/shots/f-build-s.png"); g.get_by_role("button",name="Comprobar").click(); g.wait_for_timeout(400); print("build:",g.locator("[role=status]").inner_text()[:60].replace("\n"," ")); g.screenshot(path="/tmp/shots/f-build-s2.png")
    b.close()
print("FAILED:" if bad else "ALL PASS", bad or "")
sys.exit(bool(bad))
