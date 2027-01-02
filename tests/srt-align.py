"""Run with private/srt-env/Scripts/python.exe."""
import runpy
from pathlib import Path
import numpy as np

engine=runpy.run_path(str(Path(__file__).resolve().parents[1]/'server/srt-align.py'))
def align(script,heard):
    tokens=[(ch,1+i*.12) for i,ch in enumerate(heard)]
    return engine['align'](script,tokens,[],10,8)

result=align('12月17日🎮\r\n木曜日です\r\n　\r\nみなさま、おはようございます！','十二月十七日木曜日です皆様おはようございます')
assert result['match']>=90 and len(result['rows'])==2
assert result['rows'][0]['text']=='12月17日🎮\n木曜日です'
assert result['rows'][0]['onsetMs']<result['rows'][1]['onsetMs']
skipped=align('おはようございます\n\nすいかを食べます\n\n今日は月曜日です','おはようございます今日は月曜日です')
assert skipped['rows'][1]['review']
for fn in [lambda:align('おはようございます','パイナップル'),lambda:engine['generate']('台本',np.zeros(16000,dtype=np.float32))]:
    try: fn()
    except ValueError:pass
    else:raise AssertionError('invalid input accepted')
print('PASS readings, layout, omissions, unrelated script, silence')
