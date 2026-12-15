#!/usr/bin/python3 -IB
"""Operatör mevcut dağıtım oturumunu e-posta ile doğrular. Oturum üretilmez."""
import fcntl,getpass,hashlib,hmac,http.client,json,os,re,secrets,stat,subprocess,sys,time
from pathlib import Path
from datetime import datetime,timedelta,timezone
INPUT=Path('/var/lib/sosyospark-deploy/admin-users-smoke-input.json')
PROFILE=Path('/etc/sosyospark-runtime/api.json')
def load(path):
    with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW),'rb') as f:
        st=os.fstat(f.fileno())
        if not stat.S_ISREG(st.st_mode) or st.st_uid or st.st_gid or stat.S_IMODE(st.st_mode)!=0o600 or st.st_size>131072:raise ValueError()
        return json.load(f)
def mac(secret,value):
    return hmac.new(secret.encode(),value.encode(),hashlib.sha256).hexdigest()
def run(service,command,data):
    p=subprocess.run(['/usr/bin/docker','exec','-i','sosyospark-'+service,'sh','-ec',command],input=data.encode(),capture_output=True,timeout=12,env={'PATH':'/usr/bin:/bin','HOME':'/root'})
    if p.returncode:raise ValueError()
    return p.stdout.decode().strip()
def redis(line):
    return run('redis','REDISCLI_AUTH="$REDIS_PASSWORD" exec redis-cli --raw',line+'\n')
def context(cfg):
    token=load(INPUT)['ADMIN_SMOKE_SESSION_TOKEN']
    key=cfg['SESSION_SECRET']
    if not re.fullmatch(r'[A-Za-z0-9_+.~/=-]+',token):raise ValueError()
    tag=mac(key,token)
    result=run('postgres','exec psql -X -qAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',f"""
    begin read only;
    select json_build_array(u.id,u.email) from sessions s join users u on u.id=s.user_id
    where s.token_hash='{tag}' and s.revoked_at is null and s.expires_at>now() and s.absolute_expires_at>now()
    and u.status='active' and u.email_verified_at is not null
    and exists(select 1 from user_profiles p where p.user_id=u.id)
    and exists(select 1 from platform_role_assignments r where r.user_id=u.id and r.role='super_admin' and r.active and r.revoked_at is null);
    commit;
    """)
    if not result:sys.exit('Dağıtım oturumu süresi dolmuş veya etkin bir süper yöneticiye ait değil. Yetkili oturumu yenileyin.')
    uid,email=json.loads(result)
    parts=['admin-mail-v1',token,uid,'super_admin',email]
    return 'admin:mail:'+mac(key,json.dumps(parts,ensure_ascii=False,separators=(',',':'))),email
def approval(cfg):
    prefix,email=context(cfg)
    if redis('SET '+prefix+':deploy-limit 1 EX 90 NX')!='OK':sys.exit('Yeni kod için en az 90 saniye bekleyin.')
    code=str(secrets.randbelow(900000)+100000)
    conn=http.client.HTTPSConnection('api.resend.com',timeout=12)
    try:
        params={'from':'SosyoSpark <'+cfg['RESEND_FROM_EMAIL']+'>','to':[email],'subject':'SosyoSpark dağıtım kontrolü','text':'Dağıtım oturumunuz için doğrulama kodunuz '+code+'. Yalnızca kendi başlattığınız SSH dağıtım onayında kullanın. Kod 5 dakika geçerlidir. Kimseyle paylaşmayın.'}
        conn.request('POST','/emails',json.dumps(params).encode(),{'Content-Type':'application/json','Authorization':'Bearer '+cfg['RESEND_API_KEY'],'User-Agent':'SosyoSparkApproval/1.0'})
        response=conn.getresponse()
        if response.status not in (200,201,202) or not json.loads(response.read(4096)).get('id'):raise ValueError()
    finally:conn.close()
    expires=time.monotonic()+300
    print('Dağıtım oturumuna bağlı yöneticinin doğrulanmış e-postasına kod gönderildi.')
    for _ in range(5):
        entered=getpass.getpass('Altı haneli kodu girin: ').strip()
        if time.monotonic()>=expires:sys.exit('Kodun süresi doldu.')
        if re.fullmatch('[0-9]{6}',entered) and hmac.compare_digest(code,entered):
            if context(cfg)!=(prefix,email) or redis('SET '+prefix+':ok 1 EX 5400')!='OK':raise ValueError()
            until=datetime.now(timezone(timedelta(hours=3)))+timedelta(minutes=90)
            print('Dağıtım oturumu doğrulandı. Şimdi dağıtımı başlatabilirsiniz. Türkiye saatiyle son geçerlilik',until.strftime('%d.%m.%Y %H.%M'))
            return
        print('Kod eşleşmedi.')
    sys.exit('Deneme sınırına ulaşıldı.')
if __name__=='__main__':
    try:
        os.umask(0o077)
        if os.geteuid() or len(sys.argv)!=1 or not sys.stdin.isatty():sys.exit('Yalnızca root SSH terminalinde çalıştırın.')
        with open('/run/sosyospark-deploy-approval.lock','a') as f:
            fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
            approval(load(PROFILE))
    except (Exception,KeyboardInterrupt):sys.exit('Dağıtım onayı tamamlanamadı. Oturumu, posta hizmetini ve veri servislerini kontrol edin.')
