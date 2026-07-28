-- allow_domain.lua
-- Gate for lua-resty-acme: only issue a cert when the hostname is in the
-- Redis set populated by the app after verifying tenant DNS ownership.
-- Cached in a shared-dict for 60s so hot SNIs skip Redis entirely.

local redis = require("resty.redis")

local KEY = os.getenv("EDGE_ALLOWED_DOMAINS_KEY") or "tls:allowed_domains"
local CACHE_TTL = 60

local function is_allowed(host)
  if not host or host == "" then return false end
  host = host:lower()

  local cache = ngx.shared.allow_cache
  local hit = cache:get(host)
  if hit == 1 then return true end
  if hit == 0 then return false end

  local red = redis:new()
  red:set_timeouts(300, 300, 300)
  local ok, err = red:connect(
    os.getenv("REDIS_HOST") or "127.0.0.1",
    tonumber(os.getenv("REDIS_PORT")) or 6379
  )
  if not ok then
    ngx.log(ngx.ERR, "allow_domain redis connect failed: ", err)
    return false   -- fail closed: no cert if we can't verify
  end
  local pass = os.getenv("REDIS_PASS")
  if pass and pass ~= "" then
    red:auth(pass)
  end

  local member, rerr = red:sismember(KEY, host)
  red:set_keepalive(60000, 100)
  if rerr then
    ngx.log(ngx.ERR, "allow_domain sismember failed: ", rerr)
    return false
  end

  local allowed = (tonumber(member) == 1)
  cache:set(host, allowed and 1 or 0, CACHE_TTL)
  return allowed
end

return is_allowed
