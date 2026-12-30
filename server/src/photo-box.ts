/**
 * The photo box that opens inside the chat (an "MCP App"): choose photos, they go to the tray, and chat carries on with them.
 * It is one plain page without a library, and it may only talk to our own shop. Apps that can't show it use the link instead.
 * How it talks to the chat app: https://github.com/modelcontextprotocol/ext-apps (specification 2026-01-26).
 */
export const PHOTO_BOX = "ui://saaj/photo-box-1";
export const BOX_TYPE = "text/html;profile=mcp-app";

export const photoBox = (address: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Photos for SAAJ</title><style>
:root{--ink:var(--color-text-primary,light-dark(#14213a,#f6efe2));--soft:var(--color-text-secondary,light-dark(#5a5a68,#c9c3b6));--line:var(--color-border-primary,light-dark(#e4d4b7,#4b4a45));--rani:light-dark(#a01050,#e2679c)}
*{box-sizing:border-box}body{margin:0;padding:16px;font:16px/1.45 var(--font-sans,system-ui,sans-serif);color:var(--ink);background:transparent}
h1{margin:0 0 4px;font-size:18px;font-weight:650}p{margin:0;color:var(--soft)}
.pick,button{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin-top:14px;padding:0 18px;border-radius:10px;font:inherit;font-weight:650;cursor:pointer}
.pick{border:2px dashed var(--line);color:var(--ink);min-height:84px}.pick:hover{border-color:var(--rani)}.pick:focus-within{outline:3px solid var(--rani);outline-offset:2px}
.pick input{position:absolute;width:1px;height:1px;opacity:0}
#use{border:0;background:#a01050;color:#fff}#use[disabled]{opacity:.5;cursor:default}
#other{min-height:44px;margin-top:6px;border:0;background:none;color:var(--soft);text-decoration:underline;text-underline-offset:4px}
button:focus-visible{outline:3px solid var(--rani);outline-offset:2px}
ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;margin:14px 0 0;padding:0;list-style:none}ul:empty{display:none}
li{position:relative;aspect-ratio:3/4;border-radius:8px;overflow:hidden;background:var(--line)}li img{width:100%;height:100%;object-fit:cover;display:block}
li b{position:absolute;left:5px;bottom:5px;min-width:24px;padding:2px 6px;border-radius:5px;background:#fff;color:#14213a;font-size:14px;text-align:center}
#say{margin-top:10px;min-height:1.4em}#say.bad{color:var(--rani);font-weight:600}
[hidden]{display:none!important}
</style></head><body>
<h1>Photos for the shop</h1><p>Choose one or many. They come into this chat, not onto the website yet.</p>
<ul id="list"></ul>
<label class="pick"><input id="file" type="file" accept="image/*" multiple><span id="pick">Choose photos</span></label>
<p id="say" role="status"></p>
<button id="use" type="button" hidden>Use these photos</button>
<button id="other" type="button">Open the photo page instead</button>
<script>
(function(){
var SHOP=${JSON.stringify(address).replace(/</g, "\\u003c")},$=function(id){return document.getElementById(id)},send="",page="",n=0,next=1,waiting={},queue=Promise.resolve();
function post(m){parent.postMessage(Object.assign({jsonrpc:"2.0"},m),"*")}
function ask(method,params){return new Promise(function(ok,no){var id=next++;waiting[id]=[ok,no];post({id:id,method:method,params:params})})}
function say(text,bad){$("say").textContent=text;$("say").className=bad?"bad":""}
function tall(){var h=Math.ceil(document.documentElement.getBoundingClientRect().height);post({method:"ui/notifications/size-changed",params:{width:Math.ceil(document.documentElement.clientWidth),height:h}})}
function look(c){if(!c)return;if(c.theme)document.documentElement.style.colorScheme=c.theme;var v=c.styles&&c.styles.variables;for(var k in v||{})if(v[k])document.documentElement.style.setProperty(k,v[k]);var i=c.safeAreaInsets;if(i)document.body.style.padding=[i.top,i.right,i.bottom,i.left].map(function(x){return Math.max(16,x||0)+"px"}).join(" ")}
function ours(u){return typeof u==="string"&&u.indexOf(SHOP+"/")===0?u:""}
function started(r){var s=r&&r.structuredContent;if(!s)return;send=ours(s.send);page=ours(s.page)}
addEventListener("message",function(e){
  if(e.source!==parent||!e.data||e.data.jsonrpc!=="2.0")return;var m=e.data;
  if(m.id!==undefined&&!m.method){var w=waiting[m.id];delete waiting[m.id];if(w)m.error?w[1](new Error(m.error.message)):w[0](m.result);return}
  if(m.method==="ui/notifications/tool-result")started(m.params);
  if(m.method==="ui/notifications/host-context-changed")look(m.params);
  if(m.method==="ping"||m.method==="ui/resource-teardown")post({id:m.id,result:{}});
});
function draw(bmp,longest,type,q){var k=Math.min(1,longest/Math.max(bmp.width,bmp.height)),c=document.createElement("canvas");c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return new Promise(function(ok,no){c.toBlob(function(b){if(b&&(b.type===type||type==="image/jpeg"))return ok({blob:b,c:c});c.toBlob(function(j){j?ok({blob:j,c:c}):no(new Error("This phone couldn't prepare that photo."))},"image/jpeg",.86)},type,q)})}
async function add(file){
  var bmp;try{bmp=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){throw new Error(file.name+" can't be opened here. Use a JPG, PNG or WebP photo.")}
  var full=await draw(bmp,1800,"image/webp",.84),small=await draw(bmp,720,"image/webp",.84),tiny=await draw(bmp,400,"image/jpeg",.65);
  var f=new FormData();f.set("full",full.blob,"full");f.set("small",small.blob,"small");f.set("look",tiny.blob,"look");f.set("width",full.c.width);f.set("height",full.c.height);f.set("alt",file.name.replace(/\\.[a-z0-9]+$/i,"").slice(0,120));f.set("colours","[]");
  var r;try{r=await fetch(send,{method:"POST",body:f,credentials:"omit"})}catch(e){throw new Error("The photo couldn't be sent from here. Use the photo page below.")}
  var d=await r.json().catch(function(){return null});if(!r.ok)throw new Error(d&&d.error||"The photo couldn't be sent. Try again.");
  n++;var li=document.createElement("li"),im=new Image();im.src=tiny.c.toDataURL("image/jpeg",.6);im.alt="Photo "+n;li.append(im,Object.assign(document.createElement("b"),{textContent:n}));$("list").append(li);bmp.close&&bmp.close();
}
$("file").onchange=function(){
  var files=[].slice.call(this.files);this.value="";if(!files.length)return;
  if(!send)return say("Still opening. Try again in a moment.",true);
  queue=queue.then(async function(){
    $("use").disabled=true;
    for(var i=0;i<files.length;i++){say("Adding "+(i+1)+" of "+files.length+"\\u2026");try{await add(files[i])}catch(e){say(e.message,true);tall();$("use").disabled=!n;return}tall()}
    say(n===1?"1 photo is ready.":n+" photos are ready.");$("pick").textContent="Add more photos";$("use").hidden=false;$("use").disabled=false;$("use").textContent=n===1?"Use this photo":"Use these "+n+" photos";tall();
    ask("ui/update-model-context",{content:[{type:"text",text:"Staff added "+n+" photo(s) in the SAAJ photo box. Look at them with uploaded_photos."}]}).catch(function(){});
  });
};
$("use").onclick=function(){ask("ui/message",{role:"user",content:[{type:"text",text:n===1?"I've added 1 photo. Please look at it.":"I've added "+n+" photos. Please look at them."}]}).then(function(r){say(r&&r.isError?"Now write in the chat what to do with them.":"Carry on in the chat.")},function(){say("Now write in the chat what to do with them.")})};
$("other").onclick=function(){if(!page)return;ask("ui/open-link",{url:page}).then(function(r){if(r&&r.isError)say(page)},function(){say(page)})};
ask("ui/initialize",{protocolVersion:"2026-01-26",appInfo:{name:"SAAJ photo box",version:"1.0.0"},appCapabilities:{availableDisplayModes:["inline"]}}).then(function(r){look(r&&r.hostContext);post({method:"ui/notifications/initialized",params:{}});tall();if(window.ResizeObserver)new ResizeObserver(tall).observe(document.body)},function(){});
})();
</script></body></html>`;
