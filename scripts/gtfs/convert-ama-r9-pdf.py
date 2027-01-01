"""Generate R8 + R9 from audited source PDFs; never edit the historical R8 snapshot."""
import argparse, csv, hashlib, json, re, shutil, datetime as dt
from collections import defaultdict
from pathlib import Path
from pypdf import PdfReader

root = Path.cwd()
p = root / "gtfs/raw/bus/ama/2026-06-11"
def read(n):
 with (p/(n+'.txt')).open(newline='') as f:return list(csv.DictReader(f))
def split_rows(text):
 return [m for line in text.splitlines() if len(m:=re.findall(r'\d{1,2}:\d{2}',line))>1]
def fmt(t):
 a,b=t.split(':');return f'{int(a):02d}:{b}:00'
def ids(values):return [f'{x}_01' for x in values]
def exclude(values,not_stops):return [x for x in values if x not in not_stops]
# Page order: normal, Obon, winter. Column mapping checked against rendered official PDF.
W1=[111,112,201,202,203,204,209,118,119,120,121,126]
W2=[207,206,205,208,209,118,119,120,121,115,113,111]
W3=[126,113,201,202,203,204,205,206,207,208,209,118,119,120,125,126,113,111]
W3winter=[126,113,115,118,209,205,206,207,204,203,202,201,112,113,126,113,111]
W4=[111,113,201,202,203,204,209,118,117,116,115,114,113,112,111]
W5=[111,112,113,126,125,123,120,118,209,208,205,206,207,204,203,202,201,112,113,111]
W6=W5[:-1]+[126]
W7=[126,125,123,120,118,209,208,205,206,207,204,203,202,201,112,111]
H1=[111,112,201,202,203,204,205,206,207,208,209,118,119,120,125,126]
H2=[126,112,201,202,203,204,205,206,207,208,209,118,119,120,125,126,111]
H2winter=[126,123,120,118,209,205,206,207,204,203,202,201,112,126,111]
H3=[111,112,126,125,123,120,118,209,208,205,206,207,204,203,202,201,112,111]
H4=H3[:-1]+[126]
F=list(range(100,127));R=F[::-1]
north=[104,105,106,107];west=[117,118,119]
FS=[F,F,[100,109],F,exclude(F,north),exclude(F,north+west),F,[100,109]]
RS=[[109,108,103,102,100],exclude(R,north),R,[109,108,103,102,100],R,exclude(R,north+west),exclude(R,west),exclude(R,[113])]
FO=[F,F,[100,109],F,F,exclude(F,west),F,[100,109]]
RO=[[109,108,103,102,100],exclude(R,north),R,[109,108,103,102,100],exclude(R,west),exclude(R,north),exclude(R,west),exclude(R,[113])]
metadata=json.loads((root/'gtfs/sources/ama.bus.json').read_text())
documents=metadata['legacySourceDocuments']+metadata['sourceDocuments']
for doc in documents:
 file=root/doc['file']
 if hashlib.sha256(file.read_bytes()).hexdigest()!=doc['sha256']:
  raise ValueError(f'PDF SHA-256 mismatch: {file}')
def pdf(doc_id):
 return PdfReader(root/next(d['file'] for d in documents if d['id']==doc_id))
amapdf=pdf('ama-20261221')
toyodapdf=pdf('toyoda-20261221')
if len(amapdf.pages)!=3 or len(toyodapdf.pages)!=2:
 raise ValueError('Unexpected R9 PDF page count')
def text(doc,page):return doc.pages[page].extract_text().replace('：',':')
def expected_amapage(page,kind,doc=amapdf):
 ts=text(doc,page).split('土、日、祝日運行便')
 assert len(ts)==2
 if kind=='weekday':
  maps=[W1,W2,W3winter if page==2 else W3,W4,W5,W6,W7];rows=split_rows(ts[0]);tag='W'
 else:
  maps=[H1,H2winter if page==2 else H2,H3,H4,W7];rows=split_rows(ts[1]);tag='H'
 assert len(rows)==len(maps)
 expected=[]
 for i,(m,r) in enumerate(zip(maps,rows),1):
  if len(m)!=len(r): raise ValueError(f'Ama page {page+1} {tag}{i}: {len(m)} stops, {len(r)} times')
  expected.append((tag+str(i),list(zip(ids(m),map(fmt,r)))))
 return expected
def expected_toyodapage(page,kind):
 ts=re.split('隠岐汽船乗場発\\s*豊田行便',text(toyodapdf,page));assert len(ts)==2
 expected=[]
 for tag,maps,rows in [('F',FS if page==0 else FO,split_rows(ts[0])),('R',RS if page==0 else RO,split_rows(ts[1]))]:
  assert len(rows)==len(maps)
  for i,(m,r) in enumerate(zip(maps,rows),1):
   assert len(m)==len(r),(page,tag,i,m,r)
   pairs=[(k,fmt(t)) for k,t in zip(ids(m),r) if kind!='holiday' or k!='113_01']
   expected.append((tag+str(i),pairs))
 return expected

# The official periods in calendar order; Jan 1 is outside both PDF tables.
PERIODS=[
 ('TOYODA','NORMAL',1,'20270102','20270809',0),
 ('TOYODA','OBON',1,'20270810','20270816',1),
 ('TOYODA','NORMAL',2,'20270817','20271231',0),
 ('AMA','WINTER',1,'20270102','20270228',2),
 ('AMA','NORMAL',1,'20270301','20270809',0),
 ('AMA','OBON',1,'20270810','20270816',1),
 ('AMA','NORMAL',2,'20270817','20270831',0),
 ('AMA','WINTER',2,'20270901','20271231',2),
]
# Cabinet Office: https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html
HOLIDAYS='20270101 20270111 20270211 20270223 20270321 20270322 20270429 20270503 20270504 20270505 20270719 20270811 20270920 20270923 20271011 20271103 20271123'.split()
ROUTES={'W1':'21','W2':'22','W3':'23','W4':'24','W5':'25','W6':'26','W7':'27','H1':'21','H2':'23','H3':'25','H4':'26','H5':'27'}

def weekday(date):
 return dt.datetime.strptime(date,'%Y%m%d').weekday()<5

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--output',type=Path,default=root/'gtfs/raw/bus/ama'/metadata.get('exceptionRawDate',metadata['currentRawDate']))
 parser.add_argument('--current',action='store_true')
 parser.add_argument('--no-report',action='store_true')
 args=parser.parse_args()
 if args.output.resolve()==p.resolve():
  raise ValueError('Historical R8 raw snapshot is immutable')
 if metadata.get('serviceExceptions') and args.output.resolve()==(root/'gtfs/raw/bus/ama'/metadata['currentRawDate']).resolve():
  raise ValueError('Historical R9 PDF snapshot is immutable')
 calendar,exceptions,trips,times=[read(n) for n in ['calendar','calendar_dates','trips','stop_times']]
 names={row['stop_id']:row['stop_name'] for row in read('stops')}
 def stop_times(trip_id,pairs):
  headsign=names[pairs[-1][0]]
  return [dict(trip_id=trip_id,arrival_time=t,departure_time=t,stop_id=k,stop_sequence=str(i+1),stop_headsign=headsign,pickup_type=str(int(i==len(pairs)-1)),drop_off_type=str(int(i==0)),timepoint='1') for i,(k,t) in enumerate(pairs)]
 # Correct only R8 current winter (Sep-Dec); exact four rows from revised R8 PDF.
 # Keep the old raw snapshot, trip IDs, and all non-target rows.
 winter=pdf('ama-20260611')
 corrections={}
 for kind,tags in [('weekday',{'W2','W6'}),('holiday',{'H1','H4'})]:
  for tag,pairs in expected_amapage(2,kind,winter):
   if tag not in tags: continue
   matches=[tr for tr in trips if tr['service_id']==f'R8_AMA_P4_01_{kind}' and re.search(f'_{tag}_[0-9]+$',tr['trip_id'])]
   if len(matches)!=1: raise ValueError(f'Unexpected R8 trip: {kind} {tag}')
   tr=matches[0]
   tr['trip_headsign']=names[pairs[-1][0]]
   corrections[tr['trip_id']]=stop_times(tr['trip_id'],pairs)
 corrected=[]
 for row in times:
  tid=row['trip_id']
  if tid not in corrections: corrected.append(row)
  elif row['stop_sequence']=='1': corrected.extend(corrections[tid])
 times=corrected
 if len(corrections)!=4: raise ValueError('Expected exactly four R8 corrected trips')
 for group,season,index,start,end,page in PERIODS:
  for kind in ('weekday','holiday'):
   sid=f'R9_{group}_{season}_{index:02d}_{kind}'
   flags='1111100' if kind=='weekday' else '0000011'
   calendar.append(dict(service_id=sid,**dict(zip(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'],flags)),start_date=start,end_date=end))
   for date in HOLIDAYS:
    if start<=date<=end and (kind=='weekday' or weekday(date)):
     exceptions.append(dict(service_id=sid,date=date,exception_type='2' if kind=='weekday' else '1'))
   rows=expected_toyodapage(page,kind) if group=='TOYODA' else expected_amapage(page,kind)
   for tag,pairs in rows:
    route='10' if group=='TOYODA' else ROUTES[tag]
    if group=='AMA' and page==2: route={'W3':'28','H2':'29'}.get(tag,route)
    time=pairs[0][1][:5].replace(':','').lstrip('0')
    tid=f'R9_{route}_{sid}_{tag}_{time}'
    trip=dict(route_id=route,service_id=sid,trip_id=tid,trip_headsign=names[pairs[-1][0]],direction_id='1' if tag.startswith('R') else '0',block_id='',trip_short_name='',shape_id='',jp_trip_desc='',jp_pattern_id=f'R9_{group}_{tag[0]}{page+2}{tag[1:]}')
    trips.append(trip)
    times.extend(stop_times(tid,pairs))
 # Apply dated official cancellations without changing the original PDF snapshot.
 for notice in metadata.get('serviceExceptions',[]):
  sid,date,kind=notice['serviceId'],notice['date'],notice['exceptionType']
  service=next((row for row in calendar if row['service_id']==sid),None)
  day=dt.datetime.strptime(date,'%Y%m%d').weekday()
  day_column=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][day]
  if (not service or kind!='2' or len(date)!=8 or
      not service['start_date']<=date<=service['end_date'] or service[day_column]!='1' or
      any(row['service_id']==sid and row['date']==date for row in exceptions)):
   raise ValueError(f'Invalid or duplicate service cancellation: {sid} {date}')
  exceptions.append(dict(service_id=sid,date=date,exception_type=kind))
 if len(trips)!=432 or len(times)!=7929: raise ValueError(f'Unexpected counts {len(trips)} trips {len(times)} times')
 feed_info=read('feed_info')
 feed_info[0].update(feed_end_date='20271231',feed_version='R8_R9_20261221')
 # Keep the adopted conversion timestamp fixed for reproducible output.
 source_info=dict(version=1,sourceId=metadata['sourceId'],sourceUpdatedAt=metadata['currentRawDate'],officialPageUpdatedAt=metadata['officialPageUpdatedAt'],convertedAt=metadata.get('convertedAt','2026-12-26T05:10:52.241362+00:00'),feedVersion='R8_R9_20261221',legacyEndDate='2026-05-31',documents=documents,serviceExceptions=metadata.get('serviceExceptions',[]))
 output_dirs=[args.output]
 if args.current: output_dirs.append(root/'gtfs/current/bus/ama')
 for output in output_dirs:
  output.mkdir(parents=True,exist_ok=True)
  for name in ['agency','routes','stops','fare_attributes','fare_rules','transfers','translations']:
   source=p/(name+'.txt')
   target=output/(name+'.txt')
   if output.resolve() == (root/'gtfs/current/bus/ama').resolve():
    shutil.copyfile(source,target)
   else:
    target.write_bytes(source.read_bytes().replace(b'\r\n',b'\n'))
  for name,rows in [('calendar',calendar),('calendar_dates',exceptions),('trips',trips),('stop_times',times),('feed_info',feed_info)]:
   with (output/(name+'.txt')).open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(read(name)[0]),lineterminator='\n')
    writer.writeheader();writer.writerows(rows)
  (output/'source_info.json').write_text(json.dumps(source_info,ensure_ascii=False,indent=2)+'\n')
 if not args.no_report:
  report=root/'gtfs/reports/bus/ama/2026-12-21.r9-pdf-conversion.json'
  report.parent.mkdir(parents=True,exist_ok=True)
  report.write_text(json.dumps(dict(feedVersion=source_info['feedVersion'],counts=dict(trips=len(trips),stopTimes=len(times),services=len(calendar)),correctedR8Trips=sorted(corrections),documents=documents),ensure_ascii=False,indent=2)+'\n')
 print(f'R9 GTFS: {len(calendar)} services, {len(trips)} trips, {len(times)} stop_times')
if __name__=='__main__': main()
