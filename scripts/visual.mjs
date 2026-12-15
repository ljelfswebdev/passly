import fs from "node:fs";
const data = (path, mime) => "data:" + mime + ";base64," + fs.readFileSync(path).toString("base64");
function staticBody(html) {
  return html
    .split("<body>")[1]
    .split("</body>")[0]
    .replace(/<script[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<!--\$\?-->[\s\S]*?<!--\/\$-->/g, "")
    .replace(/<div hidden id="S:\d+">/g, "<div>")
    .replace(/srcSet="[^"]+"/gi, "")
    .replace(/src="\/_next\/image\?url=%2F([^&]+)&[^"]+"/gi, 'src="$1"')
    .replace(/ href="[^"]*"/g, ' href="#" tabindex="-1"');
}
export async function writeReview(pages) {
  const css = fs
    .readdirSync(".next/static/css")
    .filter((p) => p.endsWith(".css"))
    .map((p) => fs.readFileSync(".next/static/css/" + p, "utf8"))
    .join("\n")
    .replace(
      /url\([^)]*woff2\)/g,
      "url(" + data("src/fonts/DM-Sans-Variable.woff2", "font/woff2") + ")",
    );
  const className = Object.values(pages)[0].match(/<html[^>]*class="([^"]+)"/)?.[1] || "";
  const views = Object.entries(pages).map(([name, html]) => [
    name.replace(/\/[a-f0-9-]{36}/g, "/ejemplo"),
    (html.match(/<style data-emotion="[^"]+"[^>]*>[\s\S]*?<\/style>/g) || []).join("") +
      staticBody(html),
  ]);
  const menu = views[0][1].match(/<dialog[^>]*id="movil"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
  if (!menu) throw Error("Falta el menú móvil en la portada.");
  views.splice(1, 0, ["Menú móvil", menu.replace("<dialog ", "<dialog open ")]);
  const payload = JSON.stringify({
    views,
    css,
    className,
    image: data("public/madrid.webp", "image/webp"),
  }).replaceAll("<", "\\u003c");
  const output = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Politest · Revisión visual</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#e6ecf6;color:#102342;font:15px system-ui}header,nav{display:flex;align-items:center;gap:12px;overflow:auto;white-space:nowrap;padding:12px 18px}header{background:#102342;color:white}nav{background:white;border-bottom:1px solid #dbe3ef}b{font-size:21px}span{color:#ffbe32}button{font:inherit;border:1px solid #dbe3ef;border-radius:7px;background:white;color:#102342;min-height:44px;padding:9px 14px;cursor:pointer}button[aria-pressed=true]{background:#2055d6;color:white;border-color:transparent}header button[aria-pressed=true]{color:#102342;background:#ffbe32}#width{display:flex;gap:8px}main{display:flex;justify-content:center;gap:20px;width:max-content;min-width:100%;padding:16px}iframe{border:0;border-radius:10px;background:white;height:calc(100dvh - 206px);min-height:460px}p{margin:0 18px;padding-top:10px}</style>
 <header><b>Poli<span>test</span></b><div id="theme" role="group" aria-label="Tema"></div><div id="width" role="group" aria-label="Ancho de pantalla"></div></header>
 <nav id="page" aria-label="Vistas de la aplicación"></nav>
 <p>Vistas estáticas con datos de prueba. Para usar los controles y guardar tus respuestas, abre la aplicación.</p><main></main>
 <script>
 const {views,css,className,image}=${payload},picker=document.getElementById("page"),width=document.getElementById("width"),theme=document.getElementById("theme")
 function controls(group,items){
 group.value=items[0][0]
 items.forEach(([v,name])=>{
 const el=document.createElement("button")
 el.textContent=name;el.setAttribute("aria-pressed",String(v===group.value))
 el.onclick=()=>{group.querySelector('[aria-pressed=true]').setAttribute("aria-pressed","false");el.setAttribute("aria-pressed","true");el.scrollIntoView({inline:"nearest",block:"nearest"});group.value=v;render()}
 group.append(el)
 })
 }
 controls(picker,views.map(([name],index)=>[index,name]))
 controls(theme,[["light","Claro"],["dark","Oscuro"]])
 controls(width,[[0,"Adaptado"],["compare","1280 + 390 px"],...[320,375,390,768,1024,1280,1440,1920].map(w=>[w,w+" px"])])
 function render(){
 const main=document.querySelector("main");main.replaceChildren()
 for(const w of width.value==="compare"?[1280,390]:[Number(width.value)]){
 const frame=document.createElement("iframe");frame.title=views[picker.value][0];frame.setAttribute("sandbox","")
 frame.style.width=w?w+"px":frame.title==="Menú móvil"?"min(390px, calc(100vw - 36px))":"calc(100vw - 36px)"
 frame.srcdoc='<!doctype html><html lang="es" data-theme="'+theme.value+'" class="'+className+'"><meta charset="utf-8"><style>'+css+'button,input,a,form{pointer-events:none}</style><body>'+views[picker.value][1].replaceAll('src="madrid.webp"','src="'+image+'"')+'</body></html>'
 main.append(frame)
 }}
 render()
 </script></html>`;
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync("reports/Politest-QA.html", output);
  console.log(views.length, "vistas de revisión visual");
}
