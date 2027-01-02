"""Local speech timestamps and script alignment. stdin: LE header length, UTF-8 JSON, mono PCM16."""
import sys, json, re, unicodedata, difflib
from pathlib import Path
import numpy as np
import sherpa_onnx as so
from sudachipy import dictionary

RATE=16000
MODELS=Path(__file__).resolve().parents[1]/'private'/'srt-model'

def speech(audio):
    cfg=so.VadModelConfig()
    cfg.silero_vad.model=str(MODELS/'silero.onnx')
    cfg.silero_vad.min_silence_duration=.24
    cfg.silero_vad.min_speech_duration=.12
    cfg.silero_vad.max_speech_duration=10
    vad=so.VoiceActivityDetector(cfg,buffer_size_in_seconds=35)
    spans=[]
    for i in range(0,len(audio)+8192,512):
        a=audio[i:i+512]
        vad.accept_waveform(a if len(a)==512 else np.pad(a,(0,512-len(a))))
        while not vad.empty():
            s=vad.front
            spans.append((s.start,min(len(audio),s.start+len(s.samples))))
            vad.pop()
    return spans

def recognize(audio,spans):
    paths={k:str(MODELS/(k+'-epoch-99-avg-1.int8.onnx')) for k in ('encoder','decoder','joiner')}
    model=so.OfflineRecognizer.from_transducer(**paths,tokens=str(MODELS/'tokens.txt'),num_threads=3)
    # Keep context across short pauses. Cut inside silence and bound continuous speech.
    regions=[]
    cuts=[int(t*RATE)-1100 for t in pauses(audio)]
    for start,end in spans:
        for c in cuts:
            if start+RATE*.85<c<end-RATE*.7:
                regions.append([start,c])
                start=c
        regions.append([start,end])
    tokens=[]
    for i,(start,end) in enumerate(regions):
        left=max(0,start-4800,(regions[i-1][1]+start)//2 if i else 0)
        right=min(len(audio),end+4800,(end+regions[i+1][0])//2 if i+1<len(regions) else len(audio))
        while left<right:
            stream=model.create_stream()
            stream.accept_waveform(RATE,audio[left:min(right,left+26*RATE)])
            model.decode_stream(stream)
            def get(s,base):
                return [(w.replace('▁',''),base/RATE+t) for w,t in zip(s.result.tokens,s.result.timestamps)]
            batch=get(stream,left)
            last=batch[-1][1] if batch else left/RATE
            if end/RATE-last>1.25 and right-left<=26*RATE:
                retry=model.create_stream()
                pos=int(last*RATE)+1600
                retry.accept_waveform(RATE,audio[pos:right])
                model.decode_stream(retry)
                batch.extend(get(retry,pos))
            tokens.extend(batch)
            left+=26*RATE
    return tokens

def pauses(audio):
    # Measure 150 ms of consecutive silence at -50 dB, including frame boundaries.
    prev=-RATE
    onsets=[]
    for start in range(0,len(audio),RATE*20):
        active=np.flatnonzero(np.abs(audio[start:start+RATE*20])>10**(-50/20))+start
        if len(active):
            onsets.extend((active[np.diff(active,prepend=prev)>RATE*.15]/RATE).tolist())
            prev=active[-1]
    return onsets

def number(m):
    n=int(m.group())
    if n==0:return '零'
    out=''
    for k,unit in [(1000,'千'),(100,'百'),(10,'十'),(1,'')]:
        digit,n=divmod(n,k)
        if digit:out+=('' if digit==1 and k>1 else '一二三四五六七八九'[digit-1])+unit
    return out

def readings(tokenizer,text,times):
    # Normalize only the matching keys, never the displayed script.
    chars=[]; clock=[]
    for c,t in zip(text,times):
        for x in unicodedata.normalize('NFKC',c).upper():
            if x.isalnum() or x=='ー':
                chars.append(x);clock.append(t)
    s=''.join(chars)
    for m in reversed(list(re.finditer(r'(?<![0-9])[0-9]{1,4}(?![0-9])',s))):
        chars[m.start():m.end()]=number(m)
        clock[m.start():m.end()]=[clock[m.start()]]*len(number(m))
    kana=[]; stamps=[]
    for m in tokenizer.tokenize(''.join(chars)):
        key=m.reading_form() or m.surface()
        for i,k in enumerate(key):
            kana.append(k)
            stamps.append(clock[m.begin()+i*(m.end()-m.begin())//len(key)])
    return ''.join(kana),stamps

def align(script,tokens,onsets,duration,last):
    blocks=[b.strip('\n') for b in re.split(r'\n(?:[ \t　]*\n)+',script.replace('\r\n','\n').replace('\r','\n').lstrip('\ufeff')) if b.strip()]
    if not blocks or len(blocks)>600 or any(len(b)>8192 for b in blocks):
        raise ValueError('台本は空行で区切り、1〜600件にしてください')
    tok=dictionary.Dictionary().tokenizer()
    keys=[readings(tok,b,[0]*len(b))[0] for b in blocks]
    ref=''.join(keys)
    rec,clock=readings(tok,''.join(w for w,t in tokens),[t for w,t in tokens for _ in w])
    if not ref or not rec:raise ValueError('台本または音声から読みを取得できませんでした')
    if max(len(ref),len(rec))>24000:raise ValueError('長い台本・音声は分割してください')
    match=difflib.SequenceMatcher(None,ref,rec,autojunk=False)
    anchors=[];hits=np.zeros(len(ref),dtype=bool)
    for i,j,n in match.get_matching_blocks():
        hits[i:i+n]=True
        anchors.extend((k,clock[j+k-i]) for k in range(i,i+n))
    if len(anchors)<len(ref)*.25:
        raise ValueError('台本と音声の一致が少ないため停止しました。組み合わせを確認してください')
    x,y=zip(*anchors)
    offsets=np.cumsum([0]+list(map(len,keys)))
    starts=np.interp(offsets[:-1],x,y)
    rows=[];prev=-1
    for i,(block,start) in enumerate(zip(blocks,starts)):
        a,b=offsets[i:i+2]
        score=int(round(hits[a:b].sum()*100/max(1,b-a)))
        nearby=[t for t in onsets if prev+.4<t and abs(t-start)<=.55]
        onset=min(nearby,key=lambda t:abs(t-start)) if nearby else start
        warning=score<65 or onset<prev+.4 or not hits[a:min(b,a+4)].any()
        onset=max(prev+.401,onset)
        rows.append(dict(text=block,onsetMs=round(onset*1000),score=score,review=bool(warning)))
        prev=onset
    if prev>=duration:raise ValueError('字幕の位置を合わせられません。台本の読み飛ばしや音声の長さを確認してください')
    for i,r in enumerate(rows):
        lo=r['onsetMs']/1000-.08
        hi=rows[i+1]['onsetMs']/1000-.08 if i+1<len(rows) else duration
        r['heard']=''.join(w for w,t in tokens if lo<=t<hi)
        if not r['heard']:r['review']=True
    return dict(rows=rows,endMs=round(min(duration,max(last,tokens[-1][1],prev)+.5)*1000),
                match=round(match.ratio()*100))

def generate(script,audio):
    spans=speech(audio)
    if not spans:raise ValueError('発話が見つかりません。音声を確認してください')
    tokens=recognize(audio,spans)
    # Prefer speech to an isolated click just before a phrase.
    breaks=pauses(audio)
    regular=[]
    for i,t in enumerate(breaks):
        if i+1<len(breaks) and breaks[i+1]-t<.32 and any(abs(a/RATE-breaks[i+1])<.1 for a,b in spans):
            continue
        regular.append(t)
    return align(script,tokens,regular,len(audio)/RATE,spans[-1][1]/RATE)

if __name__=='__main__':
    try:
        src=sys.stdin.buffer
        n=int.from_bytes(src.read(4),'little')
        if not 0<n<=131072:raise ValueError('台本のサイズが不正です')
        script=json.loads(src.read(n))['script']
        if not isinstance(script,str) or len(script)>24000:raise ValueError('台本は24000文字以内にしてください')
        audio=np.frombuffer(src.read(),dtype='<i2').astype(np.float32)/32768
        result=generate(script,audio)
    except ValueError as e:
        result={'error':str(e)}
    print(json.dumps(result,ensure_ascii=True))