"""Create Korean previews for newly released CES 2027 awards, on the runner only."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, parse_qs, quote, urlencode
from urllib.request import Request, urlopen
import json, os, re, sys, time
from ces_update import TARGET, HOST, AWARD, SPACE, fetch, require

# OPUS-MT, Helsinki-NLP (CC BY 4.0), https://huggingface.co/Helsinki-NLP/opus-mt-tc-big-en-ko
MODEL = 'Helsinki-NLP/opus-mt-tc-big-en-ko'
REV = '7f949d06b1b9d55f24916b7c6ba58850fce139d9'
# The original export conflates the source and target vocabularies (OPUS-MT-train #81).
# Load only the corrected tokenizer data from Helsinki-NLP PR 7.
TOK_REV = '67b328077e6187b0078311212427d0b6c5d9683a'
PHOTO = Path(os.environ['RUNNER_TEMP'])/'ces-data'/'award-images'
END_TIME = 1800144000

class Detail(HTMLParser):
    """Stop before recommendations. Both related awards and the main product have pictures."""
    def __init__(self):
        super().__init__()
        self.main=False
        self.heading=[]
        self.text=[]
        self.image=''
        self.in_heading=False
        self.level=0
        self.started=False
        self.done=False

    def handle_starttag(self,tag,attrs):
        if tag=='main':self.main=True
        if self.main and tag=='h1' and not self.started:
            self.started=self.in_heading=True
        if not self.started or self.done:return
        if tag in ('h2','footer','aside'):
            self.done=True
            return
        a=dict(attrs)
        if tag=='div' and (self.level or 'rich-text' in (a.get('class') or '').split()):
            self.level+=1
        if tag=='img' and not self.image:
            src=a.get('src') or ''
            if '/media/' in src and 'badge' not in src.lower() and not (a.get('alt') or '').lower().endswith(' award'):
                self.image=src
        if self.level and tag in ('p','br','li'):self.text.append(' ')

    def handle_endtag(self,tag):
        if tag=='h1':self.in_heading=False
        if tag=='main':self.done=True
        if tag=='div' and self.level:
            self.level-=1
            if not self.level:self.text.append(' ')

    def handle_data(self,data):
        if self.done:return
        if self.in_heading:self.heading.append(data)
        if self.level:self.text.append(data)

def photo(src):
    url=urlsplit(urljoin(HOST,src))
    require(url.scheme=='https' and url.netloc=='www.ces.tech' and url.path.startswith('/media/') and '..' not in url.path,'unexpected photo origin')
    version=parse_qs(url.query).get('v',[''])[0]
    path=quote(url.path,safe='/%-._~')
    for w in (640,420):
        opt=urlencode(dict(v=version,width=w,format='webp',quality=80))
        req=Request(HOST.rstrip('/')+path+'?'+opt,headers={'User-Agent':'CES2027-Visitor-Guide/1.0 (+https://99ggagga.github.io/ces2027/)'})
        with urlopen(req,timeout=15) as resp:
            require(resp.url.startswith(HOST+'media/') and resp.status==200,'photo redirect')
            data=resp.read(220001)
        if len(data)>220000:continue
        require(len(data)>500 and data[:4]==b'RIFF' and data[8:12]==b'WEBP' and int.from_bytes(data[4:8],'little')+8==len(data),'invalid WebP')
        name=sha256(data).hexdigest()[:32]+'.webp'
        PHOTO.mkdir(exist_ok=True)
        (PHOTO/name).write_bytes(data)
        return name
    raise ValueError('photo too large')

def pick_sentence(text):
    text=SPACE.sub(' ',text).strip()
    parts=re.split(r'(?<!\bDr\.)(?<!\bMr\.)(?<!\bMs\.)(?<!\bInc\.)(?<=[.!?])\s+(?=[A-Z0-9“"])',text)
    options=[s for s in parts[:5] if 35<=len(s)<=440 and 'http' not in s and '@' not in s]
    if not options:return ''
    def quality(s):
        score=3 if re.search(r'\b(is (?:the |a[n]? )|enables?|allows?|combines?|uses?|delivers?|designed|converts?|provides?|helps?|integrates?|detects?|supports?|reduces?|monitors?|eliminates?|offers?|equipped)\b',s,re.I) else 0
        if re.match(r'(we |this |it |these |our |with |by |they |users |in the )',s,re.I):score-=2
        if re.search(r'\b(market|award|patented|percent)\b|%',s,re.I):score-=1
        return score
    return max(options,key=quality)

def detail(pair):
    key,item=pair
    if time.time()>=END_TIME:return ''
    try:
        p=Detail()
        p.feed(fetch(AWARD.strip('/')+'/'+quote(key,safe='%')+'/'))
        p.close()
        norm=lambda s: re.sub(r'[\W_]+','',s.casefold())
        require(norm(''.join(p.heading))==norm(item['title']),'title mismatch')
        if not (item.get('photo') and (PHOTO/item['photo']).is_file()) and p.image:
            try:item['photo']=photo(p.image)
            except (OSError,ValueError) as exc:print('photo retry',key,type(exc).__name__)
        if not item.get('ko'):return pick_sentence(''.join(p.text))
    except (OSError,ValueError) as exc:print('detail retry',key,type(exc).__name__)
    return ''

def translate(pairs):
    import torch
    from transformers import MarianMTModel, MarianTokenizer
    torch.set_num_threads(min(4,os.cpu_count() or 2))
    tok=MarianTokenizer.from_pretrained(MODEL,revision=TOK_REV)
    model=MarianMTModel.from_pretrained(MODEL,revision=REV,use_safetensors=True).eval()
    control=tok(['The battery stores energy and provides power to the robot.'],return_tensors='pt')
    with torch.inference_mode():
        check=tok.batch_decode(model.generate(**control,num_beams=3,max_new_tokens=60),skip_special_tokens=True)[0]
    print('control',check)
    require('로봇' in check and ('배터리' in check or '전지' in check),'translation control failed')
    pairs.sort(key=lambda p:len(p[1]))
    for pos in range(0,len(pairs),8):
        if time.time()>=END_TIME:break
        batch=pairs[pos:pos+8]
        inputs=tok([s for item,s in batch],padding=True,return_tensors='pt')
        with torch.inference_mode():
            output=model.generate(**inputs,num_beams=3,max_new_tokens=150,no_repeat_ngram_size=5)
        for (item,source),target in zip(batch,tok.batch_decode(output,skip_special_tokens=True)):
            target=SPACE.sub(' ',target).strip()
            if os.environ.get('CES_SAMPLE')=='yes':print('translation check',target[:190])
            if (12<=len(target)<=380 and len(re.findall('[가-힣]',target))>=6 and
                    not re.search(r'https?://|[<>\u4e00-\u9fff]|(.)\1{7}|(.{6,})\2{2}',target)
                    and not set(re.findall(r'\d+(?:\.\d+)?',target))-set(re.findall(r'\d+(?:\.\d+)?',source))):
                item['ko']=target

def pending(rows):
    return [(key,item) for key,item in rows.items() if item.get('added') and not item.get('missing')
            and not (item.get('ko') and item.get('photo') and (PHOTO/item['photo']).is_file())]

def run():
    global PHOTO
    report=json.loads(TARGET.read_text('utf8'))
    rows=report['awards']['items']
    work=pending(rows)
    test=os.getenv('CES_SAMPLE')=='yes' and not work
    if '--needed' in sys.argv:
        print('needed='+('yes' if work or test else 'no'))
        return
    if test:
        work=[(key,dict(item)) for key,item in rows.items() if key.startswith(('millitrack-amrplus-','iron-nitride-magnet','8-inch-light-field-'))]
        require(len(work)>=2,'test records absent')
        PHOTO=Path(os.environ['RUNNER_TEMP'])/'sample-photos'
    if not work:return
    with ThreadPoolExecutor(2) as pool:
        texts=list(pool.map(detail,work))
    todo=[(item,s) for (_,item),s in zip(work,texts) if s]
    try:
        if todo:translate(todo)
    finally:
        print('awards processed',len(work),'photos',sum(bool(r.get('photo')) for k,r in work),'Korean',sum(bool(r.get('ko')) for k,r in work),flush=True)
        if not test:
            raw=json.dumps(report,ensure_ascii=False,sort_keys=True,separators=(',',':'))
            require(len(raw.encode())<=1500000,'unexpected feed size')
            tmp=TARGET.with_suffix('.tmp')
            tmp.write_bytes(raw.encode('utf8'))
            tmp.replace(TARGET)
    if test:
        for key,item in work:print('sample',key[:18],item.get('ko','no translation'))
        require(all(r.get('photo') and r.get('ko') for k,r in work),'award example failed')
    else:
        print('pending next run',len(pending(rows)))

if __name__=='__main__':run()
