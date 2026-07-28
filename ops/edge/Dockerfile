# OpenResty edge with lua-resty-acme (fffonion) and lua-resty-redis.
FROM openresty/openresty:1.25.3.1-alpine-fat

RUN apk add --no-cache openssl curl bash \
 && /usr/local/openresty/luajit/bin/luarocks install lua-resty-acme \
 && /usr/local/openresty/luajit/bin/luarocks install lua-resty-redis \
 && mkdir -p /etc/nginx/lua /etc/nginx/conf.d /etc/nginx/certs /var/cache/nginx/micro

# Default outbound trust store for Lua HTTPS (ACME directory calls).
RUN cat /etc/ssl/certs/ca-certificates.crt > /etc/nginx/certs/trusted.pem

# Self-signed fallback cert — served only for the very first SNI hit while
# lua-resty-acme kicks off the real issuance in the background.
RUN openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
    -subj "/CN=edge-fallback" \
    -keyout /etc/nginx/certs/fallback.key \
    -out    /etc/nginx/certs/fallback.crt

COPY nginx.conf        /usr/local/openresty/nginx/conf/nginx.conf
COPY lua/               /etc/nginx/lua/
COPY conf.d/            /etc/nginx/conf.d/

EXPOSE 80 443
STOPSIGNAL SIGQUIT
CMD ["openresty", "-g", "daemon off;"]
