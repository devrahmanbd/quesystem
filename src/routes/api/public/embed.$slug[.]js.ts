import { createFileRoute } from "@tanstack/react-router";

// -----------------------------------------------------------------------------
// Embeddable booking widget loader.
// URL: /api/public/embed/{slug}.js
//
// Usage on a third-party site:
//   <div data-que-booking="my-slug"></div>
//   <script src="https://host/api/public/embed/my-slug.js" async></script>
//
// The script injects a responsive iframe pointing at /u/{slug}/book?embed=1
// and listens for postMessage({type:"que:height", height}) to auto-resize.
// -----------------------------------------------------------------------------

export const Route = createFileRoute("/api/public/embed/$slug.js")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const raw = (params as unknown as Record<string, string>).slug ?? (params as unknown as Record<string, string>)["slug.js"] ?? "";
        const slug = raw.replace(/\.js$/i, "").replace(/[^a-z0-9-]/gi, "");
        const origin = new URL(request.url).origin;
        const src = `${origin}/u/${slug}/book?embed=1`;

        const js = `(function(){
  var SRC=${JSON.stringify(src)};
  var SLUG=${JSON.stringify(slug)};
  var hosts=document.querySelectorAll('[data-que-booking="'+SLUG+'"],[data-que-booking=""]');
  if(!hosts.length){
    var script=document.currentScript;
    if(script&&script.parentNode){
      var d=document.createElement('div');
      d.setAttribute('data-que-booking',SLUG);
      script.parentNode.insertBefore(d,script);
      hosts=[d];
    }
  }
  hosts.forEach(function(host){
    if(host.dataset.queMounted)return;
    host.dataset.queMounted='1';
    var iframe=document.createElement('iframe');
    iframe.src=SRC;
    iframe.title='Book an appointment';
    iframe.loading='lazy';
    iframe.style.cssText='width:100%;border:0;display:block;background:transparent;min-height:560px;';
    iframe.setAttribute('allow','payment');
    host.appendChild(iframe);
    window.addEventListener('message',function(e){
      if(!e.data||e.data.type!=='que:height'||e.data.slug!==SLUG)return;
      var h=parseInt(e.data.height,10);
      if(h>200&&h<8000)iframe.style.height=h+'px';
    });
  });
})();`;

        return new Response(js, {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
            "Access-Control-Allow-Origin": "*",
          },
        });
      },
    },
  },
});
