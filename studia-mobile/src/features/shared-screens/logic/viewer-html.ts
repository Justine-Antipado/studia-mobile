// viewer-html.ts — what the file viewer's WebView loads for each kind of file, so a material,
// attachment or submission is read INSIDE the app instead of being handed to the browser (which on
// Android just downloads a PDF / Word / PowerPoint file).
//
//   pdf  -> iOS: the signed URL itself (WKWebView renders PDF natively)
//           Android: a fixed page that draws the PDF with pdf.js, because Android's WebView has no
//           PDF renderer. Pages are drawn as they scroll near and released when far away, so a long
//           handout does not exhaust memory.
//   doc / slide -> Microsoft's Office web viewer. It fetches the file by its signed URL, which is
//           short-lived (file-access.ts, 30 min) and grants access to that one object only.
//   video -> a fixed page with an HTML5 <video> player streaming the signed URL.
//
// The only variable in our own pages is the signed URL, serialized as a JS string literal with "<"
// escaped so it can never close the <script> tag.
import type { ViewableFile } from "@/core/data/supabase/file-access";
import { C } from "@/shared/constants/studia-colors";

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174";
export const OFFICE_VIEWER = "https://view.officeapps.live.com";

/** Hosts the Office viewer navigates between while it loads a document. */
const OFFICE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(officeapps\.live\.com|office\.net|office\.com|live\.com|microsoft\.com)(\/|$)/i;

const jsString = (v: string) => JSON.stringify(v).replace(/</g, "\\u003c");

/** "https://host" of a URL, used as the page's base so the file fetch is same-origin. */
const originOf = (url: string) => url.match(/^https:\/\/[^/?#]+/i)?.[0] ?? "https://localhost";

/** Messages our pages post back: ready, or an error that should show the fallback card. */
export type ViewerMessage = { ready?: true; error?: string };

function pdfHtml(url: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=5,user-scalable=yes">
<style>
html,body{margin:0;background:${C.surface};-webkit-tap-highlight-color:transparent}
#pages{padding:8px}
.pg{position:relative;margin:0 auto 8px;background:${C.white};box-shadow:0 1px 3px rgba(22,26,51,.12);border-radius:4px;overflow:hidden}
.pg canvas{display:block;width:100%;height:100%}
.no{position:absolute;right:8px;bottom:6px;font:11px sans-serif;color:${C.muted}}
#msg{font:14px sans-serif;color:${C.muted};text-align:center;padding:48px 24px}
</style>
<script src="${PDFJS}/pdf.min.js"></script></head>
<body><div id="msg">Loading document…</div><div id="pages"></div>
<script>
(function(){
var SRC=${jsString(url)};
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
if(!window.pdfjsLib){post({error:"viewer"});return}
pdfjsLib.GlobalWorkerOptions.workerSrc="${PDFJS}/pdf.worker.min.js";
var box=document.getElementById("pages"),dpr=Math.min(window.devicePixelRatio||1,2.5);
pdfjsLib.getDocument({url:SRC,isEvalSupported:false,disableAutoFetch:true}).promise.then(function(pdf){
  return pdf.getPage(1).then(function(first){
    var v=first.getViewport({scale:1}),ratio=v.height/v.width,w=box.clientWidth;
    document.getElementById("msg").remove();
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      var d=e.target;if(e.isIntersecting)draw(d);else release(d);
    })},{rootMargin:"1200px 0px"});
    for(var i=1;i<=pdf.numPages;i++){
      var d=document.createElement("div");d.className="pg";d.dataset.n=i;
      d.style.width=w+"px";d.style.height=Math.round(w*ratio)+"px";
      var n=document.createElement("span");n.className="no";n.textContent=i+" / "+pdf.numPages;d.appendChild(n);
      box.appendChild(d);io.observe(d);
    }
    post({ready:true});
    function draw(d){
      if(d.dataset.on)return;d.dataset.on="1";
      pdf.getPage(+d.dataset.n).then(function(p){
        if(!d.dataset.on)return;
        var base=p.getViewport({scale:1}),s=w/base.width,vp=p.getViewport({scale:s*dpr});
        d.style.height=Math.round(base.height*s)+"px";
        var c=document.createElement("canvas");c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);
        d.insertBefore(c,d.firstChild);
        d._task=p.render({canvasContext:c.getContext("2d"),viewport:vp});
        d._task.promise.catch(function(){});
      });
    }
    function release(d){
      if(!d.dataset.on)return;delete d.dataset.on;
      if(d._task){d._task.cancel();d._task=null}
      var c=d.querySelector("canvas");if(c){c.width=0;c.height=0;c.remove()}
    }
  });
}).catch(function(e){post({error:String(e&&e.name||"load")})});
})();
</script></body></html>`;
}

function videoHtml(url: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:${C.text};display:flex;align-items:center;justify-content:center}
video{width:100%;max-height:100%}</style></head>
<body><video id="v" controls playsinline preload="metadata"></video>
<script>
var v=document.getElementById("v");
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
v.addEventListener("error",function(){post({error:"video"})});
v.addEventListener("loadedmetadata",function(){post({ready:true})});
v.src=${jsString(url)};
</script></body></html>`;
}

export type ViewerSource =
  | { kind: "image" }
  | { kind: "web"; source: { uri: string } | { html: string; baseUrl: string };       allow: (url: string) => boolean;
      scripted: boolean;
      /** true: the page posts {ready} itself; otherwise the WebView's load end counts as ready. */
      waitForReady?: boolean;
    };

/** How the file viewer shows this file, or null when only the system browser can open it. */
export function viewerSource(file: ViewableFile, platform: string): ViewerSource | null {
  const base = originOf(file.url);
  const ownPage = (u: string) => u.startsWith("about:") || u.startsWith(base);

  switch (file.kind) {
    case "image":
      return { kind: "image" };
    case "pdf":
      return platform === "ios"
        ? { kind: "web", source: { uri: file.url }, allow: (u) => u === file.url, scripted: false }
        : { kind: "web", source: { html: pdfHtml(file.url), baseUrl: base }, allow: ownPage, scripted: true, waitForReady: true };
    case "doc":
    case "slide":
      return {
        kind: "web",
        source: { uri: `${OFFICE_VIEWER}/op/embed.aspx?src=${encodeURIComponent(file.url)}` },
        allow: (u) => OFFICE_HOSTS.test(u),
        scripted: true,
      };
    case "video":
      return { kind: "web", source: { html: videoHtml(file.url), baseUrl: base }, allow: ownPage, scripted: true };
    default:
      return null;
  }
}
