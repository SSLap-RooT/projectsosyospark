"""Tek sunuculuk SosyoSpark izleyicisi. Yalnız sabit metinler dışarı çıkar."""
from datetime import datetime,timezone,timedelta
from pathlib import Path
import subprocess,sys,json,time,shutil,os,stat,http.client,hashlib,fcntl,re,grp,tempfile
BASE=Path('/opt/sosyospark')
ROOT=Path('/var/lib/sosyospark-monitor')
REPORT=Path('/run/sosyospark-monitor')
SETTINGS=Path('/etc/sosyospark-monitor/send.json')
CERT='/etc/letsencrypt/live/sosyospark.com/fullchain.pem'
STATE=ROOT/'state.json'
GIB=1024**3
TR=timezone(timedelta(hours=3))
def run(*args):
    return subprocess.run(args,timeout=12,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env={'PATH':'/usr/bin:/bin','LC_ALL':'C'}).stdout.decode(errors='replace').strip()
def put(path,content,shared=False):
    fd,name=tempfile.mkstemp(dir=path.parent)
    with os.fdopen(fd,'w') as f:
        json.dump(content,f,ensure_ascii=False)
        f.flush()
        os.fsync(fd)
        if shared:
            os.fchown(fd,0,grp.getgrnam('sosyospark-api').gr_gid)
            os.fchmod(fd,0o640)
    os.replace(name,path)
def disk(usage):
    left=usage.free/GIB
    pct=usage.free*100/usage.total
    level=2 if left<=8 or pct<=10 else 1 if left<9 or pct<=20 else 0
    return level,f'Diskte {left:.1f} GiB boş alan var. Yedekleme için 8 GiB sınırını koruyun.'.replace('.',',',1)
def storage_summary(now, usage, backups, history):
    # Sample at most once per hour. Growth is the change in used blocks.
    samples=[]
    try:
        saved=json.loads(history.read_bytes())
        samples=[[ts,used] for ts,used in saved if type(ts)==int and type(used)==int
                 and used>=0 and 0<=now-ts<=25*3600]
    except (OSError, ValueError, TypeError):
        pass
    if not samples or now-samples[-1][0]>=3600:
        samples.append([now,usage.used])
        put(history,samples[-26:])
    previous=min(samples,key=lambda pair:abs(now-86400-pair[0]))
    delta=usage.used-previous[1] if abs(now-86400-previous[0])<=3600 else None
    archives=[]
    for item in backups.glob('daily-*.dump'):
        if not re.fullmatch(r'daily-[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}\.dump',item.name):
            continue
        try:
            st=item.lstat()
        except FileNotFoundError:
            continue
        if (stat.S_ISREG(st.st_mode) and st.st_nlink==1 and st.st_size>0 and st.st_uid==0
                and stat.S_IMODE(st.st_mode)==0o600 and 0<st.st_mtime<=now):
            archives.append(int(st.st_mtime))
    return dict(freeBytes=usage.free,changeBytes=delta,archiveAt=max(archives,default=None))

def check(now):
    issues={}
    level,msg=disk(shutil.disk_usage(BASE))
    if level:issues['disk']=(level,msg)
    units={'nginx':'Web sunucusu','ssh':'Uzak erişim','docker':'Konteyner yöneticisi','sosyospark-api':'Uygulama sunucusu','sosyospark-web':'Web uygulaması','sosyospark-worker':'Arka plan işleri','sosyospark-daily-backup.timer':'Günlük yedek zamanlayıcısı','certbot.timer':'Sertifika yenileme zamanlayıcısı'}
    sockets=run('ss','-Hltpn')
    for unit,name in units.items():
        active=run('systemctl','is-active',unit)=='active'
        if unit in ('sosyospark-web','sosyospark-api'):
            port=3000 if unit.endswith('web') else 4000
            active=active and f'127.0.0.1:{port} ' in sockets
        if not active:issues[unit]=(2,name+' çalışmıyor veya hazır değil.')
    for role,name in {'postgres':'Veritabanı','redis':'İş kuyruğu','minio':'Medya deposu','mailpit':'Test posta servisi'}.items():
        if run('docker','inspect','--format','{{.State.Health.Status}}','sosyospark-'+role)!='healthy':
            issues[role]=(2,name+' sağlıklı görünmüyor.')
    try:
        cert=run('openssl','x509','-in',CERT,'-noout','-enddate').split('=',1)[1]
        days=(datetime.strptime(cert,'%b %d %H:%M:%S %Y GMT').replace(tzinfo=timezone.utc).timestamp()-now)//86400
        if days<=21:issues['cert']=(2 if days<=7 else 1, f'Site sertifikasının kalan süresi {int(days)} gün. Yenilemeyi kontrol edin.')
    except Exception:issues['cert']=(2,'Site sertifikasının süresi okunamadı.')
    dates=[]
    for path in (BASE/'backups').glob('daily-*.dump'):
        st=path.lstat()
        if stat.S_ISREG(st.st_mode) and st.st_size and st.st_uid==0 and stat.S_IMODE(st.st_mode)==0o600:dates.append(st.st_mtime)
    if not dates or not 0<=now-max(dates)<27*3600:issues['stale']=(2,'Son 27 saatte geçerli bir günlük veritabanı arşivi bulunamadı.')
    if run('systemctl','show','--value','-p','Result','sosyospark-daily-backup.service')!='success':issues['backup']=(2,'Günlük veritabanı yedekleme işi hata verdi.')
    if run('journalctl','--since','-6min','-q','--no-pager','-t','systemd','-o','cat','-g',r'sosyospark-kopya-.*(Failed|failure|failed)','-n','1'):
        issues['manual']=(2,'Elle başlatılan tam yedeklemenin sunucudaki kopyalama işlemi hata verdi.')
    return issues
def edge_summary(now,logs=Path('/var/log/nginx')):
    items=[]
    counts={k:0 for k in ('bot','search','scan','denied','error')}
    truncated=False
    for suffix in ('','.1'):
        file=logs/('sosyospark-security.log'+suffix)
        if not file.exists():continue
        fd=os.open(file,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
        with os.fdopen(fd,'rb') as f:
            info=os.fstat(fd)
            if not stat.S_ISREG(info.st_mode):continue
            start=max(0,info.st_size-1024*1024)
            f.seek(start)
            if start:f.readline(128)
            data=f.read(1024*1024).splitlines()
        for line in reversed(data):
            match=re.fullmatch(rb'([0-9]{10})[.][0-9]{3} (bot|search|scan|denied|error) ([1-5][0-9]{2})',line)
            if not match:continue
            sec=int(match[1])
            if sec<now-3600:break
            if sec>now+1:continue
            kind=match[2].decode()
            counts[kind]+=1
            if len(items)<15:items.append({'at':sec,'kind':kind,'status':int(match[3])})
        else:
            if start:truncated=True
    return {'counts':counts,'recent':items,'partial':truncated}
def event_summary():
    # Store counters only. Never persist SSH messages, users, source addresses or URLs.
    data=run('journalctl','-u','ssh','--since','-1hour','--no-pager','-q','-o','cat','-n','10000')
    return {'edge':edge_summary(time.time()),'sshDenied':len(re.findall(r'(?m)^(?:Invalid user |Failed (?:password|publickey) |Connection closed by invalid user )',data)),'sshOk':data.count('Accepted publickey for ')}
def changes(prev,issues,now,force=False):
    out={};messages=[]
    for key,(level,msg) in issues.items():
        old=prev.get(key,{})
        first=old.get('first',now)
        sent=old.get('sent',0)
        due=not sent or level>old.get('level',0) or now-sent>=21600
        if force or (due and (now-first>=90 or key in ('disk','cert','backup','stale','manual','monitor'))):
            messages.append(('Kritik' if level==2 else 'Uyarı')+' — '+msg)
            sent=now
        out[key]=dict(first=first,sent=sent,level=level,message=msg)
    for key,old in prev.items():
        if key not in issues and old['sent'] and key!='manual':messages.append('Düzeldi — Önceki uyarı artık geçerli değil. '+old['message'])
    return out,messages
def send(lines,now,test=False):
    settings=json.loads(SETTINGS.read_bytes())
    stamp=datetime.fromtimestamp(now,TR).strftime('%d.%m.%Y %H.%M')
    title='SosyoSpark sunucu uyarıları' if not test else 'SosyoSpark izleme sistemi denemesi'
    body=title+'\nTürkiye saatiyle '+stamp+'\n\n'+'\n'.join(lines)
    payload={'to':[settings['to']],'from':'SosyoSpark <'+settings['from']+'>','subject':title,'text':body}
    marker='spark-monitor-'+hashlib.sha256(json.dumps([test,lines,now//600]).encode()).hexdigest()
    conn=http.client.HTTPSConnection('api.resend.com',timeout=12)
    try:
        conn.request('POST','/emails',json.dumps(payload).encode(),{'Content-Type':'application/json','Authorization':'Bearer '+settings['key'],'Idempotency-Key':marker,'User-Agent':'SosyoSparkMonitor/1.0'})
        r=conn.getresponse()
        if r.status not in (200,201,202) or not json.loads(r.read(4096)).get('id'):raise RuntimeError('E-posta sağlayıcısı isteği kabul etmedi. HTTP '+str(r.status))
    finally:conn.close()
def main(mode):
    os.umask(0o077)
    with (ROOT/'lock').open('a') as f:
        fcntl.flock(f,fcntl.LOCK_EX)
        now=int(time.time())
        prev=json.loads(STATE.read_bytes()) if STATE.exists() else {}
        try:issues=check(now)
        except Exception:issues={'monitor':(2,'Sunucu kontrollerinin bir bölümü tamamlanamadı. İzleyiciyi kontrol edin.')}
        state,lines=changes(prev,issues,now,mode=='test')
        if mode=='check':
            print('Kontrol tamamlandı. Açık uyarılar',list(issues));return
        if mode=='test':lines=['İzleme sistemi kuruldu. Bu bir deneme iletisidir.']+lines
        try:counters=event_summary()
        except Exception:counters={}
        try:
            storage=storage_summary(now,shutil.disk_usage(BASE),BASE/'backups',ROOT/'usage.json')
        except Exception:
            storage=None
        put(REPORT/'summary.json',dict(at=now,storage=storage,**counters,alerts=[x['message'] for x in state.values()]),True)
        if lines:
            send(lines,now,mode=='test')
            print('E-posta sağlayıcı tarafından kabul edildi.')
        put(STATE,state)
if __name__=='__main__':
    try:
        if sys.argv[1:] not in (['check'],['run'],['test']):sys.exit(2)
        main(sys.argv[1])
    except Exception as exc:
        sys.exit(str(exc) if isinstance(exc,RuntimeError) else 'İzleme görevi başarısız oldu. Ayarları ve bağlantıyı kontrol edin.')
