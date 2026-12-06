import test from 'node:test';
import type {AccountRole} from '../../shared/account';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pool} from '../adapters/db';
import {transaction} from '../composition';
import {handle} from '../composition';
import {hash,csrfFor} from '../adapters/security';
import {cleanup} from '../application/retention';
import {deliverDeletions} from '../composition';
import {runtime} from '../composition';
import {repositories} from '../adapters/repositories';
import {seedDemo,demoAccounts} from '../application/demo';
const database=process.env.DATABASE_URL;
const enabled=Boolean(database && new URL(database).pathname.endsWith('_test'));
if(process.env.CI) assert.ok(enabled,'CI requires DATABASE_URL with a database name ending in _test');
const mailDir=enabled?await mkdtemp(join(tmpdir(),'moit-test-mail-')):undefined;
process.env.AUTH_SECRET='integration-secret-longer-than-thirty-two-characters';
process.env.APP_ORIGIN='http://localhost:3000';
if(mailDir) process.env.TEST_MAIL_DIR=mailDir;
process.env.DELETION_DELIVERY_URL='http://127.0.0.1:1/deletions';
process.env.DELETION_DELIVERY_TOKEN='synthetic-test-token';
const school=randomUUID(),term=randomUUID(),place=randomUUID();
const users=Array.from({length:7},(_,i)=>({id:randomUUID(),raw:`test-session-${i}`,school_id:school}));
const today=new Date().toISOString().slice(0,10), weekday=new Date(`${today}T00:00:00Z`).getUTCDay()||7,slot=weekday*100+1,other=weekday*100+2;
async function request(path:string,method='GET',user=users[0],body?:unknown,headers:Record<string,string>={}) {
  const url=new URL(path,'http://localhost:3000/api/v1/');
  const r=await handle(new Request(url,{method,headers:{cookie:`moit_session=${user.raw}`,origin:process.env.APP_ORIGIN!, 'x-csrf-token':csrfFor(user.raw),...(body!==undefined?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}));
  return {status:r.status,body:method==='HEAD'||[204,304,405].includes(r.status)?null:r.headers.get('content-type')?.startsWith('text/csv')?await r.text():await r.json(),headers:r.headers};
}
async function create(user=users[0],capacity=3,topic='test') {
  const r=await request('meetings','POST',user,{termId:term,placeId:place,topic,type:'study',capacity,...(capacity===2?{twoPersonAcknowledged:true}:{})});assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data.id as string;
}
async function availability(user:typeof users[number],slots:number[]) {const r=await request(`me/availability/${term}`,'PUT',user,{slots});assert.equal(r.status,200,JSON.stringify(r.body));}
async function createHosted(staff:typeof users[number],meeting:{title:string;studentEmails:string[]}) {
  const project=await request('hosted-projects','POST',staff,{title:'Synthetic project',activityType:'mentoring'});
  const response=await request(`hosted-projects/${project.body.data.id}/meetings`,'POST',staff,{meetings:[meeting]});
  if(response.status===201) response.body.data=response.body.data.meetings[0];
  return response;
}
async function legacyHosted(staff:typeof users[number],meeting:{title:string;studentEmails:string[]}) {
  const id=randomUUID();
  await pool.query("INSERT INTO hosted_meetings(id,host_id,term_id,title,capacity,expires_at,require_activity,require_expenses) VALUES($1,$2,$3,$4,$5,now()+interval '90 days',true,true)",[id,staff.id,term,meeting.title,meeting.studentEmails.length]);
  await pool.query(`INSERT INTO hosted_members(meeting_id,user_id,member_no)
    SELECT $1,u.id,e.member_no FROM unnest($2::text[]) WITH ORDINALITY e(email,member_no) JOIN users u USING(email)`,[id,meeting.studentEmails]);
  return request(`hosted-meetings/${id}`,'GET',staff);
}
async function fixture() {
  await pool.query('TRUNCATE schools CASCADE');await pool.query('TRUNCATE auth_limits,deletion_outbox');
  await pool.query("INSERT INTO schools(id,name,timezone,departments,entry_years) VALUES($1,'Synthetic school','UTC',ARRAY['test'],ARRAY[2026])",[school]);
  await pool.query("INSERT INTO school_domains(domain,school_id) VALUES('school.example',$1)",[school]);
  await pool.query("INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES($1,$2,'Synthetic term',current_date-1,current_date+60)",[term,school]);
  await pool.query("INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'10:00','11:00'),($1,$3,'11:00','12:00')",[term,slot,other]);
  await pool.query("INSERT INTO places(id,school_id,name) VALUES($1,$2,'Synthetic public place')",[place,school]);
  await pool.query(`INSERT INTO app_settings(id,school_id,current_term_id,registration_open,service_ends_on,privacy_version,privacy_notice,launch_verified_at)
    VALUES(1,$1,$2,true,current_date+90,'test-v1',$3,now())`,[school,term,JSON.stringify(Object.fromEntries(['operatorContact','responsibleContact','processors','mailRoute','deletionInstructions','cookies','items','purposes','retention'].map(k=>[k,'synthetic only'])))]);
  for(const [i,u] of users.entries()) {
    await pool.query("INSERT INTO users(id,school_id,email,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'test-v1',now())",[u.id,school,`user${i}@school.example`]);
    await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[u.id,hash(u.raw)]);
    await pool.query('INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)',[u.id,term,[slot]]);
  }
}
test('실제 PostgreSQL REST 계약·동시성·삭제', {skip:!enabled}, async t=>{
  try {
    await fixture();
    await t.test('모임 ETag는 표현을 검증하고 서버 동작으로 참여와 일정 확정을 진행한다',async()=>{
      const id=await create(),path=`meetings/${id}`;
      const host=await request(path),visitor=await request(path,'GET',users[1]);
      const tag=host.headers.get('etag')!;
      assert.ok(tag);
      assert.notEqual(visitor.headers.get('etag'),tag);
      assert.equal(visitor.headers.get('meeting-version'),host.headers.get('meeting-version'));
      for(const method of ['GET','HEAD']) {
        const cached=await request(path,method,users[0],undefined,{'if-none-match':`"other", W/${tag}`});
        assert.equal(cached.status,304);
        assert.equal(cached.headers.get('etag'),tag);
        assert.equal(cached.body,null);
      }
      assert.equal((await request(path,'GET',users[1],undefined,{'if-none-match':tag})).status,200);
      assert.equal((await request(path,'GET',users[0],undefined,{'if-none-match':`invalid ${tag}`})).status,200);
      assert.equal((await request(path,'HEAD',users[0],undefined,{'if-match':`W/${tag}`,'if-none-match':tag})).status,412);
      assert.equal(visitor.body.actions.comments,undefined);
      const join=visitor.body.actions.join;
      assert.equal((await request(join.href,join.method,users[1])).status,200);
      const current=await request(path),confirm=current.body.actions.confirm;
      assert.equal((await request(confirm.href,confirm.method,users[0],{date:today,slot},{'if-match':`"stale", ${current.headers.get('meeting-version')!}`})).status,200);
      assert.ok((await request(path)).body.actions.cancelConfirmation);
      assert.equal((await request(path,'DELETE')).status,204);
    });
    await t.test('데모는 현재 기능의 예시를 채우고 재실행 시 수정 내용과 제출 자료를 보존한다',async()=>{
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('TRUNCATE schools CASCADE');
        const db=repositories(client,{...runtime,demoEnabled:true});
        await seedDemo(db);
        const counts=async()=> (await client.query(`SELECT
          (SELECT count(*)::integer FROM meetings) AS meetings,
          (SELECT count(*)::integer FROM comments) AS comments,
          (SELECT count(*)::integer FROM hosted_projects) AS projects,
          (SELECT count(*)::integer FROM hosted_meetings) AS hosted,
          (SELECT count(*)::integer FROM hosted_notices) AS notices,
          (SELECT count(*)::integer FROM activity_documents) AS documents`)).rows[0];
        const before=await counts();
        assert.deepEqual(before,{meetings:7,comments:6,projects:5,hosted:6,notices:11,documents:5});
        assert.equal((await client.query('SELECT count(*)::integer AS n FROM term_slots')).rows[0].n,70);
        assert.equal((await client.query("SELECT count(*)::integer AS n FROM meetings WHERE state='confirmed' AND confirmation_source='intersection'")).rows[0].n,1);
        assert.equal((await client.query("SELECT count(*)::integer AS n FROM meetings WHERE type='reflection'")).rows[0].n,1);
        const proposal=(await client.query(`SELECT m.state,p.status,count(a.user_id)::integer AS acceptances
          FROM meetings m JOIN proposals p ON p.meeting_id=m.id
          LEFT JOIN proposal_acceptances a ON a.proposal_id=p.id GROUP BY m.state,p.status`)).rows;
        assert.deepEqual(proposal,[{state:'proposing',status:'pending',acceptances:1}]);
        const documents=(await client.query('SELECT activity_submitted,expenses_submitted,expenses FROM activity_documents')).rows;
        assert.equal(documents.filter(d=>d.activity_submitted&&d.expenses_submitted).length,3);
        assert.equal(documents.filter(d=>d.expenses_submitted&&d.expenses.length===0).length,2);
        assert.equal(documents.filter(d=>d.activity_submitted&&!d.expenses_submitted).length,2);
        assert.equal(documents.flatMap(d=>d.expenses).reduce((sum,e)=>sum+e.amount,0),3000);
        const staff=(await db.auth.findUserByEmail([demoAccounts[0].email])).rows[0];
        const student=(await db.auth.findUserByEmail([demoAccounts[1].email])).rows[0];
        await client.query("UPDATE availability SET slots='{}' WHERE user_id=$1",[student.id]);
        await client.query("UPDATE comments SET body='실습 중 수정한 내용'");
        const {id:tipId}=(await client.query("UPDATE places SET name='TIP' WHERE name='기술혁신파크(TIP)' RETURNING id")).rows[0];
        await client.query("UPDATE term_slots SET starts_at='17:30',ends_at='18:20' WHERE slot_code=109");
        await client.query('DELETE FROM term_slots WHERE slot_code%100 IN (13,14)');
        await seedDemo(db);
        assert.deepEqual(await counts(),before);
        assert.deepEqual((await client.query("SELECT id,name FROM places WHERE id=$1",[tipId])).rows,[{id:tipId,name:'기술혁신파크(TIP)'}]);
        assert.deepEqual((await client.query('SELECT slot_code,starts_at,ends_at FROM term_slots WHERE slot_code IN (109,514) ORDER BY slot_code')).rows,[
          {slot_code:109,starts_at:'17:25:00',ends_at:'18:15:00'},
          {slot_code:514,starts_at:'21:40:00',ends_at:'22:30:00'},
        ]);
        assert.deepEqual((await client.query('SELECT slots FROM availability WHERE user_id=$1',[student.id])).rows[0].slots,[]);
        assert.ok((await client.query('SELECT body FROM comments')).rows.every(c=>c.body==='실습 중 수정한 내용'));
        assert.equal(staff.role,'institution');
        assert.equal(student.role,'student');
        await client.query("UPDATE terms SET starts_on=current_date-90,ends_on=current_date-31");
        await client.query("UPDATE app_settings SET service_ends_on=current_date-1");
        await seedDemo(db);
        assert.deepEqual(await counts(),before);
        const current=(await db.configuration.getSettings()).rows[0];
        assert.ok(current.ends_on>current.today&&current.service_ends_on>current.today);
      } finally {await client.query('ROLLBACK');client.release();}
    });
    await t.test('이전 회고 자료를 작성자·참여 번호·작성 시각과 함께 코멘트로 이전한다',async()=>{
      const id=await create();await request(`meetings/${id}/members/me`,'PUT',users[1]);
      const db=await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query(await readFile(new URL('../db/migrations/008_meeting_reflections.sql',import.meta.url),'utf8'));
        const value='가'.repeat(1000),createdAt='2026-10-01T01:02:03.000Z';
        for(const u of [users[0],users[1]]) await db.query(`INSERT INTO meeting_reflections(meeting_id,user_id,activity_date,activity_slot,done,learned,next_step,created_at)
          VALUES($1,$2,$3,$4,$5,'배움','다음',$6)`,[id,u.id,today,slot,value,createdAt]);
        await db.query(await readFile(new URL('../db/migrations/011_reflections_to_comments.sql',import.meta.url),'utf8'));
        const rows=(await db.query('SELECT * FROM comments WHERE meeting_id=$1',[id])).rows;
        assert.equal(rows.length,6);
        for(const [index,u] of [users[0],users[1]].entries()) {
          const own=rows.filter(r=>r.author_id===u.id);
          assert.deepEqual(own.map(r=>r.body).sort(),[value,'배움','다음'].sort());
          assert.ok(own.every(r=>r.author_member_no===index+1&&r.created_at.toISOString()===createdAt));
        }
        assert.equal((await db.query("SELECT to_regclass('meeting_reflections') AS relation")).rows[0].relation,null);
      } finally {await db.query('ROLLBACK');db.release();}
    });
    await t.test('모임별 시간 제거 마이그레이션은 학기 교집합을 재검증하고 전원 동의를 보존한다',async()=>{
      const db=await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query('CREATE TABLE meeting_overrides (meeting_id uuid,user_id uuid,slots smallint[])');
        const cases=[
          {state:'confirmed',source:'intersection',confirmedSlot:slot,expected:'confirmed'},
          {state:'confirmed',source:'intersection',confirmedSlot:other,expected:'undecided'},
          {state:'confirmed',source:'proposal',confirmedSlot:other,expected:'confirmed'},
          {state:'proposing',source:null,confirmedSlot:null,expected:'undecided'},
        ];
        const ids:string[]=[];
        for(const c of cases) {
          const id=randomUUID();ids.push(id);
          await db.query(`INSERT INTO meetings(id,host_id,term_id,topic,type,place_id,state,confirmation_source,confirmed_date,confirmed_slot,expires_at)
            VALUES($1,$2,$3,'Migration fixture','study',$4,$5,$6,$7,$8,now()+interval '5 days')`,[id,users[0].id,term,place,c.state,c.source,c.confirmedSlot?today:null,c.confirmedSlot]);
          for(const [i,user] of [users[0],users[1]].entries()) await db.query('INSERT INTO meeting_members(meeting_id,user_id,member_no) VALUES($1,$2,$3)',[id,user.id,i+1]);
          await db.query('INSERT INTO meeting_overrides VALUES($1,$2,$3)',[id,users[1].id,[other]]);
          if(c.state==='proposing')await db.query('INSERT INTO proposals(meeting_id,proposed_date,proposed_slot) VALUES($1,$2,$3)',[id,today,other]);
        }
        const before=(await db.query('SELECT id,expires_at FROM meetings WHERE id=ANY($1)',[ids])).rows;
        await db.query(await readFile(new URL('../db/migrations/010_remove_meeting_overrides.sql',import.meta.url),'utf8'));
        for(const [i,id] of ids.entries()) {
          const m=(await db.query('SELECT * FROM meetings WHERE id=$1',[id])).rows[0];
          assert.equal(m.state,cases[i].expected);assert.equal(Number(m.version),2);
          assert.equal(m.confirmed_slot,cases[i].expected==='confirmed'?cases[i].confirmedSlot:null);
          assert.equal(m.confirmation_source,cases[i].expected==='confirmed'?cases[i].source:null);
          assert.equal(m.expires_at.toISOString(),before.find(row=>row.id===id).expires_at.toISOString());
        }
        assert.equal((await db.query('SELECT status FROM proposals WHERE meeting_id=$1',[ids[3]])).rows[0].status,'cancelled');
        assert.equal((await db.query("SELECT to_regclass('meeting_overrides') AS relation")).rows[0].relation,null);
      } finally {await db.query('ROLLBACK');db.release();}
    });
    await t.test('학기 시간 조회·최초 저장·동일값 재저장은 등록 상태와 수정 시각을 보존',async()=>{
      const user=users[6],path=`me/availability/${term}`;
      await pool.query('DELETE FROM availability WHERE user_id=$1 AND term_id=$2',[user.id,term]);
      assert.deepEqual((await request(path,'GET',user)).body.data,{termId:term,registered:false,slots:[],updatedAt:null});
      const saved=await request(path,'PUT',user,{slots:[]});
      assert.equal(saved.status,200);
      assert.deepEqual(saved.body.data,{termId:term,registered:true,slots:[],updatedAt:saved.body.data.updatedAt});
      assert.ok(saved.body.data.updatedAt);
      assert.deepEqual((await request(path,'GET',user)).body.data,saved.body.data);
      assert.deepEqual((await request(path,'PUT',user,{slots:[]})).body.data,saved.body.data);
      const updated=await request(path,'PUT',user,{slots:[slot]});
      assert.equal(updated.status,200);
      assert.deepEqual(updated.body.data.slots,[slot]);
      assert.deepEqual((await request(path,'GET',user)).body.data,updated.body.data);
    });
    await t.test('계정 유형은 운영자 감사 후 지정·세션 폐기하고 담당자의 학생 API 접근을 차단',async()=>{
      const target=users[5];let auditOk=false;
      const events:Record<string,unknown>[]=[];
      const receiver=createServer((req,res)=>{
        let body='';req.on('data',chunk=>{body+=chunk;});req.on('end',()=>{
          events.push(JSON.parse(body));res.writeHead(auditOk?204:503);res.end();
        });
      });
      await new Promise<void>(resolve=>receiver.listen(0,'127.0.0.1',resolve));
      const address=receiver.address();assert.ok(address && typeof address!=='string');
      const env={...process.env,OPERATOR_ID:'synthetic-operator',AUDIT_DELIVERY_URL:`http://127.0.0.1:${address.port}`,AUDIT_DELIVERY_TOKEN:'synthetic-audit'};
      const run=(role:string)=>promisify(execFile)(process.execPath,['--conditions=react-server','--import','tsx','backend/scripts/account-role.ts',target.id,role,'synthetic role review'],{env});
      try {
        assert.equal((await request('me','PATCH',target,{role:'institution'})).status,400);
        await assert.rejects(run('institution'));
        assert.equal((await request('me','GET',target)).body.data.role,'student');
        auditOk=true;await run('institution');
        assert.equal((await request('me','GET',target)).status,401);
        await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[target.id,hash(target.raw)]);
        assert.equal((await request('me','GET',target)).body.data.role,'institution');
        for(const [path,method,body] of [['meetings','GET',undefined],['meetings','POST',{}],['me/availability','GET',undefined],['me','PATCH',{}],['reports','POST',{}],['me/blocks','GET',undefined]] as const) {
          assert.equal((await request(path,method,target,body)).status,403);
        }
        assert.equal(events.at(-1)?.action,'account.role.institution');
        assert.equal(JSON.stringify(events).includes('@school.example'),false);
        await run('student');
        assert.equal((await request('me','GET',target)).status,401);
        await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[target.id,hash(target.raw)]);
        assert.equal((await request('me','GET',target)).body.data.role,'student');
      } finally {await new Promise<void>(resolve=>receiver.close(()=>resolve()));}
    });
    await t.test('프로젝트별 일괄 생성·전체 롤백·담당자 격리·만료·탈퇴',async()=>{
      async function staffAccount() {
        const u={id:randomUUID(),raw:randomUUID(),school_id:school};
        await pool.query("INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",[u.id,school,`${u.id}@school.example`]);
        await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[u.id,hash(u.raw)]);return u;
      }
      const staff=await staffAccount(),otherStaff=await staffAccount();
      const meeting={title:'첫 모임',studentEmails:['user0@school.example','user1@school.example']};
      assert.equal((await request('hosted-projects','POST',users[0],{title:'프로젝트'})).status,403);
      assert.equal((await request('hosted-projects','GET',users[0])).status,403);
      assert.equal((await request('hosted-projects','POST',staff,{title:'프로젝트'},{'x-csrf-token':'bad'})).status,403);
      const created=await request('hosted-projects','POST',staff,{title:'프로젝트',activityType:'plogging'});assert.equal(created.status,201,JSON.stringify(created.body));
      const project=created.body.data,id=project.id,path=`hosted-projects/${id}/meetings`;
      assert.equal(created.headers.get('location'),`/api/v1/hosted-projects/${id}`);
      assert.deepEqual((await request(`hosted-projects/${id}`,'GET',staff)).body.data,{id,title:'프로젝트',activityType:'plogging'});
      assert.equal((await request(`hosted-projects/${id}`,'GET',users[0])).status,403);
      assert.equal((await request(`hosted-projects/${id}`,'GET',otherStaff)).status,404);
      assert.equal(project.meetingCount,0);assert.equal(project.activityType,'plogging');
      assert.deepEqual((await request('hosted-projects','GET',otherStaff)).body.data,[]);
      assert.equal((await request(path,'POST',otherStaff,{meetings:[meeting]})).status,404);
      assert.equal((await request(path,'POST',users[0],{meetings:[meeting]})).status,403);
      assert.equal((await request(path,'POST',staff,{meetings:[meeting]},{'x-csrf-token':'bad'})).status,403);
      for(const studentEmails of [['user0@school.example','missing@school.example'],['user0@school.example',`${staff.id}@school.example`]]) {
        const failed=await request(path,'POST',staff,{meetings:[meeting,{...meeting,studentEmails}]});
        assert.equal(failed.status,422);assert.equal(failed.body.error.row,2);
        assert.deepEqual(Object.keys(failed.body.error).sort(),['code','message','requestId','row']);
        assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE project_id=$1',[id])).rowCount,0);
      }
      const invalidBatch=await request(path,'POST',staff,{meetings:[meeting,{...meeting,studentEmails:['invalid']}]});
      assert.equal(invalidBatch.status,400);assert.equal(invalidBatch.body.error.row,2);
      const batch=await request(path,'POST',staff,{meetings:[meeting,{...meeting,title:'둘째 모임',studentEmails:['user3@school.example','user2@school.example']}]});
      assert.equal(batch.status,201,JSON.stringify(batch.body));assert.equal(batch.body.data.createdCount,2);
      const ids=batch.body.data.meetings.map((m:{id:string})=>m.id);
      assert.equal(batch.headers.get('location'),`/api/v1/hosted-meetings/${ids[0]}`);
      for(const id of ids) {
        assert.ok(batch.headers.get('link')?.includes(`</api/v1/hosted-meetings/${id}>; rel="item"`));
        assert.equal((await request(`hosted-meetings/${id}`,'GET',staff)).status,200);
      }
      assert.deepEqual(batch.body.data.meetings[1].members.map((m:{userId:string;memberNo:number})=>[m.userId,m.memberNo]),[[users[3].id,1],[users[2].id,2]]);
      assert.ok(batch.body.data.meetings.every((m:{projectId:string;projectTitle:string;date:null})=>m.projectId===id&&m.projectTitle==='프로젝트'&&m.date===null));
      const listed=await request(`hosted-meetings?projectId=${id}`,'GET',staff);
      assert.equal(listed.body.data.length,2);assert.equal((await request('hosted-projects','GET',staff)).body.data[0].meetingCount,2);
      assert.equal((await request(`hosted-meetings?projectId=${id}`,'GET',otherStaff)).status,404);
      assert.equal((await request(`hosted-meetings/${ids[1]}`,'GET',users[0])).status,404);
      const studentDetail=await request(`hosted-meetings/${ids[0]}`,'GET',users[0]);
      assert.equal(studentDetail.body.data.activityType,'plogging');
      assert.ok(listed.body.data.every((m:{activityType:string})=>m.activityType==='plogging'));
      assert.equal(studentDetail.body.data.projectTitle,'프로젝트');assert.equal(JSON.stringify(listed.body).includes('@school.example'),false);
      const rename={title:'수정한 프로젝트',previousTitle:'프로젝트'};
      for(const [user,status] of [[users[0],403],[otherStaff,404]] as const)assert.equal((await request(`hosted-projects/${id}`,'PATCH',user,rename)).status,status);
      assert.equal((await request(`hosted-projects/${id}`,'PATCH',staff,rename,{'x-csrf-token':'bad'})).status,403);
      assert.equal((await request(`hosted-projects/${id}`,'PATCH',staff,{...rename,title:' '})).status,400);
      assert.equal((await request(`hosted-projects/${id}`,'PATCH',staff,rename)).status,200);
      assert.equal((await request(`hosted-projects/${id}`,'PATCH',staff,rename)).status,412);
      assert.equal((await request(`hosted-meetings/${ids[0]}`,'GET',users[0])).body.data.projectTitle,rename.title);
      await pool.query("UPDATE hosted_projects SET expires_at=now()+interval '1 day' WHERE id=$1",[id]);
      const capped=await request(path,'POST',staff,{meetings:[meeting]});assert.equal(capped.status,201);
      const projectExpiry=(await pool.query('SELECT expires_at FROM hosted_projects WHERE id=$1',[id])).rows[0].expires_at.toISOString();
      const cappedMeeting=capped.body.data.meetings[0];assert.equal(cappedMeeting.expiresAt,projectExpiry);
      const scheduled=await request(`hosted-meetings/${cappedMeeting.id}/schedule`,'PUT',users[0],{date:today,slot,placeId:place},{'if-match':cappedMeeting.etag});
      assert.equal(scheduled.status,200);assert.equal(scheduled.body.data.expiresAt,projectExpiry);
      const second=await request('hosted-projects','POST',staff,{title:'다른 프로젝트'});
      const secondPath=`hosted-projects/${second.body.data.id}/meetings`;
      const full=await request(secondPath,'POST',staff,{meetings:Array(20).fill({...meeting,title:'한'.repeat(100)})});
      assert.equal(full.status,201);assert.equal(full.body.data.createdCount,20);
      const page=await request(`hosted-meetings?projectId=${id}&limit=1`,'GET',staff);assert.ok(page.body.nextCursor);
      assert.equal((await request(`hosted-meetings?projectId=${id}&limit=1&cursor=${encodeURIComponent(page.body.nextCursor)}`,'GET',staff)).body.data.length,1);
      assert.equal((await request(`hosted-meetings?projectId=${second.body.data.id}&cursor=${encodeURIComponent(page.body.nextCursor)}`,'GET',staff)).status,400);
      const projectsPage=await request('hosted-projects?limit=1','GET',staff);assert.ok(projectsPage.body.nextCursor);
      assert.equal((await request(`hosted-projects?limit=1&cursor=${encodeURIComponent(projectsPage.body.nextCursor)}`,'GET',staff)).body.data.length,1);
      await pool.query("UPDATE hosted_projects SET expires_at=now()-interval '1 second' WHERE id=$1",[id]);
      assert.equal((await request(path,'POST',staff,{meetings:[meeting]})).status,404);
      assert.equal((await request(`hosted-meetings/${ids[0]}`,'GET',users[0])).status,404);
      assert.equal((await request('hosted-meetings','GET',staff)).body.data.some((m:{projectId:string})=>m.projectId===id),false);
      assert.equal((await request('hosted-projects','GET',staff)).body.data.length,1);
      assert.equal((await request(`hosted-projects/${id}`,'GET',staff)).status,404);
      assert.equal((await request(`hosted-projects/${id}`,'PATCH',staff,{title:'만료 후 수정',previousTitle:rename.title})).status,404);
      await transaction(cleanup);
      assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE project_id=$1',[id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_projects WHERE id=$1',[id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[id])).rowCount,1);
      await request('me','DELETE',staff,undefined);
      assert.equal((await pool.query('SELECT 1 FROM hosted_projects WHERE host_id=$1',[staff.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE host_id=$1',[staff.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[second.body.data.id])).rowCount,1);
      await request('me','DELETE',otherStaff,undefined);
    });
    await t.test('프로젝트에서 공지를 묶어 작성·수정하고 모임 조회·충돌·제출 설정 순서를 보존한다',async()=>{
      const staff={id:randomUUID(),raw:randomUUID(),school_id:school};
      await pool.query("INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",[staff.id,school,`${staff.id}@school.example`]);
      await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[staff.id,hash(staff.raw)]);
      const project=(await request('hosted-projects','POST',staff,{title:'공지 프로젝트',activityType:'general'})).body.data;
      const otherProject=(await request('hosted-projects','POST',staff,{title:'다른 프로젝트',activityType:'general'})).body.data;
      const meetings=[{title:'첫 모임',studentEmails:['user0@school.example','user1@school.example']},{title:'둘째 모임',studentEmails:['user0@school.example','user1@school.example']}];
      const batch=await request(`hosted-projects/${project.id}/meetings`,'POST',staff,{meetings});assert.equal(batch.status,201);
      const ids=batch.body.data.meetings.map((m:{id:string})=>m.id);
      const path=`hosted-projects/${project.id}/notices`,otherPath=`hosted-projects/${otherProject.id}/notices`;
      const notice={title:'공통 공지',body:'공통 본문',documentRequirements:{activity:true,expenses:false}};
      assert.equal((await request(path,'POST',users[0],notice)).status,403);
      assert.equal((await request(otherPath,'POST',staff,notice)).status,409);
      assert.equal((await request(path,'POST',staff,notice,{'x-csrf-token':'bad'})).status,403);
      const published=await request(path,'POST',staff,notice);
      assert.equal(published.status,201);
      const list=await request(path,'GET',staff);assert.equal(list.status,200,JSON.stringify(list.body));assert.equal(list.body.data.length,1);
      const n=list.body.data[0];assert.equal(Object.keys(n.meetings).length,2);
      assert.equal(published.headers.get('location'),`/api/v1/${path}/${n.id}`);
      assert.equal((await request(published.headers.get('location')!,'GET',staff)).body.data.title,notice.title);
      assert.equal(n.etag,`"${n.id}-v${n.version}"`);
      assert.deepEqual(n.submissionSummary,{total:4,completed:0});
      assert.equal((await request(path,'POST',staff,{...notice,meetingIds:[ids[0]]})).status,400);
      const update={title:'수정 제목',body:'수정 본문',documentRequirements:notice.documentRequirements,version:n.version};
      assert.equal((await request(`${path}/${n.id}`,'PATCH',users[0],update)).status,403);
      assert.equal((await request(`${otherPath}/${n.id}`,'PATCH',staff,update)).status,404);
      assert.equal((await request(`${path}/${n.id}`,'PATCH',staff,update)).status,200);
      assert.equal((await request(`${path}/${n.id}`,'PATCH',staff,update)).status,412);
      for(const id of ids) {
        const rows=(await request(`hosted-meetings/${id}/notices`,'GET',users[0])).body.data;
        assert.equal(rows[0].title,'수정 제목');assert.equal(rows[0].body,'수정 본문');
      }
      const localPath=`hosted-meetings/${ids[0]}/notices`;
      assert.equal((await request(localPath,'POST',staff,{title:'모임 공지',body:'이 모임만'})).status,201);
      assert.equal((await request(localPath,'POST',users[0],{title:'학생 공지',body:'거부'})).status,403);
      assert.equal((await request(localPath,'POST',staff,{title:'변조',body:'거부',meetingIds:[ids[1]]})).status,400);
      assert.ok(!(await request(`hosted-meetings/${ids[1]}/notices`,'GET',staff)).body.data.some((n:{title:string})=>n.title==='모임 공지'));
      const localNotice=(await request(path,'GET',staff)).body.data.find((n:{title:string})=>n.title==='모임 공지');
      await request(`${path}/${localNotice.id}`,'DELETE',staff,undefined,{'if-match':localNotice.etag});
      const first=await request(`hosted-meetings/${ids[0]}`,'GET',users[0]);
      assert.equal((await request(`hosted-meetings/${ids[0]}/schedule`,'PUT',users[0],{date:today,slot,placeId:place},{'if-match':first.body.data.etag})).status,200);
      assert.equal((await request(`hosted-meetings/${ids[0]}/documents/me`,'PATCH',users[0],{content:'활동',outcome:'성과'})).status,200);
      assert.deepEqual((await request(path,'GET',staff)).body.data[0].submissionSummary,{total:4,completed:1});
      const newer={...notice,title:'나중 제출 설정',documentRequirements:{activity:false,expenses:true}};
      assert.equal((await request(path,'POST',staff,newer)).status,201);
      const next=(await request(path,'GET',staff)).body.data[0];assert.notEqual(next.id,n.id);
      assert.equal((await request(`${path}/${n.id}`,'PATCH',staff,{...update,version:2,documentRequirements:{activity:true,expenses:true}})).status,200);
      assert.deepEqual((await request(`hosted-meetings/${ids[0]}`,'GET',users[0])).body.data.documentRequirements,newer.documentRequirements);
      assert.equal((await request(`${path}/${next.id}`,'PATCH',staff,{...update,version:next.version,documentRequirements:null})).status,200);
      assert.deepEqual((await request(`hosted-meetings/${ids[0]}`,'GET',users[0])).body.data.documentRequirements,{activity:true,expenses:true});
      assert.equal((await request(`hosted-meetings/${ids[0]}/documents/${users[0].id}/activity.csv`,'GET',staff)).status,200);
      const page=await request(`${path}?limit=1`,'GET',staff);assert.ok(page.body.nextCursor);
      assert.equal((await request(`${path}?limit=1&cursor=${encodeURIComponent(page.body.nextCursor)}`,'GET',staff)).body.data.length,1);
      const removal={'if-match':`"${n.id}-v3"`};
      assert.equal((await request(`${path}/${n.id}`,'DELETE',users[0],undefined,removal)).status,403);
      assert.equal((await request(`${otherPath}/${n.id}`,'DELETE',staff,undefined,removal)).status,404);
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff,undefined,{...removal,'x-csrf-token':'bad'})).status,403);
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff)).status,428);
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff,undefined,{'if-match':'invalid'})).status,412);
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff,undefined,{'if-match':`"${n.id}-v2"`})).status,412);
      assert.equal((await request(path,'GET',staff)).body.data.length,2);
      // Deleting the latest settings restores the previous notice's requirements.
      assert.equal((await request(path,'POST',staff,newer)).status,201);
      const last=(await request(path,'GET',staff)).body.data[0];
      assert.equal((await request(`${path}/${last.id}`,'DELETE',staff,undefined,{'if-match':last.etag})).status,204);
      assert.deepEqual((await request(`hosted-meetings/${ids[0]}`,'GET',users[0])).body.data.documentRequirements,{activity:true,expenses:true});
      const deletedRows=(await pool.query('SELECT id FROM hosted_notices WHERE publication_id=$1',[n.id])).rows;
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff,undefined,removal)).status,204);
      assert.equal((await request(`${path}/${n.id}`,'DELETE',staff,undefined,removal)).status,404);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=ANY($1::uuid[])',[deletedRows.map(r=>r.id)])).rowCount,2);
      for(const id of ids) {
        assert.equal((await request(`hosted-meetings/${id}/notices`,'GET',users[0])).body.data.some((row:{id:string})=>deletedRows.some(n=>n.id===row.id)),false);
        assert.deepEqual((await request(`hosted-meetings/${id}`,'GET',users[0])).body.data.documentRequirements,{activity:false,expenses:false});
      }
      assert.equal((await request(`hosted-meetings/${ids[0]}/documents/${users[0].id}/activity.csv`,'GET',staff)).status,200);
      assert.equal((await request(path,'GET',users[0])).status,403);
      await pool.query("UPDATE hosted_projects SET expires_at=now()-interval '1 second' WHERE id=$1",[project.id]);
      assert.equal((await request(path,'GET',staff)).status,404);
      assert.equal((await request(`${path}/${n.id}`,'PATCH',staff,{...update,version:3})).status,404);
      await request('me','DELETE',staff,undefined);
    });
    await t.test('활동 템플릿 기본 공지와 선택적 제출 요구·서류별 완료·비활성 자료 보존',async()=>{
      const staff={id:randomUUID(),raw:randomUUID(),school_id:school};
      await pool.query("INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",[staff.id,school,`${staff.id}@school.example`]);
      await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[staff.id,hash(staff.raw)]);
      const values={title:'활동',studentEmails:['user0@school.example','user1@school.example']};
      for(const activityType of ['general','plogging','mentoring','learning']) {
        const project=await request('hosted-projects','POST',staff,{title:'템플릿 활동',activityType});
        const batch=await request(`hosted-projects/${project.body.data.id}/meetings`,'POST',staff,{meetings:[values]});
        assert.equal(batch.status,201,JSON.stringify(batch.body));
        const meeting=batch.body.data.meetings[0],id=meeting.id,path=`hosted-meetings/${id}`;
        const defaults={activity:activityType!=='general',expenses:['mentoring','learning'].includes(activityType)};
        assert.deepEqual(meeting.documentRequirements,defaults);
        const notices=(await request(`${path}/notices`,'GET',users[0])).body.data;
        assert.equal(notices.length,activityType==='general'?0:1);
        if(notices.length)assert.deepEqual(notices[0].documentRequirements,defaults);
        const scheduled=await request(`${path}/schedule`,'PUT',users[0],{date:today,slot,placeId:place},{'if-match':meeting.etag});
        assert.equal(scheduled.status,200);
        const report={content:'활동 내용',outcome:'활동 성과'};
        assert.equal((await request(`${path}/documents/me`,'PUT',users[0],report)).status,405);
        const first=await request(`${path}/documents/me`,'PATCH',users[0],report);
        assert.equal(first.status,activityType==='general'?409:200);
        const requirements={activity:false,expenses:true};
        const notice={meetingIds:[id],title:'사용 내역 제출',body:'지출이 없으면 빈 목록으로 제출하세요.',documentRequirements:requirements};
        assert.equal((await request('hosted-meetings/notices','POST',users[0],notice)).status,403);
        assert.equal((await request('hosted-meetings/notices','POST',staff,notice)).status,201);
        assert.deepEqual((await request(path,'GET',users[0])).body.data.documentRequirements,requirements);
        assert.equal((await request(`${path}/documents/me`,'PATCH',users[0],report,first.status===200?{'if-match':first.body.data.myDocuments.etag}:{})).status,409);
        const before=(await request('hosted-meetings','GET',staff)).body.data.find((m:{id:string})=>m.id===id);
        assert.equal(before.submittedCount,0);
        const second=await request(`${path}/documents/me`,'PATCH',users[0],{expenses:[]},first.status===200?{'if-match':first.body.data.myDocuments.etag}:{});
        assert.equal(second.status,200,JSON.stringify(second.body));
        assert.equal(second.body.data.myDocuments.activitySubmitted,activityType!=='general');
        assert.equal(second.body.data.myDocuments.expensesSubmitted,true);
        assert.equal(second.body.data.myDocuments.content,activityType==='general'?'':report.content);
        assert.equal((await request(`${path}/documents/${users[0].id}/activity.csv`,'GET',staff)).status,activityType==='general'?404:200);
        assert.equal((await request(`${path}/documents/${users[0].id}/expenses.csv`,'GET',users[1])).status,403);
        assert.equal((await request('hosted-meetings','GET',staff)).body.data.find((m:{id:string})=>m.id===id).submittedCount,1);
        assert.equal((await request('hosted-meetings/notices','POST',staff,{...notice,documentRequirements:{activity:false,expenses:false}})).status,201);
        assert.equal((await request(`${path}/documents/me`,'PATCH',users[0],{expenses:[]},{'if-match':second.body.data.myDocuments.etag})).status,409);
        assert.equal((await request(`${path}/documents/${users[0].id}/expenses.csv`,'GET',staff)).status,200);
        assert.equal((await request(path,'GET',users[0])).body.data.myDocuments.expensesSubmitted,true);
        assert.equal((await request(path,'GET',users[0])).body.data.canSubmit,false);
        assert.equal((await request('hosted-meetings','GET',staff)).body.data.find((m:{id:string})=>m.id===id).submittedCount,0);
        assert.equal((await request('hosted-meetings/notices','POST',staff,{meetingIds:[id],title:'일반 공지',body:'설정 유지'})).status,201);
        assert.deepEqual((await request(path,'GET',users[0])).body.data.documentRequirements,{activity:false,expenses:false});
      }
      assert.equal((await request('me','DELETE',staff,undefined)).status,204);
    });
    await t.test('대학 주관 모임: 학생 배정·일정 권한/경합·여러 모임 공지·서류·만료/탈퇴 삭제',async()=>{
      async function account(role:AccountRole) {
        const u={id:randomUUID(),raw:randomUUID(),school_id:school};
        await pool.query("INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,$4,'test-v1',now())",[u.id,school,`${u.id}@school.example`,role]);
        await pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",[u.id,hash(u.raw)]);return u;
      }
      const staff=await account('institution'),otherStaff=await account('institution'),student=await account('student');
      const values={title:'주관 모임',studentEmails:[`${student.id}@school.example`,'user1@school.example']};
      const schedule={date:today,slot,placeId:place};
      assert.equal((await request('hosted-meetings','POST',staff,values)).status,405);
      const created=await legacyHosted(staff,values);assert.equal(created.status,200,JSON.stringify(created.body));
      const id=created.body.data.id,p=`hosted-meetings/${id}`;
      assert.equal(created.body.data.memberCount,2);
      assert.deepEqual(created.body.data.members.map((m:{userId:string;memberNo:number})=>[m.userId,m.memberNo]),[[student.id,1],[users[1].id,2]]);
      assert.equal(created.body.data.canSchedule,false);
      assert.equal((await request(p,'GET',student)).body.data.canSchedule,true);
      assert.equal(created.body.data.date,null);
      assert.equal(created.body.data.canSubmit,false);
      assert.equal((await request(`${p}/documents/me`,'PATCH',student,{content:'내용',outcome:'성과',expenses:[]})).status,422);
      const summary={id,documentRequirements:{activity:true,expenses:true},title:values.title,date:null,slot:null,place:null,capacity:2,memberCount:2,isMember:false};
      assert.deepEqual((await request('hosted-meetings','GET',staff)).body.data,[{...summary,submittedCount:0}]);
      assert.deepEqual((await request('hosted-meetings','GET',student)).body.data,[{...summary,isMember:true}]);
      assert.equal((await request(p,'GET',otherStaff)).status,404);
      assert.deepEqual((await request('hosted-meetings','GET',otherStaff)).body.data,[]);
      assert.deepEqual((await request('hosted-meetings','GET',users[4])).body.data,[]);
      assert.equal((await request(p,'GET',users[4])).status,404);
      assert.equal((await request(`${p}/members/me`,'PUT',student)).status,405);
      assert.equal((await request(`${p}/schedule`,'PUT',staff,schedule,{'if-match':created.body.data.etag})).status,403);
      assert.equal((await request(`${p}/schedule`,'PUT',users[4],schedule,{'if-match':created.body.data.etag})).status,404);
      assert.equal((await request(`${p}/schedule`,'PUT',student,schedule)).status,428);
      const assigned=await request(p,'GET',student),manager=await request(p,'GET',staff);
      const action=assigned.body.actions.schedule;
      assert.equal(assigned.body.actions.close,undefined);
      assert.equal(manager.body.actions.schedule,undefined);
      assert.deepEqual(manager.body.actions.close,{href:`/api/v1/${p}`,method:'DELETE'});
      const race=await Promise.all([student,users[1]].map(u=>request(action.href,action.method,u,schedule,{'if-match':created.body.data.etag})));
      assert.deepEqual(race.map(r=>r.status).sort(),[200,412]);
      const scheduled=race.find(r=>r.status===200)!.body.data;
      assert.equal(scheduled.date,today);
      Object.assign(summary,{date:today,slot,place:'Synthetic public place'});
      const peer=users[1];
      const documents={content:'=SUM(1,2)\n활동 내용',outcome:'성과',expenses:[{date:today,description:'재료, 인쇄',amount:12000}]};
      assert.equal((await request(`${p}/documents/me`,'PATCH',users[4],documents)).status,404);
      assert.equal((await request(`${p}/documents/me`,'PATCH',staff,documents)).status,403);
      assert.equal((await request(`${p}/documents/me`,'PATCH',student,documents,{'x-csrf-token':'bad'})).status,403);
      const submitted=await request(`${p}/documents/me`,'PATCH',student,documents);assert.equal(submitted.status,200,JSON.stringify(submitted.body));
      const etag=submitted.body.data.myDocuments.etag;
      assert.equal((await request(`${p}/schedule`,'PUT',peer,schedule,{'if-match':scheduled.etag})).status,409);
      assert.equal((await request(p,'GET',peer)).body.data.myDocuments,null);
      assert.equal((await request(p,'GET',peer)).body.data.canSchedule,false);
      assert.equal((await request(p,'GET',peer)).body.data.members,undefined);
      assert.equal((await request(`${p}/documents/me`,'PATCH',student,documents)).status,428);
      const updated=await request(`${p}/documents/me`,'PATCH',student,{...documents,outcome:'수정 성과'},{'if-match':etag});assert.equal(updated.status,200);
      assert.equal((await request(`${p}/documents/me`,'PATCH',student,documents,{'if-match':etag})).status,412);
      const detail=await request(p,'GET',staff);assert.equal(detail.body.data.members.filter((m:{documents:unknown})=>m.documents).length,1);
      assert.equal(detail.body.data.members[0].documents.outcome,'수정 성과');
      assert.equal(JSON.stringify(detail.body).includes('@school.example'),false);
      assert.deepEqual((await request('hosted-meetings','GET',staff)).body.data,[{...summary,memberCount:2,submittedCount:1}]);
      assert.deepEqual((await request('hosted-meetings','GET',student)).body.data,[{...summary,memberCount:2,isMember:true}]);
      for(const kind of ['activity','expenses']) {
        const download=`${p}/documents/${student.id}/${kind}.csv`;
        const file=await request(download,'GET',staff);assert.equal(file.status,200);assert.match(file.headers.get('content-type')!,/text\/csv/);assert.equal(file.headers.get('cache-control'),'no-store');
        assert.match(file.headers.get('content-disposition')!,/attachment/);
        assert.equal((await request(download,'GET',student)).status,200);
        assert.equal((await request(download,'GET',peer)).status,403);
        assert.equal((await request(download,'GET',otherStaff)).status,404);
        assert.equal((await request(download,'GET',{...staff,raw:'no-session'})).status,401);
        assert.ok(file.body.includes(kind==='activity'?"'=SUM(1,2)":'12000'));
      }
      const oversized={...documents,expenses:Array.from({length:20},()=>({date:today,description:'한'.repeat(120),amount:1})),content:'한'.repeat(5000),outcome:'한'.repeat(2000)};
      assert.equal((await request(`${p}/documents/me`,'PATCH',student,oversized,{'if-match':updated.body.data.myDocuments.etag})).status,200);
      const future=new Date(`${today}T00:00:00Z`);future.setUTCDate(future.getUTCDate()+7);
      const futureDate=future.toISOString().slice(0,10);
      const futureMeeting=await createHosted(staff,values);assert.equal(futureMeeting.status,201);
      const futureId=futureMeeting.body.data.id,fp=`hosted-meetings/${futureId}`;
      assert.equal((await request(`${fp}/schedule`,'PUT',student,{...schedule,date:futureDate},{'if-match':futureMeeting.body.data.etag})).status,200);
      const notice={meetingIds:[id,futureId],title:'안내',body:'활동 보고서를 제출해주세요.'};
      assert.equal((await request('hosted-meetings/notices','POST',student,notice)).status,403);
      const otherMeeting=await createHosted(otherStaff,values);
      assert.equal((await request('hosted-meetings/notices','POST',staff,{...notice,meetingIds:[id,otherMeeting.body.data.id]})).status,404);
      assert.equal((await request(`${p}/notices`,'GET',student)).body.data.length,0);
      const published=await request('hosted-meetings/notices','POST',staff,notice);
      assert.equal(published.status,201);
      assert.equal(published.body.data.publishedCount,2);
      const primaryNotice=published.headers.get('location')!;
      assert.ok(primaryNotice.startsWith(`/api/v1/${p}/notices/`));
      assert.equal((await request(primaryNotice,'GET',student)).body.data.title,notice.title);
      assert.equal((await request(primaryNotice,'GET',otherStaff)).status,404);
      for(const target of [p,fp]) {
        const notices=await request(`${target}/notices`,'GET',student);
        assert.equal(notices.status,200);assert.equal(notices.body.data[0].body,notice.body);
        assert.equal((await request(`${target}/notices`,'GET',users[4])).status,404);
        assert.equal((await request(`${target}/notices`,'GET',otherStaff)).status,404);
      }
      assert.equal((await request('hosted-meetings/notices','POST',staff,{meetingIds:Array(100).fill(id),title:'안'.repeat(100),body:'한'.repeat(5000)})).status,201);
      await request('hosted-meetings/notices','POST',staff,{...notice,meetingIds:[id,id]});
      const noticesPage=await request(`${p}/notices?limit=1`,'GET',student);assert.ok(noticesPage.body.nextCursor);
      assert.equal((await request(`${p}/notices?limit=1&cursor=${encodeURIComponent(noticesPage.body.nextCursor)}`,'GET',student)).body.data.length,1);

      assert.equal((await request(`${fp}/documents/me`,'PATCH',student,documents)).status,422);
      assert.equal((await request(`${p}/documents/me`,'PATCH',peer,{...documents,expenses:[{date:futureDate,description:'미래',amount:1}]})).status,422);
      assert.equal((await request(`${p}/documents/me`,'PATCH',peer,{...documents,expenses:[]})).status,200);
      const page=await request('hosted-meetings?limit=1','GET',staff);assert.equal(page.body.data.length,1);assert.ok(page.body.nextCursor);
      assert.equal((await request(`hosted-meetings?limit=1&cursor=${encodeURIComponent(page.body.nextCursor)}`,'GET',staff)).body.data.length,1);
      const removable=await createHosted(staff,values);
      const removedId=removable.body.data.id,rp=`hosted-meetings/${removedId}`;
      await request(`${rp}/schedule`,'PUT',student,schedule,{'if-match':removable.body.data.etag});
      assert.equal((await request(`${rp}/documents/me`,'PATCH',student,documents)).status,200);
      await request('hosted-meetings/notices','POST',staff,{...notice,meetingIds:[removedId]});
      const projectRemoval=await createHosted(staff,values);
      const childId=projectRemoval.body.data.id;
      const projectId=(await pool.query('SELECT project_id FROM hosted_meetings WHERE id=$1',[childId])).rows[0].project_id;
      const projectPath=`hosted-projects/${projectId}`;
      await request(`hosted-meetings/${childId}/schedule`,'PUT',student,schedule,{'if-match':projectRemoval.body.data.etag});
      assert.equal((await request(`hosted-meetings/${childId}/documents/me`,'PATCH',student,documents)).status,200);
      for(const [actor,status] of [[student,403],[otherStaff,404]] as const) assert.equal((await request(projectPath,'DELETE',actor)).status,status);
      assert.equal((await request(projectPath,'DELETE',staff,undefined,{'x-csrf-token':'bad'})).status,403);
      assert.equal((await request(projectPath,'DELETE',staff)).status,204);
      for(const table of ['hosted_meetings','hosted_members','hosted_notices','activity_documents']) {
        assert.equal((await pool.query(`SELECT 1 FROM ${table} WHERE ${table==='hosted_meetings'?'id':'meeting_id'}=$1`,[childId])).rowCount,0);
      }
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[projectId])).rowCount,1);
      assert.equal((await request(projectPath,'GET',staff)).status,404);
      assert.equal((await request(projectPath,'DELETE',staff)).status,404);
      assert.equal((await request(rp,'DELETE',staff,{confirmDeletion:false})).status,400);
      assert.equal((await request(rp,'DELETE',student)).status,403);
      assert.equal((await request(rp,'DELETE',otherStaff)).status,404);
      assert.equal((await request(rp,'DELETE',staff,undefined,{'x-csrf-token':'bad'})).status,403);
      assert.equal((await request(rp,'GET',staff)).status,200);
      assert.equal((await request(rp,'DELETE',staff)).status,204);
      for(const table of ['hosted_meetings','hosted_members','hosted_notices','activity_documents']) {
        assert.equal((await pool.query(`SELECT 1 FROM ${table} WHERE ${table==='hosted_meetings'?'id':'meeting_id'}=$1`,[removedId])).rowCount,0);
      }
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[removedId])).rowCount,1);
      for(const actor of [staff,student]) {
        assert.equal((await request(rp,'GET',actor)).status,404);
        assert.equal((await request(`${rp}/documents/${student.id}/activity.csv`,'GET',actor)).status,404);
        assert.equal((await request('hosted-meetings','GET',actor)).body.data.some((m:{id:string})=>m.id===removedId),false);
      }
      assert.equal((await request(rp,'DELETE',staff)).status,404);
      const membership=(await pool.query('SELECT id FROM hosted_members WHERE meeting_id=$1 AND user_id=$2',[id,student.id])).rows[0].id;
      assert.equal((await request(`${p}/members/me`,'DELETE',student,undefined)).status,204);
      assert.equal((await pool.query('SELECT 1 FROM activity_documents WHERE meeting_id=$1 AND user_id=$2',[id,student.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[membership])).rowCount,1);
      assert.equal((await request(`${p}/notices`,'GET',student)).status,404);
      assert.equal((await request('me','DELETE',student,undefined)).status,204);
      assert.equal((await pool.query('SELECT 1 FROM activity_documents WHERE user_id=$1',[student.id])).rowCount,0);
      await pool.query("UPDATE hosted_meetings SET expires_at=now()-interval '1 second' WHERE id=$1",[id]);
      assert.equal((await request(p,'GET',staff)).status,404);
      assert.equal((await request(`${p}/documents/${peer.id}/expenses.csv`,'GET',staff)).status,404);
      assert.equal((await request(`${p}/notices`,'GET',staff)).status,404);
      assert.equal((await request('hosted-meetings/notices','POST',staff,{meetingIds:[futureId,id],title:'만료',body:'공지'})).status,404);
      await transaction(cleanup);
      assert.equal((await pool.query('SELECT 1 FROM hosted_notices WHERE meeting_id=$1',[id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM activity_documents WHERE meeting_id=$1',[id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[id])).rowCount,1);
      await request('me','DELETE',staff,undefined);
      assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE host_id=$1',[staff.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_members WHERE meeting_id=$1',[futureId])).rowCount,0);
      await request('me','DELETE',otherStaff,undefined);
    });
    await t.test('CSRF·미정의 필드·학교·프로필 공개 범위·고지·가입 차단',async()=>{
      assert.equal((await request('meetings','POST',users[0],{}, {'x-csrf-token':'wrong'})).status,403);
      assert.equal((await request('me','PATCH',users[0],{email:'fake'})).status,400);
      assert.equal((await request('me','PATCH',users[0],{displayName:'private name'})).status,400);
      const updated=await request('me','PATCH',users[0],{optionalProfileConsent:true,displayName:'private name',department:'test',entryYear:2026,interests:['SQL']});
      assert.equal(updated.status,200);
      assert.deepEqual(updated.body.data,(await request('me','GET',users[0])).body.data);
      const partial=await request('me','PATCH',users[0],{displayName:'renamed'});
      assert.deepEqual(partial.body.data,{...updated.body.data,displayName:'renamed'});
      const nullable=await request('me','PATCH',users[0],{department:null,entryYear:null,interests:null});
      assert.deepEqual(nullable.body.data,{...partial.body.data,department:null,entryYear:null,interests:[]});
      const cleared=await request('me','PATCH',users[0],{optionalProfileConsent:false});
      assert.deepEqual(cleared.body.data,(await request('me','GET',users[0])).body.data);
      assert.equal(cleared.body.data.optionalProfileConsent,false);
      assert.equal(cleared.body.data.displayName,null);
      assert.deepEqual(cleared.body.data.interests,[]);
      await request('me','PATCH',users[0],{optionalProfileConsent:true,displayName:'private name',department:'test',entryYear:2026,interests:['SQL']});
      const id=await create();const r=await request(`meetings/${id}`,'GET',users[1]);
      assert.equal(r.status,200);assert.equal(r.body.data.intersectionSlots,undefined);assert.equal(r.body.data.proposal,undefined);
      assert.deepEqual(Object.keys(r.body.data.members[0].profile).sort(),['department','entryYear','interests']);
      assert.equal(JSON.stringify(r.body).includes('private name'),false);assert.equal(JSON.stringify(r.body).includes('@school.example'),false);
      const alien=randomUUID();await pool.query("INSERT INTO schools(id,name,timezone) VALUES($1,'Other synthetic school','UTC')",[alien]);
      await pool.query('UPDATE users SET school_id=$2 WHERE id=$1',[users[6].id,alien]);
      assert.equal((await request(`meetings/${id}`,'GET',users[6])).status,404);
      await pool.query('UPDATE users SET school_id=$2 WHERE id=$1',[users[6].id,school]);
      await pool.query('UPDATE app_settings SET launch_verified_at=NULL');assert.equal((await request('auth/otp-challenges','POST',users[0],{email:'new@school.example'})).status,503);
      await pool.query('UPDATE app_settings SET launch_verified_at=now()');
    });
    await t.test('학기 시간 목록·본인/학교 격리·만료 제외·불러온 시간 저장',async()=>{
      const recent=randomUUID(),expired=randomUUID(),alien=randomUUID(),alienTerm=randomUUID();
      await pool.query("INSERT INTO schools(id,name,timezone) VALUES($1,'Other synthetic school','UTC')",[alien]);
      await pool.query(`INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES
        ($1,$4,'Recent synthetic term',current_date-60,current_date-1),
        ($2,$4,'Expired synthetic term',current_date-90,current_date-31),
        ($3,$5,'Other school term',current_date-60,current_date-1)`,[recent,expired,alienTerm,school,alien]);
      await pool.query("INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'10:00','11:00')",[recent,slot]);
      for(const id of [recent,expired,alienTerm]) await pool.query('INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)',[users[0].id,id,[slot]]);
      await pool.query('INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)',[users[1].id,recent,[]]);
      const sourceTerm=(await pool.query('SELECT starts_on,ends_on FROM terms WHERE id=$1',[recent])).rows[0];
      const response=await request('me/availability');
      assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
      assert.deepEqual(response.body.data.map((t:{termId:string})=>t.termId),[term,recent]);
      assert.deepEqual(response.body.data[1],{termId:recent,name:'Recent synthetic term',startsOn:sourceTerm.starts_on,endsOn:sourceTerm.ends_on,slots:[slot],termSlots:[{slot,startsAt:'10:00:00',endsAt:'11:00:00'}]});
      assert.deepEqual((await request('me/availability','GET',users[1])).body.data.find((t:{termId:string})=>t.termId===recent).slots,[]);
      assert.equal((await request('me/availability','GET',{...users[0],raw:'missing-session'})).status,401);
      assert.equal((await request(`me/availability?userId=${users[1].id}`)).status,400);
      await availability(users[0],response.body.data[1].slots);
      assert.deepEqual((await request(`me/availability/${recent}`)).body.data.slots,[slot]);
      assert.equal((await request(`me/availability/${expired}`)).status,404);
      await pool.query('DELETE FROM availability WHERE term_id=ANY($1::uuid[])',[[recent,expired,alienTerm]]);
      await pool.query('DELETE FROM term_slots WHERE term_id=$1',[recent]);
      await pool.query('DELETE FROM terms WHERE id=ANY($1::uuid[])',[[recent,expired,alienTerm]]);
      await pool.query('DELETE FROM schools WHERE id=$1',[alien]);
    });
    await t.test('학기 전환 후 모임 원래 교시·확정·보관 만료',async()=>{
      const id=await create(),nextTerm=randomUUID();
      const original=(await pool.query('SELECT starts_on,ends_on FROM terms WHERE id=$1',[term])).rows[0];
      await pool.query("INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES($1,$2,'Next synthetic term',current_date-1,current_date+60)",[nextTerm,school]);
      await pool.query("INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'13:00','14:00')",[nextTerm,other]);
      try {
        await request(`meetings/${id}/members/me`,'PUT',users[1]);
        await pool.query('UPDATE app_settings SET current_term_id=$1',[nextTerm]);
        assert.equal((await request('configuration')).body.data.term.id,nextTerm);
        let d=await request(`meetings/${id}`);
        assert.deepEqual(d.body.data.term,{id:term,startsOn:original.starts_on,endsOn:original.ends_on,slots:[
          {slot,startsAt:'10:00:00',endsAt:'11:00:00'},{slot:other,startsAt:'11:00:00',endsAt:'12:00:00'},
        ]});
        assert.equal((await request(`meetings/${id}`,'GET',users[2])).body.data.term,null);

        d=await request(`meetings/${id}`);
        assert.equal((await request(`meetings/${id}/confirmation`,'PUT',users[0],{date:today,slot},{'if-match':d.headers.get('meeting-version')!})).status,200);
        const mine=(await request('meetings')).body.data.find((m:{id:string})=>m.id===id);
        const outsider=(await request('meetings','GET',users[2])).body.data.find((m:{id:string})=>m.id===id);
        assert.equal(mine.isMember,true);assert.equal(outsider.isMember,false);
        await pool.query('UPDATE terms SET starts_on=current_date-90,ends_on=current_date-31 WHERE id=$1',[term]);
        assert.equal((await request(`meetings/${id}`)).body.data.term,null);
        assert.deepEqual((await request(`meetings/${id}`)).body.data.intersectionSlots,[]);
        assert.equal((await request(`meetings/${id}/availability/me`,'PUT',users[1],{slots:[slot]})).status,404);
      } finally {
        await pool.query('UPDATE terms SET starts_on=$2,ends_on=$3 WHERE id=$1',[term,original.starts_on,original.ends_on]);
        await pool.query('UPDATE app_settings SET current_term_id=$1',[term]);
        await pool.query('DELETE FROM term_slots WHERE term_id=$1',[nextTerm]);
        await pool.query('DELETE FROM terms WHERE id=$1',[nextTerm]);
      }
    });
    await t.test('마지막 자리 동시 참여·중복·차단 쌍 참여·단조 번호',async()=>{
      const id=await create(users[0],2);
      const attempts=await Promise.all([request(`meetings/${id}/members/me`,'PUT',users[1]),request(`meetings/${id}/members/me`,'PUT',users[2])]);
      assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);const winner=attempts[0].status===200?users[1]:users[2];
      assert.equal((await request(`meetings/${id}/members/me`,'PUT',winner)).status,200);
      assert.equal((await request(`meetings/${id}`)).body.data.memberCount,2);
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE',winner)).status,204);
      const again=await request(`meetings/${id}/members/me`,'PUT',winner);assert.equal(again.body.data.memberNo,3);
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE',users[0])).body.error.code,'HOST_CANNOT_LEAVE');
      const common=await create(users[3],4);await request(`meetings/${common}/members/me`,'PUT',users[1]);
      await request(`me/blocks/${users[1].id}`,'PUT',users[2]);assert.equal((await request(`meetings/${common}/members/me`,'PUT',users[2])).body.error.code,'MEMBERSHIP_CONFLICT');
      await request(`me/blocks/${users[1].id}`,'DELETE',users[2]);
    });
    await t.test('모임별 가능 시간 API 제거·확정 ETag·학기 변경·멱등 version',async()=>{
      const id=await create();await request(`meetings/${id}/members/me`,'PUT',users[1]);
      for(const method of ['GET','PUT','DELETE']) assert.equal((await request(`meetings/${id}/availability/me`,method,users[1],method==='PUT'?{slots:[]}:undefined)).status,404);
      let d=await request(`meetings/${id}`);
      assert.equal((await request(`meetings/${id}/confirmation`,'PUT',users[0],{date:today,slot})).status,428);
      assert.equal((await request(`meetings/${id}/confirmation`,'PUT',users[0],{date:today,slot},{'if-match':'"stale"'})).status,412);
      const confirmed=await request(`meetings/${id}/confirmation`,'PUT',users[0],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});assert.equal(confirmed.body.data.state,'confirmed');
      await availability(users[1],[]);d=await request(`meetings/${id}`);
      assert.equal(d.body.data.state,'undecided');assert.equal(d.body.data.confirmation,null);
      const version=d.body.data.version;
      await availability(users[1],[]);
      assert.equal((await request(`meetings/${id}`)).body.data.version,version);
      await availability(users[1],[slot]);
    });
    await t.test('교집합 없는 제안·명시 전원 수락·신규 참여 차단·취소된 제안',async()=>{
      await availability(users[2],[other]);const id=await create(users[3]);await request(`meetings/${id}/members/me`,'PUT',users[2]);
      let d=await request(`meetings/${id}`,'GET',users[3]);const p=await request(`meetings/${id}/proposals`,'POST',users[3],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});assert.equal(p.status,201);
      assert.equal((await request(p.headers.get('location')!,'GET',users[2])).body.data.id,p.body.data.id);
      assert.equal((await request(p.headers.get('location')!,'GET',users[4])).status,403);
      assert.equal((await request(`meetings/${id}/members/me`,'PUT',users[4])).body.error.code,'PROPOSAL_IN_PROGRESS');
      const pid=p.body.data.id;let accepted=await request(`meetings/${id}/proposals/${pid}/acceptances/me`,'PUT',users[3],undefined,{'if-match':p.headers.get('meeting-version')!});assert.equal(accepted.body.data.state,'proposing');
      accepted=await request(`meetings/${id}/proposals/${pid}/acceptances/me`,'PUT',users[2],undefined,{'if-match':accepted.headers.get('meeting-version')!});assert.equal(accepted.body.data.state,'confirmed');
      assert.deepEqual((await request(`me/availability/${term}`,'GET',users[2])).body.data.slots,[other]);
      await availability(users[2],[]);
      assert.deepEqual((await request(`me/availability/${term}`,'GET',users[2])).body.data.slots,[]);
      assert.equal((await request(`meetings/${id}`,'GET',users[3])).body.data.state,'confirmed');
      await request(`meetings/${id}/members/me`,'DELETE',users[2]);
      const cancel=await create(users[3]);await request(`meetings/${cancel}/members/me`,'PUT',users[2]);d=await request(`meetings/${cancel}`,'GET',users[3]);
      const pending=await request(`meetings/${cancel}/proposals`,'POST',users[3],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});
      await availability(users[2],[other]);d=await request(`meetings/${cancel}`,'GET',users[3]);assert.equal(d.body.data.state,'undecided');
      assert.equal((await request(`meetings/${cancel}/proposals/${pending.body.data.id}/acceptances/me`,'PUT',users[2],undefined,{'if-match':d.headers.get('meeting-version')!})).body.error.code,'PROPOSAL_STALE');
      const retry=await request(`meetings/${cancel}/proposals`,'POST',users[3],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});assert.equal(retry.status,201);
      await availability(users[2],[]);
      d=await request(`meetings/${cancel}`,'GET',users[3]);assert.equal(d.body.data.state,'undecided');
      assert.equal((await request(`meetings/${cancel}/proposals/${retry.body.data.id}/acceptances/me`,'PUT',users[2],undefined,{'if-match':d.headers.get('meeting-version')!})).body.error.code,'PROPOSAL_STALE');
      await availability(users[2],[slot]);
    });
    await t.test('참여자 거절·확정 취소는 기존 동의를 무효화하고 새 조율을 요구한다',async()=>{
      await availability(users[2],[other]);
      const id=await create(users[3]),base=`meetings/${id}`;
      await request(`${base}/members/me`,'PUT',users[2]);
      const latest=async()=>({'if-match':(await request(base,'GET',users[3])).headers.get('meeting-version')!});
      const propose=async()=>{
        const p=await request(`${base}/proposals`,'POST',users[3],{date:today,slot},await latest());
        assert.equal(p.status,201);return `${base}/proposals/${p.body.data.id}`;
      };
      const proposal=await propose();
      await request(`${proposal}/acceptances/me`,'PUT',users[2],undefined,await latest());
      const rejection=`${proposal}/rejections`,current=await latest();
      assert.equal((await request(rejection,'POST',users[4],undefined,current)).status,403);
      assert.equal((await request(rejection,'POST',users[3],undefined,current)).status,403);
      assert.equal((await request(rejection,'POST',users[2])).status,428);
      assert.equal((await request(rejection,'POST',users[2],undefined,{'if-match':'"stale"'})).status,412);
      assert.equal((await request(rejection,'POST',users[2],undefined,{'x-csrf-token':'bad',...current})).status,403);
      const rejected=await request(rejection,'POST',users[2],undefined,current);
      assert.equal(rejected.status,200);assert.equal(rejected.body.data.state,'undecided');assert.equal(rejected.body.data.proposal,null);
      assert.equal((await request(`${proposal}/acceptances/me`,'PUT',users[2],undefined,await latest())).body.error.code,'PROPOSAL_STALE');
      const next=await propose();
      assert.deepEqual((await request(base,'GET',users[3])).body.data.proposal.acceptedMemberNos,[]);
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[3],undefined,await latest())).body.error.code,'STATE_CONFLICT');
      for(const user of [users[3],users[2]])assert.equal((await request(`${next}/acceptances/me`,'PUT',user,undefined,await latest())).status,200);
      assert.equal((await request(base,'GET',users[3])).body.data.state,'confirmed');
      const confirmed=await latest();
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[2],undefined,confirmed)).status,403);
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[3])).status,428);
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[3],undefined,current)).status,412);
      const cancelled=await request(`${base}/confirmation`,'DELETE',users[3],undefined,confirmed);assert.equal(cancelled.status,204);
      let d=await request(base,'GET',users[3]);assert.equal(d.body.data.state,'undecided');assert.equal(d.body.data.confirmation,null);
      const unchanged=d.headers.get('meeting-version')!;
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[3],undefined,await latest())).headers.get('meeting-version'),unchanged);
      assert.equal((await request(`${next}/acceptances/me`,'PUT',users[2],undefined,await latest())).body.error.code,'PROPOSAL_STALE');
      const fresh=await propose();
      assert.deepEqual((await request(base,'GET',users[3])).body.data.proposal.acceptedMemberNos,[]);
      await request(`${fresh}/rejections`,'POST',users[2],undefined,await latest());
      await availability(users[2],[slot]);
      assert.equal((await request(`${base}/confirmation`,'PUT',users[3],{date:today,slot},await latest())).body.data.state,'confirmed');
      assert.equal((await request(`${base}/confirmation`,'DELETE',users[3],undefined,await latest())).status,204);
      d=await request(base,'GET',users[3]);assert.equal(d.body.data.state,'undecided');assert.equal(d.body.data.confirmation,null);
    });
    await t.test('개설자 제안 철회·개설자 위임·모임 닫기',async()=>{
      await availability(users[2],[other]);const id=await create(users[3]);await request(`meetings/${id}/members/me`,'PUT',users[2]);
      let d=await request(`meetings/${id}`,'GET',users[3]);
      const p=await request(`meetings/${id}/proposals`,'POST',users[3],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});assert.equal(p.status,201);
      const pid=p.body.data.id,proposal=`meetings/${id}/proposals/${pid}`;
      const accepted=await request(`${proposal}/acceptances/me`,'PUT',users[2],undefined,{'if-match':p.headers.get('meeting-version')!});assert.equal(accepted.body.data.state,'proposing');
      const latest={'if-match':accepted.headers.get('meeting-version')!};
      assert.equal((await request(proposal,'DELETE',users[2],undefined,latest)).status,403);
      assert.equal((await request(proposal,'DELETE',users[3])).status,428);
      assert.equal((await request(proposal,'DELETE',users[3],undefined,{'if-match':p.headers.get('meeting-version')!})).status,412);
      const withdrawn=await request(proposal,'DELETE',users[3],undefined,latest);assert.equal(withdrawn.status,204);
      d=await request(`meetings/${id}`,'GET',users[3]);
      assert.equal(d.body.data.state,'undecided');assert.equal(d.body.data.proposal,null);assert.equal(d.headers.get('meeting-version'),withdrawn.headers.get('meeting-version'));
      assert.equal((await pool.query('SELECT status FROM proposals WHERE id=$1',[pid])).rows[0].status,'cancelled');
      assert.equal((await request(proposal,'DELETE',users[3],undefined,{'if-match':d.headers.get('meeting-version')!})).body.error.code,'PROPOSAL_STALE');
      assert.equal((await request(`meetings/${id}/members/me`,'PUT',users[4])).status,200);
      const current={'if-match':(await request(`meetings/${id}`,'GET',users[3])).headers.get('meeting-version')!};
      assert.equal((await request(`meetings/${id}/host`,'PUT',users[2],{userId:users[4].id},current)).status,403);
      assert.equal((await request(`meetings/${id}/host`,'PUT',users[3],{userId:users[2].id})).status,428);
      for(const target of [users[3],users[5]]) assert.equal((await request(`meetings/${id}/host`,'PUT',users[3],{userId:target.id},current)).body.error.code,'INVALID_MEMBER');
      const moved=await request(`meetings/${id}/host`,'PUT',users[3],{userId:users[2].id},current);assert.equal(moved.status,200);
      assert.equal(moved.body.data.hostId,users[2].id);assert.equal(moved.headers.get('meeting-version'),(await request(`meetings/${id}`,'GET',users[2])).headers.get('meeting-version'));
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE',users[2])).body.error.code,'HOST_CANNOT_LEAVE');
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE',users[3])).status,204);
      const report=await request('reports','POST',users[4],{targetType:'meeting',targetId:id,reason:'synthetic'});
      assert.equal(report.status,201);
      const receipt=report.headers.get('location')!;
      assert.equal((await request(receipt,'GET',users[4])).body.data.id,report.body.data.id);
      assert.equal((await request(receipt,'GET',users[3])).status,404);
      assert.equal((await request(`meetings/${id}`,'DELETE',users[4])).status,403);
      assert.equal((await request(`meetings/${id}`,'DELETE',users[2],undefined,{'x-csrf-token':'bad'})).status,403);
      assert.equal((await request(`meetings/${id}`,'DELETE',users[2])).status,204);
      assert.equal((await request(`meetings/${id}`,'GET',users[4])).status,404);
      assert.equal((await request(`meetings/${id}`,'DELETE',users[2])).status,404);
      const remaining=(await pool.query(`SELECT (SELECT count(*) FROM meeting_members WHERE meeting_id=$1)::integer AS members,(SELECT count(*) FROM proposals WHERE meeting_id=$1)::integer AS proposals,
        (SELECT count(*) FROM reports WHERE target_meeting_id=$1)::integer AS reports,(SELECT count(*) FROM deletion_outbox WHERE entity_id=$1)::integer AS outbox`,[id])).rows[0];
      assert.deepEqual(remaining,{members:0,proposals:0,reports:0,outbox:1});
      await availability(users[2],[slot]);
    });
    await t.test('대안 확정 후 학기 시간 변경 유지·신규 참여 조건·인원 감소·새 동의',async()=>{
      await availability(users[2],[other]);
      const id=await create(users[3],4);
      for(const user of [users[2],users[4]]) assert.equal((await request(`meetings/${id}/members/me`,'PUT',user)).status,200);
      let d=await request(`meetings/${id}`,'GET',users[3]);
      const p=await request(`meetings/${id}/proposals`,'POST',users[3],{date:today,slot},{'if-match':d.headers.get('meeting-version')!});assert.equal(p.status,201);
      for(const user of [users[3],users[2],users[4]]) {
        d=await request(`meetings/${id}`,'GET',users[3]);
        assert.equal((await request(`meetings/${id}/proposals/${p.body.data.id}/acceptances/me`,'PUT',user,undefined,{'if-match':d.headers.get('meeting-version')!})).status,200);
      }
      const confirmed=(await request(`meetings/${id}`,'GET',users[3])).body.data;
      assert.deepEqual(confirmed.confirmation,{date:today,slot,source:'proposal'});
      async function unchanged() {
        const current=(await request(`meetings/${id}`,'GET',users[3])).body.data;
        assert.equal(current.state,'confirmed');assert.deepEqual(current.confirmation,confirmed.confirmation);
        assert.equal(current.expiresAt,confirmed.expiresAt);return current;
      }
      await availability(users[3],[]);await unchanged();
      await availability(users[3],[other]);await unchanged();
      await availability(users[3],[]);
      const updated=await unchanged();assert.ok(updated.version>confirmed.version);
      assert.deepEqual((await request(`me/availability/${term}`,'GET',users[3])).body.data.slots,[]);
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM proposal_acceptances WHERE proposal_id=$1',[p.body.data.id])).rows[0].n,3);
      await availability(users[0],[other]);
      assert.equal((await request(`meetings/${id}`)).body.data.canJoin,false);
      assert.equal((await request(`meetings/${id}/members/me`,'PUT')).body.error.code,'SLOT_NOT_ALLOWED');
      await availability(users[0],[slot]);assert.equal((await request(`meetings/${id}/members/me`,'PUT')).status,200);
      assert.equal((await pool.query('SELECT 1 FROM proposal_acceptances WHERE proposal_id=$1 AND user_id=$2',[p.body.data.id,users[0].id])).rowCount,0);
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE')).status,204);await unchanged();
      assert.equal((await request(`meetings/${id}/members/${users[4].id}`,'DELETE',users[3])).status,204);await unchanged();
      assert.equal((await request(`meetings/${id}/members/me`,'DELETE',users[2])).status,204);
      d=await request(`meetings/${id}`,'GET',users[3]);assert.equal(d.body.data.state,'undecided');assert.equal(d.body.data.confirmation,null);
      assert.equal((await request(`meetings/${id}/members/me`,'PUT',users[2])).status,200);
      d=await request(`meetings/${id}`,'GET',users[3]);
      const fresh=await request(`meetings/${id}/proposals`,'POST',users[3],{date:today,slot:other},{'if-match':d.headers.get('meeting-version')!});assert.equal(fresh.status,201);
      assert.notEqual(fresh.body.data.id,p.body.data.id);assert.deepEqual(fresh.body.data.acceptedMemberNos,[]);
      const first=await request(`meetings/${id}/proposals/${fresh.body.data.id}/acceptances/me`,'PUT',users[3],undefined,{'if-match':fresh.headers.get('meeting-version')!});
      assert.equal(first.body.data.state,'proposing');
      const last=await request(`meetings/${id}/proposals/${fresh.body.data.id}/acceptances/me`,'PUT',users[2],undefined,{'if-match':first.headers.get('meeting-version')!});assert.equal(last.body.data.state,'confirmed');
      assert.deepEqual((await request(`meetings/${id}`,'GET',users[3])).body.data.confirmation,{date:today,slot:other,source:'proposal'});
      await availability(users[2],[slot]);await availability(users[3],[slot]);
    });
    await t.test('회고 모임은 별도 유형으로 개설·탐색·참여·조회한다',async()=>{
      const result=await request('meetings','POST',users[0],{termId:term,placeId:place,topic:'한 주 돌아보기',type:'reflection',capacity:3});
      assert.equal(result.status,201,JSON.stringify(result.body));
      const id=result.body.data.id;
      assert.equal(result.body.data.type,'reflection');
      const found=await request('meetings?type=reflection&membership=unjoined','GET',users[1]);
      assert.equal(found.status,200);
      assert.ok(found.body.data.some((m:{id:string})=>m.id===id));
      assert.ok(found.body.data.every((m:{type:string})=>m.type==='reflection'));
      assert.equal((await request(`meetings/${id}/members/me`,'PUT',users[1])).status,200);
      assert.equal((await request(`meetings/${id}`,'GET',users[1])).body.data.type,'reflection');
      assert.equal((await request(`meetings/${id}/reflections`,'GET',users[1])).status,404);
      assert.equal((await request(`meetings/${id}/reflections/me`,'PUT',users[1],{})).status,404);
      assert.equal((await request('meetings?type=unknown')).status,400);
    });
    await t.test('코멘트 권한·페이지 커서·나가기 후 거부',async()=>{
      const id=await create(users[0],3,'SQL % test');await request(`meetings/${id}/members/me`,'PUT',users[1]);
      assert.equal((await request(`meetings/${id}/comments`,'GET',users[2])).status,403);
      for(const body of ['<script>text only</script>','second','third']) {
        const created=await request(`meetings/${id}/comments`,'POST',users[1],{body});
        assert.equal(created.status,201);assert.equal(created.headers.get('location'),`/api/v1/meetings/${id}/comments/${created.body.data.id}`);
        assert.equal(created.headers.get('link'),`</api/v1/meetings/${id}/comments>; rel="related"`);
        assert.equal((await request(created.headers.get('location')!,'GET',users[1])).body.data.body,body);
        assert.equal((await request(created.headers.get('location')!,'GET',users[2])).status,403);
      }
      const first=await request(`meetings/${id}/comments?limit=2`);assert.equal(first.body.data.length,2);assert.ok(first.body.nextCursor);
      const second=await request(`meetings/${id}/comments?limit=2&cursor=${first.body.nextCursor}`);assert.equal(second.body.data.length,1);
      for(const query of ['topic=test','overlapOnly=true']) assert.equal((await request(`meetings?${query}`)).status,400);
      await request(`meetings/${id}/members/me`,'DELETE',users[1]);assert.equal((await request(`meetings/${id}/comments`,'POST',users[1],{body:'late'})).status,403);
      assert.equal((await request(`meetings/${id}/comments`)).body.data.length,3);
    });
    await t.test('모임 관리는 개설·참여 모임만 페이지별 조회하고 탈퇴한 모임을 제외한다',async()=>{
      const own=await create(users[4],3,'manage-filter');
      const joined=await create(users[0],3,'manage-filter');
      const other=await create(users[1],3,'manage-filter');
      await pool.query("UPDATE meetings SET type='lunch' WHERE id=ANY($1::uuid[])",[[own,joined,other]]);
      assert.equal((await request(`meetings/${joined}/members/me`,'PUT',users[4])).status,200);
      const first=await request('meetings?type=lunch&membership=joined&limit=1','GET',users[4]);
      assert.equal(first.status,200);assert.equal(first.body.data.length,1);assert.ok(first.body.nextCursor);
      const second=await request(`meetings?type=lunch&membership=joined&limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`,'GET',users[4]);
      assert.deepEqual([...first.body.data,...second.body.data].map(m=>m.id).sort(),[own,joined].sort());
      assert.equal(second.body.nextCursor,null);
      const discovery=await request('meetings?type=lunch&membership=unjoined','GET',users[4]);
      assert.equal(discovery.status,200);
      assert.deepEqual(discovery.body.data.map((m:{id:string})=>m.id),[other]);
      assert.equal((await request(`meetings/${joined}/members/me`,'DELETE',users[4])).status,204);
      const remaining=await request('meetings?type=lunch&membership=joined','GET',users[4]);
      assert.deepEqual(remaining.body.data.map((m:{id:string})=>m.id),[own]);
      const afterLeave=await request('meetings?type=lunch&membership=unjoined','GET',users[4]);
      assert.deepEqual(afterLeave.body.data.map((m:{id:string})=>m.id).sort(),[joined,other].sort());
    });
    await t.test('모임·차단 목록 페이지는 중복 없이 공개 필드만 반환',async()=>{
      const ids=[];
      for(let i=0;i<3;i++) ids.push(await create(users[4],3,'pagination'));
      await pool.query("UPDATE meetings SET type='coffee' WHERE id=ANY($1::uuid[])",[ids]);
      const first=await request('meetings?type=coffee&limit=2','GET',users[4]);
      assert.equal(first.status,200);assert.equal(first.body.data.length,2);assert.ok(first.body.nextCursor);
      const second=await request(`meetings?type=coffee&limit=2&cursor=${first.body.nextCursor}`,'GET',users[4]);
      assert.equal(second.body.nextCursor,null);
      assert.deepEqual([...first.body.data,...second.body.data].map(m=>m.id).sort(),ids.sort());
      for(const user of [users[0],users[1]]) assert.equal((await request(`me/blocks/${user.id}`,'PUT',users[4])).status,200);
      const a=await request('me/blocks?limit=1','GET',users[4]);
      assert.equal(a.body.data.length,1);assert.ok(a.body.nextCursor);
      assert.deepEqual(Object.keys(a.body.data[0]).sort(),['createdAt','profile','userId']);
      const b=await request(`me/blocks?limit=1&cursor=${a.body.nextCursor}`,'GET',users[4]);
      assert.equal(b.body.nextCursor,null);
      assert.deepEqual([a.body.data[0].userId,b.body.data[0].userId].sort(),[users[0].id,users[1].id].sort());
      for(const user of [users[0],users[1]]) await request(`me/blocks/${user.id}`,'DELETE',users[4]);
    });
    await t.test('서로 다른 3명 신고 제한·반복 1명·기각/만료 해제',async()=>{
      for(let i=0;i<3;i++) assert.equal((await request('reports','POST',users[i],{targetType:'user',targetId:users[4].id,reason:'synthetic report'})).status,201);
      await request('reports','POST',users[0],{targetType:'user',targetId:users[4].id,reason:'repeat'});
      assert.equal((await request('me','GET',users[4])).body.data.creationRestricted,true);
      assert.equal((await request('meetings','POST',users[4],{termId:term,placeId:place,topic:'blocked',type:'study'})).status,403);
      await pool.query("UPDATE reports SET status='dismissed' WHERE reporter_id=$1 AND target_user_id=$2",[users[2].id,users[4].id]);assert.equal((await request('me','GET',users[4])).body.data.creationRestricted,false);
      await pool.query("UPDATE reports SET expires_at=now()-interval '1 second' WHERE target_user_id=$1",[users[4].id]);
    });
    await t.test('차단 원자 이탈·양방향 숨김·탈퇴 CASCADE·만료 즉시 숨김',async()=>{
      const id=await create();await request(`meetings/${id}/members/me`,'PUT',users[5]);
      assert.equal((await request(`me/blocks/${users[5].id}`,'PUT',users[0])).status,200);
      assert.equal((await request(`meetings/${id}`,'GET',users[5])).status,404);assert.equal((await request(`meetings/${id}`)).body.data.memberCount,1);
      await request(`me/blocks/${users[5].id}`,'DELETE');
      const hosted=await create(users[5]);await request(`meetings/${hosted}/members/me`,'PUT',users[0]);
      await request(`meetings/${id}/members/me`,'PUT',users[5]);await request(`meetings/${id}/comments`,'POST',users[5],{body:'delete with account'});
      const pendingOtp=randomUUID();
      await pool.query("INSERT INTO otp_challenges(id,school_id,email,code_hmac,expires_at) SELECT $1,school_id,email,'synthetic',now()+interval '10 minutes' FROM users WHERE id=$2",[pendingOtp,users[5].id]);
      assert.equal((await request('me','DELETE',users[5],undefined)).status,204);
      assert.equal((await pool.query('SELECT 1 FROM otp_challenges WHERE id=$1',[pendingOtp])).rowCount,0);
      assert.equal((await request('me','GET',users[5])).status,401);assert.equal((await request(`meetings/${hosted}`)).status,404);
      assert.equal((await request(`meetings/${id}/comments`)).body.data.length,0);
      const expired=await create();await pool.query("UPDATE meetings SET expires_at=now()-interval '1 second' WHERE id=$1",[expired]);assert.equal((await request(`meetings/${expired}`)).status,404);
      await transaction(cleanup);assert.equal((await pool.query('SELECT 1 FROM meetings WHERE id=$1',[expired])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[expired])).rowCount,1);
      assert.ok((await pool.query('SELECT 1 FROM deletion_outbox WHERE entity_id=$1',[users[5].id])).rowCount);
    });
    await t.test('차단/탈퇴와 참여 경합은 원자 처리',async()=>{
      const id=await create(users[3]);
      const results=await Promise.all([request(`meetings/${id}/members/me`,'PUT',users[4]),request(`me/blocks/${users[4].id}`,'PUT',users[3])]);
      assert.ok([200,404].includes(results[0].status));assert.equal(results[1].status,200);
      assert.equal((await request(`meetings/${id}`,'GET',users[3])).body.data.memberCount,1);
      assert.equal((await request(`meetings/${id}`,'GET',users[4])).status,404);
      await request(`me/blocks/${users[4].id}`,'DELETE',users[3]);
      const hosted=await create(users[6]);
      const race=await Promise.all([request(`meetings/${hosted}/members/me`,'PUT',users[1]),request('me','DELETE',users[6],undefined)]);
      assert.ok([200,404].includes(race[0].status));assert.equal(race[1].status,204);
      assert.equal((await request(`meetings/${hosted}`)).status,404);
    });
    await t.test('OTP 오입력 5회 폐기·동시 검증 1회·주소 제한·사전 인증 CSRF',async()=>{
      const csrf=await handle(new Request('http://localhost:3000/api/v1/auth/csrf'));const csrfBody=await csrf.json(),preCookie=csrf.headers.get('set-cookie')!.split(';')[0];
      async function pre(path:string,body:unknown) {const r=await handle(new Request(`http://localhost:3000/api/v1/${path}`,{method:'POST',headers:{cookie:preCookie,origin:process.env.APP_ORIGIN!,'x-csrf-token':csrfBody.csrfToken,'content-type':'application/json','x-real-ip':'test-ip'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json(),headers:r.headers};}
      const issued=await pre('auth/otp-challenges',{email:'fresh@school.example'});assert.equal(issued.status,202);
      assert.equal(issued.body.data.demoCode,undefined);
      const id=issued.body.data.challengeId,mail=JSON.parse(await readFile(join(mailDir!,`${id}.json`),'utf8'));
      assert.equal((await pre('auth/otp-challenges',{email:'fresh@school.example'})).status,429);
      const body={challengeId:id,code:mail.code,privacyVersion:'test-v1',privacyAcknowledged:true};
      const attempts=await Promise.all([pre('auth/sessions',body),pre('auth/sessions',body)]);assert.deepEqual(attempts.map(r=>r.status).sort(),[201,401]);
      assert.equal(attempts.find(r=>r.status===201)!.body.data.user.role,'student');
      const staffId=randomUUID();
      await pool.query("INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,'staff@school.example','institution','test-v1',now())",[staffId,school]);
      const staffOtp=await pre('auth/otp-challenges',{email:'staff@school.example'});assert.equal(staffOtp.status,202);
      const staffMail=JSON.parse(await readFile(join(mailDir!,`${staffOtp.body.data.challengeId}.json`),'utf8'));
      const staffLogin=await pre('auth/sessions',{challengeId:staffOtp.body.data.challengeId,code:staffMail.code,privacyVersion:'test-v1',privacyAcknowledged:true});
      assert.equal(staffLogin.status,201);assert.equal(staffLogin.body.data.user.role,'institution');
      const sessionLocation=staffLogin.headers.get('location')!;
      assert.equal(sessionLocation,'/api/v1/auth/sessions/current');
      const currentSession=await handle(new Request(new URL(sessionLocation,'http://localhost:3000'),{headers:{cookie:staffLogin.headers.getSetCookie()[0].split(';')[0]}}));
      assert.equal(currentSession.status,200);
      assert.equal((await currentSession.json()).data.user.id,staffId);
      const bad=await pre('auth/otp-challenges',{email:'wrong@school.example'});const wrongId=bad.body.data.challengeId,wrongMail=JSON.parse(await readFile(join(mailDir!,`${wrongId}.json`),'utf8'));
      for(let i=0;i<5;i++) {
        const failure=await pre('auth/sessions',{challengeId:wrongId,code:wrongMail.code==='000000'?'000001':'000000',privacyVersion:'test-v1',privacyAcknowledged:true});
        assert.equal(failure.status,401);assert.equal(failure.body.error.code,i===4?'OTP_DISCARDED':'OTP_INVALID');
      }
      assert.equal((await pool.query('SELECT 1 FROM otp_challenges WHERE id=$1',[wrongId])).rowCount,0);
    });
    await t.test('삭제 목록 500건 단위 전달·실패 후 미전달 재시도·빈 목록 무전송',async()=>{
      await pool.query('TRUNCATE deletion_outbox');
      await pool.query('INSERT INTO deletion_outbox(entity_id) SELECT gen_random_uuid() FROM generate_series(1,501)');
      const originalFetch=globalThis.fetch, batches:{entityId:string,deletedAt:string}[][]=[];
      let fail=true;
      globalThis.fetch=async(url,options)=>{
        assert.equal(url,process.env.DELETION_DELIVERY_URL);
        assert.equal(options?.method,'POST');
        assert.equal(new Headers(options?.headers).get('authorization'),'Bearer synthetic-test-token');
        const records=JSON.parse(options?.body as string) as {entityId:string,deletedAt:string}[];
        assert.ok(records.every(r=>Object.keys(r).sort().join(',')==='deletedAt,entityId'));
        batches.push(records);
        return new Response(null,{status:fail && batches.length===2?503:204});
      };
      try {
        assert.equal(await deliverDeletions(),500);
        await assert.rejects(deliverDeletions(),/DELETION_DELIVERY_FAILED/);
        assert.deepEqual(batches.map(b=>b.length),[500,1]);
        assert.equal((await pool.query('SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL')).rows[0].n,1);
        fail=false;
        assert.equal(await deliverDeletions(),1);
        assert.deepEqual(batches[2],batches[1]);
        assert.equal(new Set(batches.slice(0,2).flat().map(r=>r.entityId)).size,501);
        assert.equal((await pool.query('SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL')).rows[0].n,0);
        assert.equal(await deliverDeletions(),0);assert.equal(batches.length,3);
      } finally {globalThis.fetch=originalFetch;}
    });
    await t.test('일일 삭제 CLI는 실제 HTTP 수신부로 501건을 한 실행에 모두 전달',async()=>{
      await pool.query('TRUNCATE deletion_outbox');
      await pool.query('INSERT INTO deletion_outbox(entity_id) SELECT gen_random_uuid() FROM generate_series(1,501)');
      const batches:unknown[][]=[];
      const receiver=createServer((req,res)=>{
        let body='';req.setEncoding('utf8');req.on('data',chunk=>{body+=chunk;});
        req.on('end',()=>{batches.push(JSON.parse(body));res.writeHead(204).end();});
      });
      await new Promise<void>(resolve=>receiver.listen(0,'127.0.0.1',resolve));
      try {
        const address=receiver.address();assert.ok(address && typeof address!=='string');
        await promisify(execFile)(process.execPath,['--conditions=react-server','--import','tsx','backend/scripts/retention.ts'],{
          env:{...process.env,DELETION_DELIVERY_URL:`http://127.0.0.1:${address.port}/deletions`},timeout:10000,
        });
        assert.deepEqual(batches.map(b=>b.length),[500,1]);
        assert.equal((await pool.query('SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL')).rows[0].n,0);
      } finally {await new Promise<void>((resolve,reject)=>receiver.close(error=>error?reject(error):resolve()));}
    });
    await t.test('복원 CLI는 여러 종류·중복·없는 ID를 일괄 삭제하고 계정 후속 처리와 만료 정리를 유지한다',async()=>{
      await fixture();
      const staff=users[5];await pool.query("UPDATE users SET role='institution' WHERE id=$1",[staff.id]);
      const survivor=await create();
      await request(`meetings/${survivor}/members/me`,'PUT',users[1]);
      const detail=await request(`meetings/${survivor}`);
      assert.equal((await request(`meetings/${survivor}/confirmation`,'PUT',users[0],{date:today,slot},{'if-match':detail.headers.get('meeting-version')!})).status,200);
      const autonomous=await create(users[3]),expired=await create(users[4]);
      await pool.query("UPDATE meetings SET expires_at=now()-interval '1 hour' WHERE id=$1",[expired]);
      const project=await request('hosted-projects','POST',staff,{title:'Restore project'});
      const students={title:'Restore meeting',studentEmails:['user0@school.example','user1@school.example']};
      const batch=await request(`hosted-projects/${project.body.data.id}/meetings`,'POST',staff,{meetings:[students]});
      assert.equal(batch.status,201);
      const projectMeeting=batch.body.data.meetings[0].id;
      const standalone=await legacyHosted(staff,students);
      const direct=await createHosted(staff,students);
      assert.equal(standalone.status,200);assert.equal(direct.status,201);
      const membership=(await pool.query('SELECT id FROM hosted_members WHERE meeting_id=$1 AND user_id=$2',[standalone.body.data.id,users[0].id])).rows[0].id;
      const restoredNotice=(await pool.query(`INSERT INTO hosted_notices(meeting_id,title,body,document_requirements)
        VALUES($1,'삭제된 공지 복원본','본문','{"activity":true,"expenses":false}') RETURNING id`,[standalone.body.data.id])).rows[0].id;
      await pool.query('UPDATE hosted_meetings SET require_activity=true WHERE id=$1',[standalone.body.data.id]);
      const ids=[restoredNotice,autonomous,project.body.data.id,direct.body.data.id,membership,users[1].id,users[1].id,randomUUID()];
      const file=join(mailDir!,'restore-deletions.json');
      await writeFile(file,JSON.stringify(ids.map(entityId=>({entityId}))));
      await promisify(execFile)(process.execPath,['--conditions=react-server','--import','tsx','backend/scripts/restore-deletions.ts',file],{env:process.env,timeout:10000});
      assert.equal((await pool.query('SELECT 1 FROM users WHERE id=$1',[users[1].id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM sessions WHERE user_id=$1',[users[1].id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM meetings WHERE id=ANY($1)',[[autonomous,expired]])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_projects WHERE id=$1',[project.body.data.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE id=ANY($1)',[[projectMeeting,direct.body.data.id]])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_meetings WHERE id=$1',[standalone.body.data.id])).rowCount,1);
      assert.equal((await pool.query('SELECT 1 FROM hosted_members WHERE meeting_id=$1',[standalone.body.data.id])).rowCount,0);
      assert.equal((await pool.query('SELECT 1 FROM hosted_notices WHERE id=$1',[restoredNotice])).rowCount,0);
      assert.deepEqual((await pool.query('SELECT require_activity,require_expenses FROM hosted_meetings WHERE id=$1',[standalone.body.data.id])).rows[0],{require_activity:false,require_expenses:false});
      const remaining=(await request(`meetings/${survivor}`)).body.data;
      assert.equal(remaining.memberCount,1);assert.equal(remaining.state,'undecided');assert.equal(remaining.confirmation,null);
      const settings=(await pool.query('SELECT registration_open,launch_verified_at FROM app_settings')).rows[0];
      assert.equal(settings.registration_open,false);assert.equal(settings.launch_verified_at,null);
    });
  } finally {try {await pool.end();} finally {await rm(mailDir!,{recursive:true,force:true});}}
});
