"""Read public CES listings. Keep the last complete snapshot if a feed fails validation."""
from concurrent.futures import ThreadPoolExecutor
from award_topics import classify
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
import json, math, re, sys, time

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'updates.json'
HOST = 'https://www.ces.tech/'
END = '2027-01-17T00:00:00Z'
AWARD = '/ces-innovation-awards/2027/'
EVENT = '/schedule/'
SPACE = re.compile(r'\s+')
TIME = re.compile(r'(\d{1,2}:\d\d\s*[AP]M)\s*[-–—]\s*(\d{1,2}:\d\d\s*[AP]M)',re.I)

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def fetch(path):
    for attempt in range(3):
        try:
            req = Request(HOST + path,headers={'User-Agent':'CES2027-Visitor-Guide/1.0 (+https://99ggagga.github.io/ces2027/)'})
            with urlopen(req, timeout=22) as r:
                require(r.url.startswith(HOST) and r.status==200,'unexpected response')
                data = r.read(5_000_001)
                require(1000<len(data)<=5_000_000,'invalid listing size')
                return data.decode('utf-8')
        except (OSError,ValueError):
            if attempt==2: raise
            time.sleep(2**attempt)

def slug(href, prefix):
    url=urlsplit(urljoin(HOST,href))
    if url.netloc!='www.ces.tech' or url.scheme!='https' or url.query or not url.path.startswith(prefix):
        return ''
    key=url.path[len(prefix):].strip('/')
    return key if re.fullmatch(r'[\w%~.-]{1,350}',key) and '..' not in key and key!='.' else ''

class Listing(HTMLParser):
    """Only the title, time, location and category fields of public cards."""
    def __init__(self, prefix):
        super().__init__()
        self.prefix=prefix
        self.main=False
        self.stack=[]
        self.text=[]
        self.rows={}
        self.active=None
        self.field=None

    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=='main': self.main=True
        if not self.main: return
        if tag=='div': self.stack.append(None)
        if tag=='a' and self.stack and not self.active:
            key=slug(attrs.get('href',''),self.prefix)
            if key:
                self.active={'key':key,'h3':[],'h4':[],'p':[],'span':[],'badge':[]}
                self.stack[-1]=self.active
        if not self.active: return
        if tag in ('h3','h4','p','span') and not self.field:
            self.field=tag
            self.active[tag].append('')
        if tag=='img' and 'Award' in attrs.get('alt',''):
            self.active['badge'].append(attrs['alt'])

    def handle_data(self, data):
        if self.main and data.strip(): self.text.append(data)
        if self.active and self.field: self.active[self.field][-1]+=data

    def handle_endtag(self, tag):
        if tag=='main': self.main=False
        if tag==self.field: self.field=None
        if tag!='div' or not self.main or not self.stack: return
        row=self.stack.pop()
        if not row: return
        self.active=self.field=None
        key=row.pop('key')
        row={k:[SPACE.sub(' ',v).strip() for v in vals] for k,vals in row.items()}
        if self.prefix==EVENT:
            if not row['h4'] or len(row['p'])<2: return
            m=TIME.fullmatch(row['p'][0])
            require(m,'unrecognized session time '+row['p'][0][:35])
            start,end=[datetime.strptime(v.replace(' ',''),'%I:%M%p').strftime('%H:%M') for v in m.groups()]
            record=dict(title=row['h4'][0],start=start,end=end,place=row['p'][1])
        else:
            if not row['h3'] or not row['p']: return
            require(any('2027' in b for b in row['badge']),'missing 2027 award type')
            record=dict(title=row['p'][0],company=row['h3'][0],best=any('Best of Innovation' in b for b in row['badge']),category=', '.join(dict.fromkeys(x for x in row['span'] if x)))
        require(record['title'] and max(len(str(v)) for v in record.values())<=600,'invalid field '+key)
        require(key not in self.rows,'duplicate '+key)
        self.rows[key]=record

def listing(path,prefix):
    parser=Listing(prefix)
    parser.feed(fetch(path))
    parser.close()
    return parser

def day(n):
    when=f'2027-01-{n:02d}'
    data=listing('schedule/?date='+when,EVENT)
    require(data.rows and len(data.rows)<=600,'missing day '+when)
    return {k:{'day':n,**v} for k,v in data.rows.items()}

def sessions():
    with ThreadPoolExecutor(2) as pool: days=list(pool.map(day,range(4,10)))
    rows={}
    for results in days:
        for key,r in results.items():
            require(key not in rows,'repeated schedule key '+key)
            rows[key]=r
    require(350<=len(rows)<=1300,'invalid schedule count')
    return rows

def award_page(n):
    return listing('ces-innovation-awards/'+('?page='+str(n) if n>1 else ''),AWARD)

def awards():
    first=award_page(1)
    text=SPACE.sub(' ',' '.join(first.text))
    count=re.search(r'1\s*[-–]\s*(\d+)\s+of\s+([\d,]+)\s+items',text,re.I)
    require(count,'missing award count')
    size,total=[int(x.replace(',','')) for x in count.groups()]
    require(8<=size<=100 and size==len(first.rows) and 350<=total<=1500,'unexpected award total')
    rows=first.rows
    with ThreadPoolExecutor(2) as pool:
        for page in pool.map(award_page,range(2,math.ceil(total/size)+1)):
            require(not (page.rows.keys() & rows.keys()),'overlapping award pages')
            rows.update(page.rows)
    require(len(rows)==total,f'award pages incomplete {len(rows)}/{total}')
    site=ElementTree.fromstring(fetch('sitemap.xml'))
    keys={slug(loc.text or '',AWARD) for loc in site.iterfind('.//{*}loc')}
    keys.discard('')
    require(not keys or len(keys & set(rows))>=min(340,len(rows)),'unexpected awards year or mismatch')
    return rows

def reconcile(prev,new,now,kind):
    old=prev.get('items',{})
    require(not old or 0.90*len(old)<=len(new)<=2.2*len(old),'abrupt change in '+kind)
    waiting=[]
    result={}
    for key,row in new.items():
        item=old.get(key)
        if item:
            prior={k:item.get(k) for k in row}
            if row==prior and not item.get('missing'):
                result[key]=item
                continue
            if item.get('added'): row['added']=item['added']
            row.update(changed=now,previous=prior)
        elif old: row['added']=now
        if kind=='awards' and row.get('added'):
            # Even when photo processing is unavailable, retain title-based matches.
            row['topics']=classify(row)
        result[key]=row
    for key in old.keys()-new.keys():
        item=old[key]
        if not item.get('missing') and key in prev.get('waiting',[]):
            item={**item,'missing':now}
        elif not item.get('missing'): waiting.append(key)
        result[key]=item
    return {'checked':now,'items':result,'waiting':sorted(waiting)}

def run():
    now=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    if now>=END:
        print('Guide closed')
        return
    report=json.loads(TARGET.read_text('utf-8')) if TARGET.exists() else {'schema':1}
    errors=[]
    for name,reader in [('sessions',sessions),('awards',awards)]:
        try:
            rows=reader()
            data=reconcile(report.get(name,{}),rows,now,name)
            report[name]=data
            print(name,now,len(rows),'added',sum(x.get('added')==now for x in data['items'].values()),'changed',sum(x.get('changed')==now for x in data['items'].values()),flush=True)
        except Exception as e:
            print(name,'retaining previous version:',type(e).__name__,str(e).replace('\n',' ')[:155],flush=True)
            errors.append(name)
    if not all(k in report for k in ('sessions','awards')): raise SystemExit('Incomplete first snapshot')
    if len(errors)<2:
        raw=json.dumps(report,ensure_ascii=False,sort_keys=True,separators=(',',':'))
        require(len(raw.encode())<=1_500_000,'unexpected size')
        tmp=TARGET.with_suffix('.tmp')
        tmp.write_bytes(raw.encode('utf8'))
        tmp.replace(TARGET)
    if errors: sys.exit(1)

if __name__=='__main__': run()
