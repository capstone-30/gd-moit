import "../../../components/step-flow.css";
import { requireAccount } from "../../../components/server-session";
import NewProject from "./new-project-form";

export const metadata = { title: "프로젝트 생성" };

export default async function Page() {
  await requireAccount("institution");
  return <NewProject />;
}
