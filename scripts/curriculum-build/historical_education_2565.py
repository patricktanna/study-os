"""The complete older Education tables, kept separate from the 2567 revision.

Returns independent full definitions and source-backed missing course metadata.
The numbered requirement sections and explicit PR text govern the degree; plans
are read column by column and never turned into invented prerequisites.
"""
import copy, re
from pathlib import Path
import fitz

SPECS = {
    'early-childhood': (140,11,37,39,'CEC3001',42,21),
    'art': (149,12,40,41,'CAE3241',51,21),
    'thai': (143,13,42,44,'CTH3114',42,21),
    'general-science': (149,14,45,47,'CSC3901',50,22),
    'measurement': (140,15,50,52,'MER4908',42,21),
    'lifelong': (140,20,69,71,'EDL3117',42,21),
    'special': (140,21,72,74,'EDS3314',42,21),
}
PROF = 'EDU1401 EDU1202 EDU2103 EDU2604 EDU2505 EDU2606 EDU3607 EDU3308 EDU4309'.split()

def build(base, db, archive, source, science_overrides):
    rows = {code:dict(code=code,name_th=th,name_en=en,credits=cr) for code,th,en,cr in db.execute('SELECT code,name_th,name_en,credits FROM courses')}
    missing = {}
    # These four rows are printed completely in the2565 Education guide PDF51.
    definitions = [
        ('EDU4501','การปฏิบัติการสอนในสถานศึกษา 1','Teaching Practicum 1',6),
        ('EDU4502','สัมมนาการปฏิบัติการสอนในสถานศึกษา','Teaching Practicum Seminar',1),
        ('EDU4503','การปฏิบัติการสอนในสถานศึกษา 2','Teaching Practicum 2',6),
        ('MER4908','การสอนวิชาเอกการวัดผล การประเมินผล และการวิจัยทางการศึกษา','Teaching in Measurement, Evaluation and Research in Education Major',4),
    ]
    for code,th,en,cr in definitions:
        if code not in rows: missing[code]={'code':code,'name_th':th,'name_en':en,'credits':cr,'source':source('education',2565,[51])}; rows[code]=missing[code]
    pdfs={2565:fitz.open(archive/'center-2565-5.pdf'),2566:fitz.open(archive/'center-2566-3.pdf')}
    pages={year:[p.get_text(sort=True) for p in doc] for year,doc in pdfs.items()}
    pua={0xf700:'ฐ',0xf701:'ิ',0xf702:'ี',0xf703:'ึ',0xf704:'ื',0xf705:'่',0xf706:'้',0xf707:'๊',0xf708:'๋',0xf709:'์',0xf70a:'่',0xf70b:'้',0xf70c:'๊',0xf70d:'๋',0xf70e:'์',0xf70f:'ญ',0xf710:'ั',0xf711:'ํ',0xf712:'็',0xf713:'่',0xf714:'้',0xf715:'๊',0xf716:'๋',0xf717:'์',0xf718:'ุ',0xf719:'ู',0xf71a:'ฺ'}
    def ensure_course(code,year):
        if code in rows:return
        for y in [year,2566]:
            for index,page in enumerate(pages[y][29:],30):
                match=re.search(r'(?m)^\s*[.*]*\s*'+code+r'\b',page)
                if not match:continue
                tail=page[match.end():];nextcode=re.search(r'(?m)^\s*[.*]*\s*[A-Z]{3}\d{4}\b',tail)
                tail=tail[:nextcode.start()] if nextcode else tail
                credit=re.search(r'\s+([1-6])\s*(?:\n|$)',tail)
                if not credit:continue
                description=re.sub(r'\s+',' ',tail[:credit.start()]).strip()
                name=re.match(r'([^A-Za-z]+)([A-Za-z].*)',description)
                if not name:continue
                th=''.join(pua.get(ord(c),c) for c in name[1].strip()).replace('ํา','ำ')
                row={'code':code,'name_th':th,'name_en':name[2].strip(),'credits':int(credit[1]),'source':source('education',y,[index]),'catalogueOnly':True}
                missing[code]=row;rows[code]=row;return
        raise AssertionError(('Missing complete official course row',code,year))
    def text(year,start,end):return '\n'.join(pages[year][start-1:end])
    def codes(s):return list(dict.fromkeys(re.findall(r'(?m)^\s*[.*]*\s*([A-Z]{3}\d{4})\b',s)))
    def marked(s,start,end=None):
        ms=list(re.finditer(start,s));assert ms,start
        s=s[ms[-1].end():]
        if end:s=s[:re.search(end,s).start()]
        return s
    def req(id,th,en,category,cs,year,pp,credit=None,kind='required',**kw):
        if isinstance(cs,str):cs=cs.split()
        for code in cs:ensure_course(code,year)
        n=sum(rows[c]['credits'] for c in cs)
        if kind=='required':assert credit is None or n==credit,(id,n,credit,cs)
        return {'id':id,'name_th':th,'name_en':en,'category':category,'kind':kind,'credits':n if credit is None else credit,'codes':cs,'source':source('education',year,pp),**kw}
    def ge(year,pp,thai=False,single_science=False):
        r=[req('legacy-ge-fixed','วิชาศึกษาทั่วไปบังคับ','Compulsory general education','GE',
              'PSY1001 RAM1000 LIS1001 PHI1003 THA1001 ENG1001 ENG1002'+(' THA1002' if thai else ''),year,pp)]
        for id,th,en,cs,cr in [('society','กฎหมายหรือการเมือง','Law or politics','LAW1104 POL1101',3),
                             ('arts','ศิลปะหรือดนตรี','Art or music','ART1003 MSA1003',2),
                             ('health','สุขภาพหรือกีฬา','Health or sport','HED1101 GAS1001',2),
                             ('science','วิทยาศาสตร์และเทคโนโลยี','Science and technology','SCI1002' if single_science else 'CTL1001 SCI1002',3)]:
            r.append(req('legacy-ge-'+id,th,en,'GE',cs,year,pp,cr,kind='required' if ' ' not in cs else 'pool',**({} if ' ' not in cs else {'minCourses':1,'maxCourses':1})))
        return r
    def free(year,pp):return {'id':'free','name_th':'วิชาเลือกเสรี','name_en':'Free electives','category':'FREE','kind':'pool','credits':6,'filter':{'campus':'central'},'source':source('education',year,pp)}
    def expression(cs):
        rs=[{'course':c} for c in cs.split()];return rs[0] if len(rs)==1 else {'all':rs}
    def rule(code,year,pp,pr=None,cr=None):
        r={'code':code,'source':source('education',year,pp)}
        if pr:r['prerequisite']=pr if isinstance(pr,dict) else expression(pr)
        if cr:r['corequisite']=expression(cr)
        return r
    def plan(year,page,required):
        p=pdfs[year][page-1];out=[];y=1;s='1'
        for rectangle in [fitz.Rect(35,35,297,750),fitz.Rect(297,35,565,750)]:
            for line in p.get_text(clip=rectangle,sort=True).splitlines():
                match=re.search(r'(First|Second|Third|Fourth|Freshman|Sophomore|Junior|Senior)\s+Year',line)
                if match:y={'First':1,'Freshman':1,'Second':2,'Sophomore':2,'Third':3,'Junior':3,'Fourth':4,'Senior':4}[match[1]]
                match=re.search(r'(First|Second|Summer)\s+Semester',line)
                if match:s={'First':'1','Second':'2','Summer':'S'}[match[1]]
                for c in re.findall(r'\b[A-Z]{3}\d{4}\b',line):
                    if c in required and not any(x['code']==c for x in out):out.append({'year':y,'semester':s,'code':c,'credits':rows[c]['credits']})
        absent=required-{x['code'] for x in out}
        assert not absent,('missing official plan rows',year,page,absent)
        return out
    result={};proof=[]
    for key,(total,planpage,a,b,teaching,majorcredits,electivecredits) in SPECS.items():
        for year in ([2565] if key=='measurement' else [2565,2566]):
            pid='central-education-'+key
            body=text(year,a,b)
            if key=='early-childhood':body=body[body.index('สาขาวิชาการศึกษาปฐมวัย'):]
            main=codes(marked(body,r'2\.2\.1\s*วิชาเอกบังคับ',r'2\.2\.2'))
            elective_text=marked(body,r'2\.2\.2\s*วิชาเอกเลือก',r'3\.\s*หมวดวิชาเลือกเสรี')
            elective=codes(elective_text)
            placement='EDU4501 EDU4502 EDU4503' if key=='measurement' else 'EDU4411 EDU4412 EDU4413' if key in ['lifelong','special'] else 'EDU4001 EDU4002 EDU4003'
            rs=ge(year,[a,a+1],key=='thai',key in ['lifelong','special'])
            rs += [req('professional','วิชาชีพครู (หลักสูตร2562)','Teaching profession (2562 curriculum)','PROFESSIONAL',PROF+[teaching]+placement.split(),year,[a,a+1],41),
                   req('major-required','วิชาเอกบังคับ','Compulsory major courses','MAJOR_REQ',main,year,list(range(a,b+1)),majorcredits)]
            if key=='general-science':
                groups=[('chemistry','เคมี','Chemistry',3,'CMS2201 CMS2303 CMS2401 CMS3103 CSC3216'),
                        ('biology','ชีววิทยา','Biology',3,'BOT2101 BOT3501 BIO2201 MIC3201 ZOO3201 ZOO3401 ZOO3402 ZOO3802'),
                        ('physics','ฟิสิกส์','Physics',3,'PHY2301 PHY2306 PHY3406 PHY3501 CSC3233'),
                        ('general','วิทยาศาสตร์ทั่วไป','General science',13,'CSC2101 CSC2103 CSC2602 CSC3203 CSC3214 CSC3254')]
                assert set(elective)=={c for *_,cs in groups for c in cs.split()},set(elective)
                rs += [req('major-elective-'+id,'วิชาเลือก'+th,en+' electives','MAJOR_ELEC',cs,year,[46,47],cr,kind='pool') for id,th,en,cr,cs in groups]
            elif key=='measurement':
                rs += [req('major-elective-foundation','วิชาเอกเลือกบังคับ','Compulsory foundation electives','MAJOR_ELEC','MER2003 MER3003',year,[51],6),
                       req('major-elective','วิชาเอกเลือกอื่น','Other major electives','MAJOR_ELEC',[c for c in elective if c not in ['MER2003','MER3003']],year,[51,52],15,kind='pool')]
            else:rs.append(req('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',elective,year,list(range(a,b+1)),electivecredits,kind='pool'))
            rs.append(free(year,[b]));assert sum(r['credits'] for r in rs)==total,(pid,total)
            # Measurement's printed plan uses unnamed elective slots for MER2003/3003;
            # their compulsory status comes from the requirement table, not a guessed term.
            required={c for r in rs if r['kind']=='required' and r['category']!='MAJOR_ELEC' for c in r.get('codes',[])}
            rules=[]
            if placement.startswith('EDU4001'):
                rules += [rule('EDU4001',year,[48],{'curriculumCompleteExcept':['EDU4001','EDU4002','EDU4003']}),
                          rule('EDU4002',year,[48],'EDU4001'),rule('EDU4003',year,[48],'EDU4001')]
            if key=='thai':rules.append(rule('CTH3114',year,[48],{'all':[expression('CTH2102 CTH3106 CTH3109'),{'earnedCredits':80}]}))
            if key=='general-science':
                prs={'BIO1106':'BIO1105','CMS1102':'CMS1101','CMS1107':'CMS1101','CMS1108':'CMS1102 CMS1107','MTH1102':'MTH1101','PHY1102':'PHY1101','PHY1103':'PHY1101','PHY1104':'PHY1102','ZOO2101':'BIO1106',
                     'CSC3902':'CSC3901 CSC2101 CSC2103','CSC3204':'CSC3203 CSC2101 CSC2103 EDU2604','CMS2201':'CMS1102','CMS2303':'CMS1102','CMS2401':'CMS1102 CMS1108 MTH2107','CMS3103':'CMS2402',
                     'BOT2101':'BIO1106','BIO2201':'BOT2101 ZOO2101','BOT3501':'BOT2101','BOT3804':'BOT2101','MIC3201':'MIC2101','ZOO3201':'BIO2201','ZOO3401':'ZOO2101','ZOO3402':'ZOO2101','ZOO3802':'BIO2201',
                     'CSC3233':'PHY1101','PHY2301':'PHY2401','PHY3406':'PHY1101','PHY3501':'PHY2201 PHY2401'}
                rules += [rule(c,year,[48],pr) for c,pr in prs.items()]
                rules += [rule('PHY1101',year,[48],cr='MTH1101'),rule('CSC3901',year,[48],{'all':[{'registeredCredits':{'credits':80}},{'course':'EDU2604'}]})]
            approval={'approval':{'id':'education-bed-admission','name_th':'ผ่านการทดสอบวัดแววความเป็นครูและการสัมภาษณ์ตามเกณฑ์รับเข้า ศษ.บ.','name_en':'B.Ed. teaching-aptitude assessment and admission interview completed'}}
            # School-admission restrictions apply to the legacy teaching degree too.
            major_codes={c for r in rs if r['category'] in ['PROFESSIONAL','MAJOR_REQ','MAJOR_ELEC'] for c in r.get('codes',[])}
            plain=copy.deepcopy(rules)
            for c in major_codes:
                r=next((r for r in rules if r['code']==c),None)
                if not r:r=rule(c,year,[2,3]);rules.append(r)
                r['prerequisite']={'all':[r['prerequisite'],approval]} if 'prerequisite' in r else copy.deepcopy(approval)
            v=copy.deepcopy(base[pid]);v.pop('cohortVariants',None)
            v.update(degree='B.Ed.',totalCredits=total,cohort={'entryFrom':year,'entryTo':year,'curriculumYear':2562,'note':'Verified full2562-revision degree requirements in this entry-year admission guide; no replacement with the2567 revision and no automatic old/new course equivalence.'},
                     sources=[source('education',year,[2,3,planpage,*range(a,b+1),48])],
                     tracks=[{'id':'standard','name_th':v['name_th'],'name_en':v['name_en'],'requirements':rs,'rules':rules,'plan':plan(year,planpage,required),
                              'notes':[{'th':'ใช้รายวิชาและหน่วยกิตตามหลักสูตรเดิมสำหรับปีที่เข้าศึกษา ไม่แทนรหัสเก่าด้วยรหัสใหม่โดยอัตโนมัติ','en':'Uses the original entry-year course codes and credits; older codes are not automatically replaced by newer courses.'}]}])
            # Clear the newer handbook rules for these actual legacy programme codes,
            # then install the explicit older PRs. Registrar-* restrictions remain active.
            overrides={r['code']:copy.deepcopy(r) for r in science_overrides(year)}
            for c in major_codes|{'ENG1001','ENG1002'}:overrides[c]={'code':c,'source':source('education',year,list(range(a,b+1)))}
            for r in plain:overrides[r['code']]=r
            v['globalRuleOverrides']=list(overrides.values())
            result.setdefault(pid,[]).append(v)
            proof.append({'programme':pid,'entryYear':year,'totalCredits':total,'pages':[2,3,planpage,*range(a,b+1),48],
                          'notes':'Complete older B.Ed. requirements imported. General education and professional groups differ from2567 revision; old codes and explicit prerequisites retained.'})
    # Home Economics2565 is the complete2561 revision, not the132-credit2566 revision.
    year=2565;pid='central-education-home';body=text(year,75,77)
    rs=[req('legacy-ge-fixed','วิชาศึกษาทั่วไปบังคับ','Compulsory general education','GE','PSY1001 RAM1000 LIS1001 HED1101 THA1001 THA1003 ENG1001 ENG1002 SCI1003 STA1003',year,[75]),
        req('legacy-ge-society','กฎหมาย การเมือง หรือสังคม','Law, politics or society','GE','LAW1104 POL1101 SOC1003',year,[75],3,kind='pool',minCourses=1,maxCourses=1),
        req('legacy-ge-arts','ศิลปะหรือดนตรี','Art or music','GE','ART1003 MSA1003',year,[75],2,kind='pool',minCourses=1,maxCourses=1),
        req('foundation','วิชาพื้นฐานทางคหกรรมศาสตร์','Home Economics foundation','CORE','ECO1003 HEC2010 HEC3005 HEC3012 HEC3013 HEC3014 HEC3015 HEC3016 HEC4006',year,[76],27),
        req('major-required','วิชาเอกบังคับ','Compulsory major courses','MAJOR_REQ','HEC2011 HEC2119 HEC2204 HEC2205 HEC2402 HEC2403 HEC3102 HEC3108 HEC3216 HEC3521 HEC4005',year,[76],33)]
    options=[]
    for id,th,en,cs in [
        ('food','อาหารและโภชนาการ','Food and nutrition','HEC2206 HEC3201 HEC3202 HEC3205 HEC3217 HEC3218 HEC3219 HEC3220 HEC4208 HEC4209 HEC4210 HEC4211 HEC4212 HEC4213 HEC4214'),
        ('textiles','สิ่งทอและเครื่องนุ่งห่ม','Textiles and clothing','HEC3406 HEC3417 HEC3418 HEC3419 HEC3420 HEC3421 HEC3422 HEC4401 HEC4403 HEC4405 HEC4409 HEC4410 HEC4411 HEC4412 HEC4413'),
        ('general','คหกรรมศาสตร์ทั่วไป','General Home Economics','HEC2504 HEC3109 HEC3217 HEC3218 HEC3220 HEC3420 HEC3422 HEC3518 HEC3519 HEC3520 HEC4104 HEC4106 HEC4107 HEC4211 HEC4401 HEC4410 HEC4513')]:
        options.append({'id':id,'name_th':th,'name_en':en,'requirements':[req('major-'+id,'วิชาเลือก'+th,en+' electives','MAJOR_ELEC',cs,year,[76,77],36,kind='pool')]})
    rs += [{'id':'major-elective','name_th':'เลือกกลุ่มวิชาเอกเลือก36หน่วยกิต','name_en':'Choose one36-credit elective field','kind':'select','category':'MAJOR_ELEC','credits':36,'options':options,'source':source('education',year,[76,77])},
           req('placement','ฝึกงานคหกรรมศาสตร์','Home Economics internship','MAJOR_REQ','HEC4002',year,[77],6),free(year,[77])]
    assert sum(r['credits'] for r in rs)==141
    required={c for r in rs if r['kind']=='required' for c in r.get('codes',[])}
    v=copy.deepcopy(base[pid]);v.pop('cohortVariants',None)
    v.update(totalCredits=141,cohort={'entryFrom':2565,'entryTo':2565,'curriculumYear':2561,'note':'Complete2561-revision Home Economics requirements verified in the2565 admission handbook.'},
             sources=[source('education',year,[22,75,76,77])],tracks=[{'id':'standard','name_th':v['name_th'],'name_en':v['name_en'],'requirements':rs,'rules':[],'plan':plan(year,22,required)}],
             globalRuleOverrides=[*science_overrides(year),{'code':'ENG1001','source':source('education',year,[75])},{'code':'ENG1002','source':source('education',year,[75])}])
    result.setdefault(pid,[]).append(v);proof.append({'programme':pid,'entryYear':2565,'totalCredits':141,'pages':[22,75,76,77],'notes':'Complete2561revision:GE33,foundation27,required33,oneelectivefield36,internship6,free6.'})
    return result,list(missing.values()),proof
