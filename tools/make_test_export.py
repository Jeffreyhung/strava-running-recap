import struct, gzip, zipfile, math, datetime as dt
FE=631065600
def route(lat0,lon0,n=200,r=0.01,sq=0.6):
    return [(lat0+r*sq*math.sin(2*math.pi*i/n)*(1+0.2*math.sin(6*math.pi*i/n)), lon0+r*math.cos(2*math.pi*i/n)) for i in range(n+1)]
def gpx(pts,t0,typ):
    s=f'<?xml version="1.0"?><gpx><metadata><time>{t0.isoformat()}Z</time></metadata><trk><name>x</name><type>{typ}</type><trkseg>'
    for i,(a,b) in enumerate(pts): s+=f'<trkpt lat="{a}" lon="{b}"><ele>5</ele><time>{(t0+dt.timedelta(seconds=10*i)).isoformat()}Z</time></trkpt>'
    return (s+'</trkseg></trk></gpx>').encode()
def tcx(pts,t0):
    s='<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>'+t0.isoformat()+'Z</Id><Lap><Track>'
    for i,(a,b) in enumerate(pts): s+=f'<Trackpoint><Time>{(t0+dt.timedelta(seconds=10*i)).isoformat()}Z</Time><Position><LatitudeDegrees>{a}</LatitudeDegrees><LongitudeDegrees>{b}</LongitudeDegrees></Position><DistanceMeters>{i*20}</DistanceMeters></Trackpoint>'
    return (s+'</Track></Lap></Activity></Activities></TrainingCenterDatabase>').encode()
def fit(pts,t0):
    ts0=int(t0.replace(tzinfo=dt.timezone.utc).timestamp())-FE
    d=bytes([0x40,0,0])+struct.pack('<HB',20,4)+bytes([253,4,0x86,0,4,0x85,1,4,0x85,5,4,0x86])
    for i,(a,b) in enumerate(pts):
        d+=bytes([0])+struct.pack('<IiiI',ts0+10*i,int(a/180*2**31),int(b/180*2**31),i*2000)
    d+=bytes([0x41,0,0])+struct.pack('<HB',18,4)+bytes([2,4,0x86,5,1,0,7,4,0x86,9,4,0x86])
    d+=bytes([1])+struct.pack('<IBII',ts0,1,len(pts)*10000,len(pts)*2000)
    h=struct.pack('<BBHI4sH',14,0x20,2100,len(d),b'.FIT',0)
    return h+d+b'\0\0'
rows=['Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Relative Effort,Commute,Activity Private Note,Activity Gear,Filename,Athlete Weight,Bike Weight,Elapsed Time,Moving Time,Distance,Max Speed,Average Speed,Elevation Gain']
z=zipfile.ZipFile('tools/export_test.zip','w',zipfile.ZIP_DEFLATED)
i=0
for m in range(1,13):
  for k in range(3):
    i+=1; t0=dt.datetime(2026,m,1+k*8,0,30); pts=route(13.73+0.001*k,100.53,r=0.008+0.004*k,sq=0.4+0.2*k)
    kind=i%3; fn=['activities/%d.gpx.gz','activities/%d.tcx.gz','activities/%d.fit.gz'][kind]%i
    data=[gpx(pts,t0,'running'),tcx(pts,t0),fit(pts,t0)][kind]
    z.writestr(fn,gzip.compress(data))
    date=t0.strftime('%b %-d, %Y, %-I:%M:%S %p')
    rows.append(f'{i},"{date}","{({10:"Garmin Run Asia Series 10K",30:"Amazing Thailand Marathon Bangkok 2026"}).get(i,"Morning Run, nice")}",Run,,2000,"5.10",,,false,,,{fn},,,2000,1800,5100.5,3,2.8,42')
# a ride and a treadmill
z.writestr('activities/999.gpx.gz',gzip.compress(gpx(route(13.8,100.5),dt.datetime(2026,5,5),'cycling')))
rows.append('999,"May 5, 2026, 1:00:00 AM",Ride,Ride,,3600,"30.0",,,false,,,activities/999.gpx.gz,,,3600,3500,30000,9,8.5,120')
rows.append('1000,"Jun 9, 2026, 1:00:00 PM",Treadmill,Run,,1800,"6.0",,,false,,,,,,1800,1800,6000,3,3.3,')
rows.append('1001,"Jun 9, 2025, 1:00:00 PM",Old,Run,,1800,"6.0",,,false,,,,,,1800,1800,6000,3,3.3,')
z.writestr('activities.csv','\n'.join(rows)); z.writestr('media/big.jpg',b'x'*1000); z.close()
