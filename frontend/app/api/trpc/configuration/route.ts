import { rpcPrefix } from "../../../../../shared/rpc";
import { GET as query } from "../../orpc/[...orpc]/route";

// 서버에 설치된 이전 deploy.sh가 이 경로로 새 릴리스를 검사한다.
export function GET(request: Request) {
  return query(new Request(new URL(`${rpcPrefix}/configuration`, request.url)));
}
