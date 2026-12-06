import {allowedMethods,isPublicMethod,routes,type RouteOptions} from '../../../backend/adapters/http/routes';
import {requestExamples} from './request-examples';

const json=(schema:object)=>({'application/json':{schema}});
const string={type:'string'};
const header=(description:string)=>({description,schema:string});
const apiError=json({
  type:'object',required:['error'],properties:{error:{
    type:'object',required:['code','message','requestId'],
    properties:{code:string,message:string,requestId:string,row:{type:'integer',minimum:1,maximum:20}},
  }},
});
const error=(description:string,hasBody:boolean)=>({description,...(hasBody?{content:apiError}:{})});
const actionSchema={type:'object',required:['href','method'],properties:{href:string,method:{enum:['GET','POST','PUT','PATCH','DELETE']}}};

function operation(pattern:string,method:string,options:RouteOptions) {
  const read=method==='GET'||method==='HEAD',hasBody=method!=='HEAD';
  const write=!read&&method!=='OPTIONS';
  const conditional=options.preconditions?.[method];
  const body=write&&method!=='DELETE'&&!options.bodyless?.includes(method);
  const example=requestExamples[`${method} ${pattern}`];
  const anonymous=method==='OPTIONS'||isPublicMethod(options,read?'GET':method);
  const status=method==='POST'?options.postStatus??200:method==='DELETE'||method==='OPTIONS'?204:200;
  const representationTag=read&&options.representationTag;
  const meetingVersion=pattern.startsWith('meetings')&&(representationTag||conditional||pattern==='meetings'&&method==='POST');
  const schema=pattern==='auth/csrf'
    ?{type:'object',required:['csrfToken'],properties:{csrfToken:string}}
    :{type:'object',required:['data'],properties:{
      data:{},...(options.paginated&&read?{nextCursor:{type:['string','null']}}:{}),
      ...(read&&options.actions?{actions:{type:'object',additionalProperties:{anyOf:[actionSchema,{type:'object',additionalProperties:actionSchema}]}}}:{}),
    }};
  const successHeaders={
    'Cache-Control':header('Always no-store'),
    ...(method==='OPTIONS'?{Allow:header('Methods allowed for this resource')}:{}),
    ...(status===201?{Location:{description:'Created resource, or the first resource in a batch',required:true,schema:{type:'string',format:'uri-reference'}}}:{}),
    ...(read||status===201?{Link:header('Resource, pagination, or created item links')}:{}),
    ...(representationTag?{ETag:header('Strong validator for this response representation'),Vary:header('Response varies by Cookie')}:{}),
    ...(meetingVersion?{'Meeting-Version':header('Meeting revision for coordination requests')}:{}),
    ...(options.csv?{'Content-Disposition':header('CSV attachment filename')}:{}),
  };
  return {
    security:anonymous?[]:[{session:[]}],
    parameters:[
      ...(write?[{name:'X-CSRF-Token',in:'header',required:true,schema:string,
        description:'같은 브라우저에서 GET /auth/csrf를 호출해 받은 csrfToken을 입력합니다.'}]:[]),
      ...(conditional||representationTag?[{name:'If-Match',in:'header',required:conditional==='required',
        description:representationTag?'Strong validator for this representation':conditional==='existing'?'Required when updating an existing submission':'Current resource revision',schema:string}]:[]),
      ...(representationTag?[{name:'If-None-Match',in:'header',schema:string}]:[]),
      ...(read&&options.paginated?[...(options.filters??[]),'cursor','limit'].map(name=>({name,in:'query',schema:name==='limit'?{type:'integer'}:string})):[]),
    ],
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:{type:'object'},...(example?{example}:{})}}}}:{}),
    responses:{
      [status]:{
        description:({200:'OK',201:'Created',202:'Accepted',204:'No Content'})[status],
        headers:successHeaders,
        ...(hasBody&&status!==204?{content:options.csv?{'text/csv':{schema:string}}:json(schema)}:{}),
      },
      ...(representationTag?{304:{description:'Not Modified',headers:successHeaders}}:{}),
      ...(method!=='OPTIONS'?{
        400:error(pattern==='hosted-projects/:projectId/meetings'?'Invalid request. row identifies the item in the batch, starting at 1.':'Invalid request',hasBody),
        ...(!anonymous||pattern==='auth/sessions'?{401:error(pattern==='auth/sessions'?'OTP_INVALID, OTP_EXPIRED, or OTP_DISCARDED':'Authentication required',hasBody)}:{}),
        403:error('Forbidden',hasBody),
        404:error('Resource not found',hasBody),
        ...(write?{409:error('State conflict',hasBody),413:error('Request body too large',hasBody),415:error('Unsupported media type',hasBody),422:error('Business rule violation',hasBody)}:{}),
        ...(conditional||representationTag||method==='PATCH'&&pattern.startsWith('hosted-projects/')?{412:error('Precondition failed',hasBody)}:{}),
        ...(conditional?{428:error('If-Match required',hasBody)}:{}),
        ...(pattern==='auth/otp-challenges'||pattern==='meetings/:meetingId/writing-drafts'?{429:{...error('Request rate limited',hasBody),headers:{'Retry-After':header('Seconds until another attempt')}}}:{}),
        ...(pattern==='meetings/:meetingId/writing-drafts'?{503:error('Writing provider unavailable',hasBody)}:{}),
      }:{}),
      default:error('Unexpected error',hasBody),
    },
  };
}

export function GET() {
  const paths=Object.fromEntries(routes.map(([pattern,methods,,options={}])=>{
    const path='/'+pattern.replace(/:(\w+)/g,'{$1}');
    const parameters=[...pattern.matchAll(/:(\w+)/g)].map(([,name])=>({name,in:'path',required:true,schema:{type:'string',format:'uuid'}}));
    return [path,{...(parameters.length?{parameters}:{}),...Object.fromEntries(
      allowedMethods(methods).map(method=>[method.toLowerCase(),operation(pattern,method,options)]),
    )}];
  }));
  return Response.json({
    openapi:'3.1.0',info:{title:'모잇 API',version:'1'},
    servers:[{url:'/api/v1'}],
    components:{securitySchemes:{session:{type:'apiKey',in:'cookie',name:'moit_session'}}},
    paths,
  });
}
