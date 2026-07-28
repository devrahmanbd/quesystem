import { createFileRoute } from "@tanstack/react-router";

// -----------------------------------------------------------------------------
// Embeddable booking widget loader.
// URL: /api/public/embed/{slug}.js?mode=inline|popup|floating&color=%23000&label=Book
//
// Modes:
//   inline   (default) — auto-mount an iframe into [data-que-booking="slug"]
//   popup    — expose window.QueBooking.open(); attach to any [data-que-popup="slug"]
//   floating — render a fixed bottom-right button that opens the popup
//
// All modes accept a ?prefill JSON-encoded URI param forwarded into the iframe.
// -----------------------------------------------------------------------------

export const Route = createFileRoute("/api/public/embed/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const raw = (params as { _splat?: string })._splat ?? "";
        const slug = raw
          .replace(/\.js$/i, "")
          .replace(/[^a-z0-9-]/gi, "")
          .slice(0, 64);
        if (!slug)
          return new Response("// invalid slug", {
            status: 404,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });

        // Validate slug corresponds to a real published tenant before emitting JS.
        try {
          const { createClient } = await import("@supabase/supabase-js");
          const sb = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            {
              auth: { persistSession: false, autoRefreshToken: false },
            },
          );
          const { data } = await sb.from("companies").select("slug").eq("slug", slug).maybeSingle();
          if (!data) {
            return new Response("// tenant not found", {
              status: 404,
              headers: { "Content-Type": "application/javascript; charset=utf-8" },
            });
          }
        } catch {
          return new Response("// lookup failed", {
            status: 500,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        const url = new URL(request.url);
        const mode = (url.searchParams.get("mode") || "inline").toLowerCase();
        const color = (url.searchParams.get("color") || "#0f172a")
          .replace(/[^#a-zA-Z0-9(),.\s%-]/g, "")
          .slice(0, 32);
        const label = (url.searchParams.get("label") || "Book now")
          .slice(0, 40)
          .replace(/[<>"'`\\]/g, "");

        const origin = url.origin;
        const src = `${origin}/u/${slug}/book?embed=1`;

        const common = `
function buildIframe(extra){
  var i=document.createElement('iframe');
  var qs=Object.keys(extra||{}).map(function(k){return encodeURIComponent(k)+'='+encodeURIComponent(extra[k]);}).join('&');
  i.src=${JSON.stringify(src)}+(qs?'&'+qs:'');
  i.title='Book an appointment';
  i.loading='lazy';
  i.setAttribute('allow','payment');
  i.style.cssText='width:100%;height:100%;border:0;display:block;background:transparent;';
  return i;
}
function passUTM(){
  try{
    var p=new URLSearchParams(window.location.search), out={};
    ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','ref'].forEach(function(k){
      var v=p.get(k); if(v) out[k]=v;
    });
    if(document.referrer) out.referrer=document.referrer;
    return out;
  }catch(e){return {};}
}`;

        let body = "";
        if (mode === "popup" || mode === "floating") {
          body = `${common}
function openModal(){
  if(document.getElementById('que-modal-${slug}'))return;
  var ov=document.createElement('div');
  ov.id='que-modal-${slug}';
  ov.setAttribute('role','dialog');
  ov.setAttribute('aria-modal','true');
  ov.setAttribute('aria-label','Booking');
  ov.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;';
  var box=document.createElement('div');
  box.style.cssText='background:#fff;border-radius:14px;overflow:hidden;width:100%;max-width:560px;height:min(86vh,820px);box-shadow:0 30px 80px rgba(0,0,0,.35);position:relative;';
  var close=document.createElement('button');
  close.type='button'; close.setAttribute('aria-label','Close booking');
  close.innerHTML='&times;';
  close.style.cssText='position:absolute;top:8px;right:10px;z-index:2;background:transparent;border:0;font-size:28px;line-height:1;cursor:pointer;color:#0f172a;';
  close.onclick=function(){ ov.remove(); document.removeEventListener('keydown',esc); };
  function esc(e){ if(e.key==='Escape'){ close.onclick(); } }
  document.addEventListener('keydown',esc);
  ov.addEventListener('click',function(e){ if(e.target===ov) close.onclick(); });
  box.appendChild(close);
  box.appendChild(buildIframe(passUTM()));
  ov.appendChild(box);
  document.body.appendChild(ov);
}
window.QueBooking=window.QueBooking||{};
window.QueBooking.open=openModal;
document.querySelectorAll('[data-que-popup="${slug}"]').forEach(function(el){
  el.addEventListener('click',function(e){ e.preventDefault(); openModal(); });
});
${
  mode === "floating"
    ? `if(!document.getElementById('que-fab-${slug}')){
  var b=document.createElement('button');
  b.id='que-fab-${slug}'; b.type='button';
  b.textContent=${JSON.stringify(label)};
  b.setAttribute('aria-label',${JSON.stringify(label)});
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483645;background:${color};color:#fff;border:0;border-radius:999px;padding:14px 22px;font:600 14px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.25);';
  b.onclick=openModal;
  document.body.appendChild(b);
}`
    : ""
}`;
        } else {
          // inline
          body = `${common}
var hosts=document.querySelectorAll('[data-que-booking="${slug}"],[data-que-booking=""]');
if(!hosts.length){
  var script=document.currentScript;
  if(script&&script.parentNode){
    var d=document.createElement('div');
    d.setAttribute('data-que-booking','${slug}');
    script.parentNode.insertBefore(d,script);
    hosts=[d];
  }
}
hosts.forEach(function(host){
  if(host.dataset.queMounted)return;
  host.dataset.queMounted='1';
  host.style.minHeight='560px';
  var iframe=buildIframe(passUTM());
  iframe.style.minHeight='560px';
  host.appendChild(iframe);
  window.addEventListener('message',function(e){
    if(!e.data||e.data.type!=='que:height'||e.data.slug!=='${slug}')return;
    var h=parseInt(e.data.height,10);
    if(h>200&&h<8000){ iframe.style.height=h+'px'; host.style.minHeight=h+'px'; }
  });
});`;
        }

        const js = `(function(){${body}})();`;

        return new Response(js, {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "cross-origin",
            "Referrer-Policy": "strict-origin-when-cross-origin",
          },
        });
      },
    },
  },
});
