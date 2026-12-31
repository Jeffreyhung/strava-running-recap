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

# ---- Apple Health export (tools/health_test.zip) ----
# Expected by tools/test.mjs: 8 running workouts are kept (7 in 2026, 1 in 2025), 5 of them with a route.
def agpx(pts,t0):
    s='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Apple Health Export"><metadata><time>2026-12-31T00:00:00Z</time></metadata><trk><name>Route</name><trkseg>'
    for i,(a,b) in enumerate(pts): s+=f'<trkpt lon="{b:.6f}" lat="{a:.6f}"><ele>{5+i%7}</ele><time>{(t0+dt.timedelta(seconds=10*i)).isoformat()}Z</time><extensions><speed>3</speed></extensions></trkpt>'
    return (s+'</trkseg></trk></gpx>').encode()
AD=lambda t:t.strftime('%Y-%m-%d %H:%M:%S +0000')
def workout(t0,mins,dist,unit='mi',typ='Running',src='Test’s Apple Watch',route=None,up='2750 cm',gap=0,old=False,extra=''):
    t1=t0+dt.timedelta(minutes=mins+gap)
    dev='&lt;&lt;HKDevice: 0x1&gt;, name:Apple Watch, manufacturer:Apple Inc.&gt;'
    head=f' <Workout workoutActivityType="HKWorkoutActivityType{typ}" duration="{mins}" durationUnit="min" '
    if old: head+=f'totalDistance="{dist}" totalDistanceUnit="{unit}" '
    head+=f'sourceName="{src}" device="{dev}" creationDate="{AD(t1)}" startDate="{AD(t0)}" endDate="{AD(t1)}"'
    if old and not route: return head+'/>\n'
    s=head+'>\n  <MetadataEntry key="HKIndoorWorkout" value="0"/>\n'
    if up: s+=f'  <MetadataEntry key="HKElevationAscended" value="{up}"/>\n'
    s+=f'  <WorkoutEvent type="HKWorkoutEventTypeSegment" date="{AD(t0)}" duration="5" durationUnit="min"/>\n'
    s+=f'  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="{AD(t0)}" endDate="{AD(t1)}" sum="300" unit="Cal"/>\n'
    if not old: s+=f'  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="{AD(t0)}" endDate="{AD(t1)}" sum="{dist}" unit="{unit}"/>\n'
    if route: s+=f'  <WorkoutRoute sourceName="{src}" startDate="{AD(t0)}" endDate="{AD(t1)}">\n   <FileReference path="/workout-routes/{route}"/>\n  </WorkoutRoute>\n'
    return s+extra+' </Workout>\n'
hz=zipfile.ZipFile('tools/health_test.zip','w',zipfile.ZIP_DEFLATED)
R='apple_health_export/'
x='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>\n<!ELEMENT Workout ((MetadataEntry|WorkoutEvent|WorkoutRoute|WorkoutStatistics)*)>\n<!ATTLIST Workout\n  workoutActivityType CDATA #REQUIRED\n>\n]>\n<HealthData locale="en_US">\n <ExportDate value="2026-12-31 00:00:00 +0000"/>\n'
# enough heart-rate records that the workouts sit several megabytes in and straddle stream chunks
rec=lambda i:f' <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Test’s Apple Watch" unit="count/min" startDate="2026-01-01 00:{i%60:02d}:00 +0000" endDate="2026-01-01 00:{i%60:02d}:05 +0000" value="{60+i%90}"/>\n'
x+=''.join(rec(i) for i in range(20000))
def add(name,t0,k=0):
    hz.writestr(R+'workout-routes/'+name,agpx(route(37.77+0.001*k,-122.42,r=0.006+0.002*k,sq=0.4+0.1*k),t0))
T=lambda mo,d,h=20:dt.datetime(2026,mo,d,h,0)   # 20:00 UTC = midday in Los Angeles, where tools/test.mjs sets its clock
ws=[]
add('route_2026-01-10_1.00pm.gpx',T(1,10),0); ws.append(workout(T(1,10),30,3.1,route='route_2026-01-10_1.00pm.gpx'))
add('route_2026-02-10_1.00pm.gpx',T(2,10),1); ws.append(workout(T(2,10),60,10,unit='km',route='route_2026-02-10_1.00pm.gpx',up='120 m'))
# the same run written a second time by another app, without a route: dropped as an overlap
ws.append(workout(T(2,10)+dt.timedelta(seconds=20),59,6.2,src='Strava',up=None))
# a pause: 45 min moving, 50 min elapsed
add('route_2026-03-10_1.00pm.gpx',T(3,10),2); ws.append(workout(T(3,10),45,5,route='route_2026-03-10_1.00pm.gpx',gap=5))
# indoor run, no route
ws.append(workout(T(4,10),20,2,up=None))
# old export format: distance on the Workout element, self-closing
ws.append(workout(T(5,10),25,4,unit='km',old=True))
# a walk and a hike with routes: not runs, their route files must not be read as runs
add('route_2026-06-01_1.00pm.gpx',T(6,1),3); ws.append(workout(T(6,1),40,2,typ='Walking',route='route_2026-06-01_1.00pm.gpx'))
add('route_2026-06-02_1.00pm.gpx',T(6,2),4); ws.append(workout(T(6,2),90,5,typ='Hiking',route='route_2026-06-02_1.00pm.gpx'))
# units and values a hostile or broken file could carry
add('route_2026-07-10_1.00pm.gpx',T(7,10),5); ws.append(workout(T(7,10),30,3,unit='constructor',route='route_2026-07-10_1.00pm.gpx',up='9 __proto__',extra='  <MetadataEntry key="HKExternalUUID" value="&lt;img src=x onerror=alert(1)&gt;"/>\n'))
# a run whose route file is missing from the archive: still counted, no tile
ws.append(workout(T(8,10),30,3,route='route_2026-08-10_1.00pm.gpx'))
# last year
add('route_2025-12-10_1.00pm.gpx',dt.datetime(2025,12,10,20),6); ws.append(workout(dt.datetime(2025,12,10,20),30,3,route='route_2025-12-10_1.00pm.gpx'))
x+=''.join(ws)+rec(1)*2000
# a workout that never closes: everything after it is lost, nothing before it
x+=' <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="10" startDate="2026-09-10 20:00:00 +0000" endDate="2026-09-10 20:10:00 +0000">\n'+rec(2)*50+'</HealthData>\n'
hz.writestr(R+'export.xml',x)
# files the reader must leave alone
hz.writestr(R+'export_cda.xml','<?xml version="1.0"?><HealthData>'+workout(T(10,10),30,3)+'</HealthData>')
hz.writestr(R+'clinical-records/Observation-1.json','{"private":true}')
hz.writestr(R+'electrocardiograms/ecg_2026-01-01.csv','Name,Test\n')
hz.close()
