// Reserve a slot before verifying a password. Outstanding checks expire if a worker exits.
// Redis time keeps all API workers on the same clock. Blocked requests never extend a ban.
export const loginAttemptScript = `
local key, action, ticket = KEYS[1], ARGV[1], ARGV[2]
local now = tonumber(redis.call('TIME')[1])
local s = cjson.decode(redis.call('GET', key) or '{}')
if (s.untilTime or 0) > now then return s.untilTime-now end
if (s.lastFailure or 0)+86400 <= now then
  s.level, s.failures, s.lastFailure = 0, 0, nil
end
s.pending = s.pending or {}
local active = 0
for id, ends in pairs(s.pending) do
  if ends <= now then s.pending[id] = nil else active = active+1 end
end
if action == 'start' then
  if (s.failures or 0)+active >= 5 then return -1 end
  s.pending[ticket] = now+120
else
  if not s.pending[ticket] then return -1 end
  s.pending[ticket] = nil
  if action == 'failure' then
    s.failures, s.lastFailure = (s.failures or 0)+1, now
    if s.failures == 5 then
      s.level = math.min(3,(s.level or 0)+1)
      s.untilTime = now+900*2^(s.level-1)
      s.failures = 0
    end
  elseif action == 'success' then
    redis.call('DEL',KEYS[2])
    s.level, s.failures, s.lastFailure = 0, 0, nil
  end
end
local ttl = math.max(next(s.pending) and 120 or 0, (s.lastFailure or 0)+86400-now)
if ttl > 0 then redis.call('SET',key,cjson.encode(s),'EX',ttl)
else redis.call('DEL',key) end
return math.max(0,(s.untilTime or 0)-now)
`;
