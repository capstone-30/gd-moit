import 'server-only';
import type {DB} from '../../application/ports';
import {ApiError,requireThat} from '../../domain/errors';
import {cookieHeader,csrfFor,preauth} from '../security';
import * as input from './input';
import {page} from './pagination';
import * as auth from '../../application/auth';
import {configuration} from '../../application/configuration';
import * as profile from '../../application/profile';
import * as meeting from '../../application/meetings';
import * as safety from '../../application/safety';
import * as lists from '../../application/lists';
import * as hosted from '../../application/hosted-meetings';
import {canUseWritingAssistant,prepareWritingPrompt,type WritingPrompt,type WritingProvider} from '../../application/writing-assistant';
import type {ApiAction,HostedMeetingActions,MeetingActions} from '../../../shared/contracts';

export type Result={data?:unknown,status?:number,headers?:Record<string,string>,cookies?:string[],nextCursor?:string|null,otp?:{id:string,email:string,code:string},error?:ApiError,csv?:string,actions?:MeetingActions|HostedMeetingActions,writingPrompt?:WritingPrompt};
type Context={db:DB;request:Request;pattern:string;params:Record<string,string>;b:unknown;q:URLSearchParams;raw:string;actor:Awaited<ReturnType<typeof auth.session>>;writingProvider?:WritingProvider};
type Handler=(context:Context)=>Promise<Result>;
export type RouteOptions={public?:boolean|string[];paginated?:boolean;filters?:string[];maxBodyBytes?:number;postStatus?:200|201|202;preconditions?:Partial<Record<string,'required'|'existing'>>;representationTag?:boolean;actions?:boolean;csv?:boolean;bodyless?:string[];readOnly?:boolean};
export function allowedMethods(methods:string) {
  const allowed=methods.split(' ');
  if(allowed.includes('GET')) allowed.push('HEAD');
  return [...allowed,'OPTIONS'];
}
export const isPublicMethod=(options:RouteOptions,method:string)=>options.public===true||Array.isArray(options.public)&&options.public.includes(method);
const apiPath=(path:string)=>`/api/v1/${path}`;
function created(data:unknown,locations:string[],headers:Record<string,string>={}):Result {
  return {data,status:201,headers:{...headers,Location:locations[0],...(locations.length>1?{Link:locations.map(href=>`<${href}>; rel="item"`).join(', ')}:{})}};
}
const noticePaths=(publication:Awaited<ReturnType<typeof hosted.publishNotice>>)=>publication.notices.map(n=>apiPath(`hosted-meetings/${n.meetingId}/notices/${n.id}`));
function meetingActions(data:Awaited<ReturnType<typeof meeting.detail>>,actor:NonNullable<Context['actor']>,writingEnabled:boolean):MeetingActions {
  if(!('hostId' in data)) return {};
  const base=apiPath(`meetings/${data.id}`),host=data.hostId===actor.id;
  const action=(suffix:string,method:ApiAction['method']):ApiAction=>({href:base+suffix,method});
  const actions:MeetingActions={};
  if(!host) actions.report={href:apiPath('reports'),method:'POST'};
  const otherMembers=data.members.filter(m=>m.userId!==actor.id);
  if(otherMembers.length) actions.reportMember={href:apiPath('reports'),method:'POST'};
  actions.blockMembers=Object.fromEntries(otherMembers.map(m=>[m.userId,{href:apiPath(`me/blocks/${m.userId}`),method:'PUT'}]));
  if(!data.isMember) {
    if(data.canJoin) actions.join=action('/members/me','PUT');
    return actions;
  }
  actions.comments=action('/comments','GET');
  actions.addComment=action('/comments','POST');
  if(writingEnabled) actions.writingDraft=action('/writing-drafts','POST');
  if(host) {
    actions.close=action('','DELETE');
    if(otherMembers.length) actions.host=action('/host','PUT');
    actions.removeMembers=Object.fromEntries(otherMembers.map(m=>[m.userId,action(`/members/${m.userId}`,'DELETE')]));
  } else actions.leave=action('/members/me','DELETE');
  if(data.proposal) {
    const proposal=`/proposals/${data.proposal.id}`;
    if(!data.proposal.myAccepted) actions.accept=action(`${proposal}/acceptances/me`,'PUT');
    if(host) actions.withdraw=action(proposal,'DELETE');
    else actions.reject=action(`${proposal}/rejections`,'POST');
  } else if(host&&data.state==='confirmed') actions.cancelConfirmation=action('/confirmation','DELETE');
  else if(host&&data.state==='undecided'&&data.memberCount>=2&&data.term) {
    if(data.intersectionSlots?.length) actions.confirm=action('/confirmation','PUT');
    else actions.propose=action('/proposals','POST');
  }
  return actions;
}
function empty(body:unknown) {input.object(body,[]);}
const download:Handler=async({db,pattern,params,actor})=>{
  const kind=pattern.endsWith('/activity.csv')?'activity':'expenses';
  return {csv:await hosted.download(db,actor,params.meetingId,params.userId,kind),headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="${kind==='activity'?'activity-report':'expense-statement'}.csv"`,'X-Content-Type-Options':'nosniff'}};
};
const coordinate:Handler=async({db,request,pattern,params,b,actor})=>{
  const v=input.object(b,['date','slot']),isProposal=pattern.endsWith('/proposals');
  const {data,etag}=await meeting.coordinate(db,actor,params.meetingId,input.date(v.date),input.integer(v.slot,101,799),request.headers.get('if-match'),isProposal);
  const headers={'Meeting-Version':etag,Link:`</api/v1/meetings/${params.meetingId}>; rel="related"`};
  return isProposal?created(data,[apiPath(`meetings/${params.meetingId}/proposals/${data.id}`)],headers):{data,headers};
};
// Each route owns its HTTP options and handler.
export const routes:[string,string,Handler,RouteOptions?][] = [
  ['hosted-projects','GET POST',async({db,request,b,q,actor})=>{
    if(request.method==='GET') return hosted.projects(db,actor,page(q,`projects:${actor.id}`));
    const data=await hosted.createProject(db,actor,input.hostedProject(b));return created(data,[apiPath(`hosted-projects/${data.id}`)]);
  },{paginated:true,postStatus:201}],
  ['hosted-projects/:projectId','GET PATCH DELETE',async({db,request,params,b,actor})=>{
    if(request.method==='DELETE') {
      empty(b);
      await hosted.deleteProject(db,actor,params.projectId);return {status:204};
    }
    return {data:request.method==='GET'?await hosted.projectDetail(db,actor,params.projectId)
      :await hosted.renameProject(db,actor,params.projectId,input.hostedProjectTitle(b))};
  }],
  ['hosted-projects/:projectId/notices','GET POST',async({db,request,params,q,b,actor})=>{
    if(request.method==='GET') return hosted.projectNotices(db,actor,params.projectId,page(q,`project-notices:${actor.id}:${params.projectId}`));
    const publication=await hosted.publishProjectNotice(db,actor,params.projectId,input.hostedNoticeContent(b));
    return created({publishedCount:publication.publishedCount},[apiPath(`hosted-projects/${params.projectId}/notices/${publication.publicationId}`)]);
  },{paginated:true,maxBodyBytes:32768,postStatus:201}],
  ['hosted-projects/:projectId/notices/:noticeId','GET PATCH DELETE',async({db,request,params,b,actor})=>{
    if(request.method==='GET') return {data:await hosted.projectNoticeDetail(db,actor,params.projectId,params.noticeId)};
    if(request.method==='PATCH')return {data:await hosted.updateProjectNotice(db,actor,params.projectId,params.noticeId,input.hostedNoticeUpdate(b))};
    empty(b);
    await hosted.deleteProjectNotice(db,actor,params.projectId,params.noticeId,request.headers.get('if-match'));return {status:204};
  },{preconditions:{DELETE:'required'}}],
  ['hosted-projects/:projectId/meetings','POST',async({db,params,b,actor})=>{
    const data=await hosted.createBatch(db,actor,params.projectId,input.hostedMeetingBatch(b));
    return created(data,data.meetings.map(m=>apiPath(`hosted-meetings/${m.id}`)));
  },{maxBodyBytes:32768,postStatus:201}],
  ['hosted-meetings','GET',async({db,q,actor})=>{
    const projectId=q.has('projectId')?input.uuid(q.get('projectId')):undefined;
    return hosted.list(db,actor,page(q,`hosted:${actor.id}:${projectId??''}`),projectId);
  },{paginated:true,filters:['projectId']}],
  ['hosted-meetings/notices','POST',async({db,b,actor})=>{
    const publication=await hosted.publishNotice(db,actor,input.hostedNotice(b));
    return created({publishedCount:publication.publishedCount},noticePaths(publication));
  },{maxBodyBytes:32768,postStatus:201}],
  ['hosted-meetings/:meetingId','GET DELETE',async({db,request,params,b,actor})=>{
    if(request.method==='GET') {
      const data=await hosted.detail(db,actor,params.meetingId),base=apiPath(`hosted-meetings/${data.id}`);
      const actions:HostedMeetingActions={notices:{href:`${base}/notices`,method:'GET'}};
      if(actor.role==='institution') {
        actions.close={href:base,method:'DELETE'};
        actions.publishNotice={href:`${base}/notices`,method:'POST'};
      } else if(data.isMember) {
        actions.leave={href:`${base}/members/me`,method:'DELETE'};
        if(data.canSchedule) actions.schedule={href:`${base}/schedule`,method:'PUT'};
        if(data.canSubmit) actions.submit={href:`${base}/documents/me`,method:'PATCH'};
      }
      return {data,actions};
    }
    empty(b);
    await hosted.remove(db,actor,params.meetingId);return {status:204};
  },{actions:true}],
  ['hosted-meetings/:meetingId/schedule','PUT',async({db,request,params,b,actor})=>({data:await hosted.schedule(db,actor,params.meetingId,input.hostedSchedule(b),request.headers.get('if-match'))}),{preconditions:{PUT:'required'}}],
  ['hosted-meetings/:meetingId/notices','GET POST',async({db,request,params,q,b,actor})=>{
    if(request.method==='GET') return hosted.notices(db,actor,params.meetingId,page(q,`notices:${actor.id}:${params.meetingId}`));
    const publication=await hosted.publishNotice(db,actor,{...input.hostedNoticeContent(b),meetingIds:[params.meetingId]});
    return created({publishedCount:publication.publishedCount},noticePaths(publication));
  },{paginated:true,maxBodyBytes:32768,postStatus:201}],
  ['hosted-meetings/:meetingId/notices/:noticeId','GET',async({db,params,actor})=>({data:await hosted.noticeDetail(db,actor,params.meetingId,params.noticeId)})],
  ['hosted-meetings/:meetingId/members/me','DELETE',async({db,params,b,actor})=>{
    empty(b);
    await hosted.leave(db,actor,params.meetingId);return {status:204};
  }],
  ['hosted-meetings/:meetingId/documents/me','PATCH',async({db,request,params,b,actor})=>({data:await hosted.submit(db,actor,params.meetingId,input.activityDocuments(b),request.headers.get('if-match'))}),{maxBodyBytes:32768,preconditions:{PATCH:'existing'}}],
  ['hosted-meetings/:meetingId/documents/:userId/activity.csv','GET',download,{csv:true}],
  ['hosted-meetings/:meetingId/documents/:userId/expenses.csv','GET',download,{csv:true}],
  ['configuration','GET',async({db})=>({data:await configuration(db)}),{public:true}],
  ['auth/csrf','GET',async({raw,actor})=>{
    const binding=actor?raw:preauth();return {data:{csrfToken:csrfFor(binding)},cookies:actor?[]:[cookieHeader('moit_preauth',binding,600)]};
  },{public:true}],
  ['auth/otp-challenges','POST',async({db,request,b})=>{
    const v=input.object(b,['email']);const otp=await auth.issueOtp(db,input.text(v.email,254),request.headers.get('x-real-ip')??'unavailable');return {status:202,data:{challengeId:otp.id,expiresIn:600,retryAfter:60},otp};
  },{public:true,postStatus:202}],
  ['auth/sessions','POST',async({db,b})=>{
    const v=input.object(b,['challengeId','code','privacyVersion','privacyAcknowledged']);const code=input.text(v.code,6);requireThat(/^\d{6}$/.test(code) && v.privacyAcknowledged===true,400,'INVALID_INPUT');
    const result=await auth.login(db,{challengeId:input.uuid(v.challengeId),code,privacyVersion:input.text(v.privacyVersion,100)});
    if(result.error) return {error:result.error};
    return {...created({user:await profile.me(db,result.user!)},[apiPath('auth/sessions/current')],{Link:'</api/v1/me>; rel="related"'}),cookies:[cookieHeader('moit_session',result.token!,604800),cookieHeader('moit_preauth','',0)]};
  },{public:true,postStatus:201}],
  ['auth/sessions/current','GET DELETE',async({db,b,raw,request,actor})=>{
    if(request.method==='GET') return {data:{user:await profile.me(db,actor)}};
    empty(b);await auth.logout(db,raw);return {status:204,cookies:[cookieHeader('moit_session','',0)]};
  },{public:['DELETE']}],
  ['me','GET PATCH DELETE',async({db,request,b,actor})=>{
    if(request.method==='GET') return {data:await profile.me(db,actor)};
    if(request.method==='DELETE') {empty(b);await profile.deleteAccount(db,actor);return {status:204,cookies:[cookieHeader('moit_session','',0)]};}
    return {data:await profile.updateProfile(db,actor,input.profileUpdate(b))};
  }],
  ['me/availability','GET',async({db,actor})=>({data:await profile.savedAvailability(db,actor)})],
  ['me/availability/:termId','GET PUT',async({db,request,params,b,actor})=>{
    if(request.method==='GET') return {data:await profile.availability(db,actor,params.termId)};
    const v=input.object(b,['slots']);return {data:await profile.saveAvailability(db,actor,params.termId,input.slots(v.slots))};
  }],
  ['meetings','GET POST',async({db,request,b,q,actor})=>{
    if(request.method==='GET') {
      const filter=input.meetingFilter(q);
      return lists.listMeetings(db,actor,filter,page(q,JSON.stringify({actor:actor.id,filter})));
    }
    const data=await meeting.createMeeting(db,actor,input.meetingCreate(b));
    return created(data,[apiPath(`meetings/${data.id}`)],{'Meeting-Version':meeting.etag(data)});
  },{paginated:true,filters:['type','membership'],postStatus:201}],
  ['meetings/:meetingId','GET DELETE',async({db,request,params,b,actor,writingProvider})=>{
    if(request.method==='DELETE') {empty(b);await meeting.closeMeeting(db,actor,params.meetingId);return {status:204};}
    const data=await meeting.detail(db,actor,params.meetingId);
    return {data,actions:meetingActions(data,actor,canUseWritingAssistant(db,actor,writingProvider)),headers:{'Meeting-Version':meeting.etag(data)}};
  },{representationTag:true,actions:true}],
  ['meetings/:meetingId/writing-drafts','POST',async({db,params,b,actor,writingProvider})=>{
    requireThat(canUseWritingAssistant(db,actor,writingProvider),404,'NOT_FOUND');
    return {writingPrompt:await prepareWritingPrompt(db,actor,params.meetingId,input.writingRequest(b))};
  },{readOnly:true,maxBodyBytes:4096}],
  ['meetings/:meetingId/host','PUT',async({db,request,params,b,actor})=>{
    const v=input.object(b,['userId']);const {data,etag}=await meeting.transferHost(db,actor,params.meetingId,input.uuid(v.userId),request.headers.get('if-match'));return {data,headers:{'Meeting-Version':etag}};
  },{preconditions:{PUT:'required'}}],
  ['meetings/:meetingId/members/me','PUT DELETE',async({db,request,params,b,actor})=>{
    empty(b);if(request.method==='PUT') return {data:await meeting.join(db,actor,params.meetingId)};
    await meeting.leave(db,actor,params.meetingId);return {status:204};
  },{bodyless:['PUT']}],
  ['meetings/:meetingId/members/:userId','DELETE',async({db,params,b,actor})=>{
    empty(b);await meeting.leave(db,actor,params.meetingId,params.userId,true);return {status:204};
  }],
  ['meetings/:meetingId/confirmation','PUT DELETE',async context=>{
    if(context.request.method==='PUT') return coordinate(context);
    empty(context.b);
    const {etag}=await meeting.cancelConfirmation(context.db,context.actor,context.params.meetingId,context.request.headers.get('if-match'));
    return {status:204,headers:{'Meeting-Version':etag}};
  },{preconditions:{PUT:'required',DELETE:'required'}}],
  ['meetings/:meetingId/proposals','POST',coordinate,{postStatus:201,preconditions:{POST:'required'}}],
  ['meetings/:meetingId/proposals/:proposalId','GET DELETE',async({db,request,params,b,actor})=>{
    if(request.method==='GET') return {data:await meeting.proposal(db,actor,params.meetingId,params.proposalId)};
    empty(b);const {etag}=await meeting.withdrawProposal(db,actor,params.meetingId,params.proposalId,request.headers.get('if-match'));return {status:204,headers:{'Meeting-Version':etag}};
  },{preconditions:{DELETE:'required'}}],
  ['meetings/:meetingId/proposals/:proposalId/acceptances/me','PUT',async({db,request,params,b,actor})=>{
    empty(b);const {data,etag}=await meeting.accept(db,actor,params.meetingId,params.proposalId,request.headers.get('if-match'));return {data,headers:{'Meeting-Version':etag}};
  },{preconditions:{PUT:'required'},bodyless:['PUT']}],
  ['meetings/:meetingId/proposals/:proposalId/rejections','POST',async({db,request,params,b,actor})=>{
    empty(b);const {data,etag}=await meeting.withdrawProposal(db,actor,params.meetingId,params.proposalId,request.headers.get('if-match'),true);return {data,headers:{'Meeting-Version':etag}};
  },{preconditions:{POST:'required'},bodyless:['POST']}],
  ['meetings/:meetingId/comments','GET POST',async({db,request,params,b,q,actor})=>{
    if(request.method==='GET') return lists.comments(db,actor,params.meetingId,page(q,`comments:${actor.id}:${params.meetingId}`));
    const v=input.object(b,['body']),data=await meeting.addComment(db,actor,params.meetingId,input.text(v.body,1000));
    const collection=apiPath(`meetings/${params.meetingId}/comments`);
    return created(data,[`${collection}/${data.id}`],{Link:`<${collection}>; rel="related"`});
  },{paginated:true,postStatus:201}],
  ['meetings/:meetingId/comments/:commentId','GET',async({db,params,actor})=>({data:await meeting.comment(db,actor,params.meetingId,params.commentId)})],
  ['reports','POST',async({db,b,actor})=>{
    const v=input.object(b,['targetType','targetId','reason']);const data=await safety.report(db,actor,{targetType:input.choice(v.targetType,['user','meeting']),targetId:input.uuid(v.targetId),reason:input.text(v.reason,1000)});
    return created(data,[apiPath(`reports/${data.id}`)],{Link:'</api/v1/me>; rel="related"'});
  },{postStatus:201}],
  ['reports/:reportId','GET',async({db,params,actor})=>({data:await safety.reportReceipt(db,actor,params.reportId)})],
  ['me/blocks','GET',async({db,q,actor})=>(lists.blocks(db,actor,page(q,`blocks:${actor.id}`))),{paginated:true}],
  ['me/blocks/:userId','PUT DELETE',async({db,request,params,b,actor})=>{
    empty(b);const data=await safety.block(db,actor,params.userId,request.method==='DELETE');return request.method==='DELETE'?{status:204}:{data};
  },{bodyless:['PUT']}],
];
