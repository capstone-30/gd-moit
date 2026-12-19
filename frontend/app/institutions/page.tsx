import "../components/home-dashboard.css";
import { requireAccount } from "../components/server-session";
import InstitutionHome from "./home";

export const metadata = { title: "대학 담당자 홈" };

export default async function InstitutionsPage() {
  await requireAccount("institution");
  return <InstitutionHome />;
}
